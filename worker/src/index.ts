import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { AppVariables, AuthUser, Env, UserRole } from './types';
import { hashPassword, signJwt, verifyJwt, verifyPassword } from './lib/crypto';
import { deleteStorageObject, getStorageObject, putStorageObject } from './lib/storage';
import { sendEdaiEmail } from './lib/email';
import {
  BillingClient,
  readBillingSecret,
  verifyWebhookSignature,
  type BillingWebhookEvent,
} from '@fvrvz/billing-sdk';
import { sendExpoPush } from './lib/push';
import { callServerLlm, embedTexts, searchCourseVectors, type RagCitation } from './lib/rag';
import {
  buildInstitutionExport,
  runSubscriptionLifecycleCron,
  syncAndGetInstitutionSubscription,
} from './lib/subscription';

function generateTempPassword(length = 12): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

async function writeAuditLog(
  db: D1Database,
  params: {
    clientId: string;
    actor: AuthUser;
    action: string;
    targetType: string;
    targetId?: string;
    targetLabel?: string;
    details?: Record<string, unknown>;
  },
) {
  const actorName = `${params.actor.firstName} ${params.actor.lastName}`.trim() || params.actor.email;
  await db
    .prepare(
      `INSERT INTO audit_logs (id, client_id, actor_id, actor_name, actor_role, action, target_type, target_id, target_label, details_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      crypto.randomUUID(),
      params.clientId,
      params.actor.id,
      actorName,
      params.actor.role,
      params.action,
      params.targetType,
      params.targetId ?? null,
      params.targetLabel ?? null,
      params.details ? JSON.stringify(params.details) : null,
    )
    .run();
}

async function getUserDelegatedPermissions(db: D1Database, userId: string, clientId: string | null): Promise<string[]> {
  if (!clientId) return [];
  const { results } = await db
    .prepare('SELECT head_permissions_json FROM user_groups WHERE client_id = ? AND head_user_id = ?')
    .bind(clientId, userId)
    .all<{ head_permissions_json: string }>();
  const perms = new Set<string>();
  for (const row of results) {
    try {
      const parsed = JSON.parse(row.head_permissions_json || '[]') as string[];
      for (const p of parsed) perms.add(p);
    } catch {
      // ignore malformed json
    }
  }
  return [...perms];
}

const app = new Hono<{ Bindings: Env; Variables: AppVariables }>();

app.use(
  '/api/*',
  cors({
    origin: '*',
    allowHeaders: ['Content-Type', 'Authorization'],
    allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  }),
);

app.get('/api/health', (c) =>
  c.json({ ok: true, storageProvider: c.env.STORAGE_PROVIDER, runtime: 'cloudflare-workers' }),
);

// ---------------------------------------------------------------------------
// Auth (Public)
// ---------------------------------------------------------------------------
app.post('/api/auth/register', async (c) => {
  const body = await c.req.json<{
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    institutionCode?: string;
    role?: UserRole;
  }>();

  if (!body.email || !body.password || !body.firstName) {
    return c.json({ error: 'email, password, and firstName are required' }, 400);
  }

  const existing = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?')
    .bind(body.email.toLowerCase().trim())
    .first();
  if (existing) return c.json({ error: 'Account already exists' }, 409);

  let clientId: string | null = null;
  if (body.institutionCode) {
    const client = await c.env.DB.prepare('SELECT id, is_active FROM clients WHERE code = ?')
      .bind(body.institutionCode.trim().toUpperCase())
      .first<{ id: string; is_active: number }>();
    if (!client || !client.is_active) {
      return c.json({ error: 'Invalid or inactive institution code' }, 400);
    }
    clientId = client.id;
  }

  // First user ever created without institutionCode becomes super_admin.
  // Students and institutions are onboarded by admins/teachers, not self-registered.
  const userCount = await c.env.DB.prepare('SELECT COUNT(*) as cnt FROM users').first<{ cnt: number }>();
  const isBootstrap = (userCount?.cnt ?? 0) === 0;
  if (!isBootstrap) {
    if (!clientId) {
      return c.json({ error: 'A valid institution code is required to join.' }, 400);
    }
    if (body.role !== 'teacher') {
      return c.json({ error: 'Students receive login credentials from their teacher or institution.' }, 403);
    }
  }
  const role: UserRole = isBootstrap ? 'super_admin' : 'teacher';

  const id = crypto.randomUUID();
  const passwordHash = await hashPassword(body.password);

  await c.env.DB.prepare(
    `INSERT INTO users (id, client_id, email, password_hash, first_name, last_name, role)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, clientId, body.email.toLowerCase().trim(), passwordHash, body.firstName.trim(), (body.lastName || '').trim(), role)
    .run();

  const authUser: AuthUser = {
    id,
    email: body.email.toLowerCase().trim(),
    role,
    clientId,
    firstName: body.firstName.trim(),
    lastName: (body.lastName || '').trim(),
  };
  const token = await signJwt(authUser, c.env.JWT_SECRET);
  return c.json({ token, user: authUser }, 201);
});

app.post('/api/auth/login', async (c) => {
  const body = await c.req.json<{ email: string; password: string }>();
  if (!body.email || !body.password) {
    return c.json({ error: 'Email and password required' }, 400);
  }

  const row = await c.env.DB.prepare(
    'SELECT id, client_id, email, password_hash, first_name, last_name, role, is_active, must_reset_password FROM users WHERE email = ?',
  )
    .bind(body.email.toLowerCase().trim())
    .first<{
      id: string;
      client_id: string | null;
      email: string;
      password_hash: string;
      first_name: string;
      last_name: string;
      role: UserRole;
      is_active: number;
      must_reset_password: number;
    }>();

  if (!row || !row.is_active) return c.json({ error: 'Invalid credentials' }, 401);
  const valid = await verifyPassword(body.password, row.password_hash);
  if (!valid) return c.json({ error: 'Invalid credentials' }, 401);

  const authUser: AuthUser = {
    id: row.id,
    email: row.email,
    role: row.role,
    clientId: row.client_id,
    firstName: row.first_name,
    lastName: row.last_name,
    mustResetPassword: Boolean(row.must_reset_password),
  };
  const token = await signJwt(authUser, c.env.JWT_SECRET);
  const institutionSubscription = await syncAndGetInstitutionSubscription(c.env.DB, row.client_id);
  return c.json({ token, user: authUser, institutionSubscription });
});

app.post('/api/auth/forgot-password', async (c) => {
  const body = await c.req.json<{ email: string }>();
  if (!body.email?.trim()) return c.json({ error: 'Email is required' }, 400);

  const userRow = await c.env.DB.prepare('SELECT id, email, first_name, is_active FROM users WHERE email = ?')
    .bind(body.email.toLowerCase().trim())
    .first<{ id: string; email: string; first_name: string; is_active: number }>();

  if (userRow && userRow.is_active) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const codeHash = await hashPassword(code);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    await c.env.DB.prepare(
      'INSERT INTO password_reset_codes (id, user_id, code_hash, expires_at) VALUES (?, ?, ?, ?)',
    )
      .bind(crypto.randomUUID(), userRow.id, codeHash, expiresAt)
      .run();

    c.executionCtx.waitUntil(
      sendEdaiEmail(c.env, {
        to: userRow.email,
        subject: 'EdAI Password Reset Code',
        text: `Hello ${userRow.first_name},\n\nYour password reset verification code is: ${code}\n\nThis code expires in 15 minutes.`,
      }),
    );
  }

  return c.json({ ok: true, message: 'If an active account exists, a reset code has been sent.' });
});

app.post('/api/auth/reset-password', async (c) => {
  const body = await c.req.json<{ email: string; code: string; newPassword: string }>();
  if (!body.email?.trim() || !body.code?.trim() || !body.newPassword || body.newPassword.length < 8) {
    return c.json({ error: 'Email, 6-digit code, and new password (min 8 chars) are required' }, 400);
  }

  const userRow = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?')
    .bind(body.email.toLowerCase().trim())
    .first<{ id: string }>();
  if (!userRow) return c.json({ error: 'Invalid reset code' }, 400);

  const resetRow = await c.env.DB.prepare(
    'SELECT id, code_hash, expires_at FROM password_reset_codes WHERE user_id = ? AND used = 0 ORDER BY created_at DESC LIMIT 1',
  )
    .bind(userRow.id)
    .first<{ id: string; code_hash: string; expires_at: string }>();
  if (!resetRow || new Date(resetRow.expires_at).getTime() < Date.now()) {
    return c.json({ error: 'Reset code expired or invalid' }, 400);
  }

  const valid = await verifyPassword(body.code.trim(), resetRow.code_hash);
  if (!valid) return c.json({ error: 'Invalid reset code' }, 400);

  const nextHash = await hashPassword(body.newPassword);
  await c.env.DB.prepare('UPDATE users SET password_hash = ?, must_reset_password = 0 WHERE id = ?')
    .bind(nextHash, userRow.id)
    .run();
  await c.env.DB.prepare('UPDATE password_reset_codes SET used = 1 WHERE id = ?').bind(resetRow.id).run();

  return c.json({ ok: true });
});

app.get('/api/billing/plans', async (c) => {
  try {
    const sdk = new BillingClient({ baseUrl: c.env.PAY_API_URL });
    return c.json(await sdk.listPlans('edai'));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to fetch live plans';
    return c.json({ error: message }, 502);
  }
});

app.post('/api/webhooks/billing', async (c) => {
  const rawBody = await c.req.text();
  if (c.env.BILLING_WEBHOOK_SECRET) {
    const valid = await verifyWebhookSignature(
      rawBody,
      c.req.header('X-Billing-Signature'),
      c.env.BILLING_WEBHOOK_SECRET,
    );
    if (!valid) return c.json({ error: 'Invalid webhook signature' }, 401);
  }

  let payload: BillingWebhookEvent;
  try {
    payload = JSON.parse(rawBody) as BillingWebhookEvent;
  } catch {
    return c.json({ error: 'Invalid JSON payload' }, 400);
  }

  if (payload.appId !== 'edai' || !payload.tenantId) {
    return c.json({ ok: true, ignored: true });
  }

  if (
    payload.event === 'payment.completed' ||
    payload.event === 'subscription.renewed' ||
    payload.event === 'subscription.updated'
  ) {
    const nextStatus = payload.status === 'suspended' ? 'disabled' : 'active';
    const isActive = nextStatus === 'active' ? 1 : 0;
    await c.env.DB.prepare(
      `UPDATE clients
       SET is_active = ?,
           subscription_status = ?,
           subscription_plan = COALESCE(?, subscription_plan),
           subscription_ends_at = COALESCE(?, subscription_ends_at),
           disabled_at = CASE WHEN ? = 1 THEN NULL ELSE COALESCE(disabled_at, datetime('now')) END,
           deletion_scheduled_at = CASE WHEN ? = 1 THEN NULL ELSE deletion_scheduled_at END
       WHERE id = ?`,
    )
      .bind(
        isActive,
        nextStatus,
        payload.planCode ?? null,
        payload.endsAt ?? null,
        isActive,
        isActive,
        payload.tenantId,
      )
      .run();
  } else if (payload.event === 'subscription.expired') {
    await c.env.DB.prepare(
      `UPDATE clients
       SET is_active = 0,
           subscription_status = 'expired',
           disabled_at = COALESCE(disabled_at, datetime('now')),
           deletion_scheduled_at = COALESCE(deletion_scheduled_at, datetime('now', '+60 days'))
       WHERE id = ?`,
    )
      .bind(payload.tenantId)
      .run();
  }

  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Auth Middleware for all remaining /api/* routes
// ---------------------------------------------------------------------------
app.use('/api/*', async (c, next) => {
  if (
    c.req.path === '/api/health' ||
    c.req.path.startsWith('/api/auth/login') ||
    c.req.path.startsWith('/api/auth/register') ||
    c.req.path.startsWith('/api/auth/forgot-password') ||
    c.req.path.startsWith('/api/auth/reset-password') ||
    c.req.path.startsWith('/api/avatars/') ||
    c.req.path === '/api/billing/plans' ||
    c.req.path === '/api/webhooks/billing'
  ) {
    return next();
  }
  const auth = c.req.header('Authorization');
  const token = auth?.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return c.json({ error: 'Unauthorized' }, 401);

  const user = await verifyJwt(token, c.env.JWT_SECRET);
  if (!user) return c.json({ error: 'Invalid or expired token' }, 401);

  c.set('user', user);

  const allowWhenDisabled =
    c.req.path === '/api/auth/me' ||
    c.req.path === '/api/auth/change-password' ||
    c.req.path.startsWith('/api/institution/subscription') ||
    c.req.path.startsWith('/api/billing/') ||
    c.req.path === '/api/institution/export';

  if (user.role !== 'super_admin' && user.clientId && !allowWhenDisabled) {
    const sub = await syncAndGetInstitutionSubscription(c.env.DB, user.clientId);
    if (sub && !sub.isActive) {
      return c.json(
        {
          error: 'Please purchase an active subscription to continue using EdAI.',
          code: 'SUBSCRIPTION_REQUIRED',
          institutionSubscription: sub,
        },
        402,
      );
    }
  }

  return next();
});

app.get('/api/auth/me', async (c) => {
  const jwtUser = c.get('user');
  const row = await c.env.DB.prepare(
    'SELECT id, client_id, email, first_name, last_name, role, phone, avatar_key, date_of_birth, address, bio, must_reset_password FROM users WHERE id = ?',
  )
    .bind(jwtUser.id)
    .first<{
      id: string;
      client_id: string | null;
      email: string;
      first_name: string;
      last_name: string;
      role: UserRole;
      phone: string | null;
      avatar_key: string | null;
      date_of_birth: string | null;
      address: string | null;
      bio: string | null;
      must_reset_password: number;
    }>();
  if (!row) return c.json({ error: 'User not found' }, 404);
  const delegatedPermissions = await getUserDelegatedPermissions(c.env.DB, row.id, row.client_id);
  const institutionSubscription = await syncAndGetInstitutionSubscription(c.env.DB, row.client_id);
  return c.json({
    user: {
      id: row.id,
      email: row.email,
      role: row.role,
      clientId: row.client_id,
      firstName: row.first_name,
      lastName: row.last_name,
      phone: row.phone,
      avatarUrl: row.avatar_key ? `/api/avatars/${row.id}?v=${encodeURIComponent(row.avatar_key)}` : null,
      dateOfBirth: row.date_of_birth,
      address: row.address,
      bio: row.bio,
      delegatedPermissions,
      mustResetPassword: Boolean(row.must_reset_password),
    },
    institutionSubscription,
  });
});

app.get('/api/profile', async (c) => {
  const user = c.get('user');
  const row = await c.env.DB.prepare(
    'SELECT id, client_id, email, first_name, last_name, role, phone, avatar_key, date_of_birth, address, bio FROM users WHERE id = ?',
  )
    .bind(user.id)
    .first<{
      id: string;
      client_id: string | null;
      email: string;
      first_name: string;
      last_name: string;
      role: UserRole;
      phone: string | null;
      avatar_key: string | null;
      date_of_birth: string | null;
      address: string | null;
      bio: string | null;
    }>();
  if (!row) return c.json({ error: 'User not found' }, 404);
  return c.json({
    profile: {
      id: row.id,
      email: row.email,
      role: row.role,
      firstName: row.first_name,
      lastName: row.last_name,
      phone: row.phone ?? '',
      dateOfBirth: row.date_of_birth ?? '',
      address: row.address ?? '',
      bio: row.bio ?? '',
      avatarUrl: row.avatar_key ? `/api/avatars/${row.id}?v=${encodeURIComponent(row.avatar_key)}` : null,
    },
  });
});

app.patch('/api/profile', async (c) => {
  const user = c.get('user');
  const body = await c.req.json<{
    firstName: string;
    lastName?: string;
    phone?: string;
    dateOfBirth?: string;
    address?: string;
    bio?: string;
  }>();
  if (!body.firstName?.trim()) return c.json({ error: 'First name is required' }, 400);

  await c.env.DB.prepare(
    'UPDATE users SET first_name = ?, last_name = ?, phone = ?, date_of_birth = ?, address = ?, bio = ? WHERE id = ?',
  )
    .bind(
      body.firstName.trim(),
      (body.lastName ?? '').trim(),
      body.phone?.trim() || null,
      body.dateOfBirth?.trim() || null,
      body.address?.trim() || null,
      body.bio?.trim() || null,
      user.id,
    )
    .run();

  return c.json({ ok: true });
});

app.post('/api/profile/avatar', async (c) => {
  const user = c.get('user');
  const form = await c.req.formData();
  const file = form.get('file');
  if (!file || typeof file === 'string') return c.json({ error: 'Image file required' }, 400);

  const f = file as unknown as File;
  const buf = await f.arrayBuffer();
  const key = `avatars/${user.clientId || 'global'}/${user.id}-${Date.now()}.jpg`;
  await putStorageObject(c.env, key, buf, f.type || 'image/jpeg');
  await c.env.DB.prepare('UPDATE users SET avatar_key = ? WHERE id = ?').bind(key, user.id).run();

  return c.json({ avatarUrl: `/api/avatars/${user.id}?v=${encodeURIComponent(key)}` });
});

app.get('/api/avatars/:userId', async (c) => {
  const userId = c.req.param('userId');
  const row = await c.env.DB.prepare('SELECT avatar_key FROM users WHERE id = ?')
    .bind(userId)
    .first<{ avatar_key: string | null }>();
  if (!row?.avatar_key) return c.json({ error: 'Avatar not found' }, 404);

  const obj = await getStorageObject(c.env, c.env.STORAGE_PROVIDER, row.avatar_key);
  if (!obj) return c.json({ error: 'Avatar missing' }, 404);
  return new Response(obj.body, {
    headers: {
      'Content-Type': obj.contentType || 'image/jpeg',
      'Cache-Control': 'public, max-age=3600',
    },
  });
});

app.post('/api/auth/change-password', async (c) => {
  const jwtUser = c.get('user');
  const body = await c.req.json<{ currentPassword?: string; newPassword: string }>();
  if (!body.newPassword || body.newPassword.length < 8) {
    return c.json({ error: 'New password must be at least 8 characters' }, 400);
  }

  const row = await c.env.DB.prepare(
    'SELECT id, client_id, email, password_hash, first_name, last_name, role, must_reset_password FROM users WHERE id = ?',
  )
    .bind(jwtUser.id)
    .first<{
      id: string;
      client_id: string | null;
      email: string;
      password_hash: string;
      first_name: string;
      last_name: string;
      role: UserRole;
      must_reset_password: number;
    }>();
  if (!row) return c.json({ error: 'User not found' }, 404);

  if (!row.must_reset_password) {
    if (!body.currentPassword) return c.json({ error: 'Current password is required' }, 400);
    const valid = await verifyPassword(body.currentPassword, row.password_hash);
    if (!valid) return c.json({ error: 'Current password is incorrect' }, 401);
  }

  const nextHash = await hashPassword(body.newPassword);
  await c.env.DB.prepare('UPDATE users SET password_hash = ?, must_reset_password = 0 WHERE id = ?')
    .bind(nextHash, row.id)
    .run();

  const updatedUser: AuthUser = {
    id: row.id,
    email: row.email,
    role: row.role,
    clientId: row.client_id,
    firstName: row.first_name,
    lastName: row.last_name,
    mustResetPassword: false,
  };
  const token = await signJwt(updatedUser, c.env.JWT_SECRET);
  return c.json({ token, user: updatedUser });
});

// ---------------------------------------------------------------------------
// Super Admin: Institutions (Clients) & Secrets
// ---------------------------------------------------------------------------
app.get('/api/clients', async (c) => {
  const user = c.get('user');
  if (user.role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const { results } = await c.env.DB.prepare(
    `SELECT c.*,
      (SELECT COUNT(*) FROM users u WHERE u.client_id = c.id) as user_count,
      (SELECT COUNT(*) FROM courses co WHERE co.client_id = c.id) as course_count
     FROM clients c ORDER BY c.created_at DESC`,
  ).all();
  return c.json({ clients: results });
});

app.post('/api/clients', async (c) => {
  const user = c.get('user');
  if (user.role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const body = await c.req.json<{
    name: string;
    code: string;
    adminEmail?: string;
    adminPassword?: string;
    adminFirstName?: string;
    adminLastName?: string;
  }>();
  if (!body.name || !body.code) return c.json({ error: 'name and code required' }, 400);

  const id = crypto.randomUUID();
  const code = body.code.trim().toUpperCase();
  await c.env.DB.prepare(
    `INSERT INTO clients (id, name, code, subscription_status, subscription_plan, trial_ends_at)
     VALUES (?, ?, ?, 'trial', 'trial', datetime('now', '+14 days'))`,
  )
    .bind(id, body.name.trim(), code)
    .run();
  await c.env.DB.prepare('INSERT INTO client_settings (id, client_id) VALUES (?, ?)').bind(crypto.randomUUID(), id).run();

  let adminTempPassword: string | undefined;
  if (body.adminEmail?.trim()) {
    adminTempPassword = body.adminPassword?.trim() || generateTempPassword();
    const pwHash = await hashPassword(adminTempPassword);
    await c.env.DB.prepare(
      'INSERT INTO users (id, client_id, email, password_hash, first_name, last_name, role, must_reset_password) VALUES (?, ?, ?, ?, ?, ?, ?, 1)',
    )
      .bind(
        crypto.randomUUID(),
        id,
        body.adminEmail.toLowerCase().trim(),
        pwHash,
        (body.adminFirstName || 'Institution').trim(),
        (body.adminLastName || 'Admin').trim(),
        'admin',
      )
      .run();

    c.executionCtx.waitUntil(
      sendEdaiEmail(c.env, {
        to: body.adminEmail.toLowerCase().trim(),
        subject: `Welcome to EdAI — ${body.name.trim()}`,
        text: `Your EdAI Institution Admin account for ${body.name.trim()} (${code}) is ready.\n\nEmail: ${body.adminEmail.toLowerCase().trim()}\nTemporary Password: ${adminTempPassword}\n\nPlease sign in and set a new password on your first login.`,
      }),
    );
  }

  return c.json({ id, name: body.name.trim(), code, adminTempPassword }, 201);
});

app.patch('/api/clients/:id/subscription', async (c) => {
  const user = c.get('user');
  if (user.role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const clientId = c.req.param('id');
  const body = await c.req.json<{
    action: 'activate_yearly' | 'extend_trial' | 'disable';
    plan?: 'starter_yearly' | 'campus_yearly' | 'enterprise_yearly';
    days?: number;
  }>();

  const existing = await c.env.DB.prepare('SELECT id, name FROM clients WHERE id = ?')
    .bind(clientId)
    .first<{ id: string; name: string }>();
  if (!existing) return c.json({ error: 'Institution not found' }, 404);

  if (body.action === 'activate_yearly') {
    const plan = body.plan || 'campus_yearly';
    await c.env.DB.prepare(
      `UPDATE clients
       SET is_active = 1,
           subscription_status = 'active',
           subscription_plan = ?,
           subscription_ends_at = datetime('now', '+365 days'),
           disabled_at = NULL,
           deletion_scheduled_at = NULL,
           final_export_emailed_at = NULL,
           updated_at = datetime('now')
       WHERE id = ?`,
    )
      .bind(plan, clientId)
      .run();
  } else if (body.action === 'extend_trial') {
    const days = Math.max(1, Math.min(90, body.days || 14));
    await c.env.DB.prepare(
      `UPDATE clients
       SET is_active = 1,
           subscription_status = 'trial',
           subscription_plan = 'trial',
           trial_ends_at = datetime('now', '+' || ? || ' days'),
           disabled_at = NULL,
           deletion_scheduled_at = NULL,
           final_export_emailed_at = NULL,
           updated_at = datetime('now')
       WHERE id = ?`,
    )
      .bind(days, clientId)
      .run();
  } else if (body.action === 'disable') {
    await c.env.DB.prepare(
      `UPDATE clients
       SET is_active = 0,
           subscription_status = 'expired',
           disabled_at = COALESCE(disabled_at, datetime('now')),
           deletion_scheduled_at = COALESCE(deletion_scheduled_at, datetime('now', '+60 days')),
           updated_at = datetime('now')
       WHERE id = ?`,
    )
      .bind(clientId)
      .run();
  } else {
    return c.json({ error: 'Invalid subscription action' }, 400);
  }

  const subscription = await syncAndGetInstitutionSubscription(c.env.DB, clientId);

  const adminKey = await readBillingSecret(c.env.BILLING_ADMIN_KEY);
  if (adminKey && subscription) {
    const sdk = new BillingClient({ baseUrl: c.env.PAY_API_URL, adminKey });
    const days =
      body.action === 'extend_trial' ? Math.max(1, Math.min(90, body.days || 14)) : 365;
    await sdk
      .adminRenewSubscription({
        appId: 'edai',
        tenantId: clientId,
        planCode: subscription.subscriptionPlan || 'campus_yearly',
        durationDays: days,
        status: body.action === 'disable' ? 'suspended' : 'active',
        notes: `Synced from EdAI super-admin (${body.action})`,
      })
      .catch(() => {});
  }

  return c.json({ ok: true, subscription });
});

app.post('/api/billing/paypal/create', async (c) => {
  const user = c.get('user');
  if (!['admin', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const body = await c.req.json<{ planCode?: string; clientId?: string; redirectUrl?: string }>();
  const tenantId = user.role === 'super_admin' ? body.clientId || user.clientId : user.clientId;
  if (!tenantId) return c.json({ error: 'clientId required' }, 400);
  try {
    const sdk = new BillingClient({ baseUrl: c.env.PAY_API_URL });
    const result = await sdk.createPayPalCheckout({
      appId: 'edai',
      tenantId,
      planCode: body.planCode || 'campus_yearly',
      redirectUrl: body.redirectUrl,
    });
    return c.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to create PayPal checkout';
    return c.json({ error: message }, 502);
  }
});

app.post('/api/billing/paypal/capture', async (c) => {
  const user = c.get('user');
  if (!['admin', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const body = await c.req.json<{ orderId?: string }>();
  if (!body.orderId) return c.json({ error: 'orderId is required' }, 400);
  try {
    const sdk = new BillingClient({ baseUrl: c.env.PAY_API_URL });
    return c.json(await sdk.capturePayPalOrder(body.orderId));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to capture PayPal order';
    return c.json({ error: message }, 502);
  }
});

app.post('/api/billing/upi/intent', async (c) => {
  const user = c.get('user');
  if (!['admin', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const body = await c.req.json<{ planCode?: string; clientId?: string }>();
  const tenantId = user.role === 'super_admin' ? body.clientId || user.clientId : user.clientId;
  if (!tenantId) return c.json({ error: 'clientId required' }, 400);
  try {
    const sdk = new BillingClient({ baseUrl: c.env.PAY_API_URL });
    return c.json(
      await sdk.createUpiIntent({
        appId: 'edai',
        tenantId,
        planCode: body.planCode || 'campus_yearly',
      }),
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to create UPI intent';
    return c.json({ error: message }, 502);
  }
});

app.post('/api/billing/upi/submit-utr', async (c) => {
  const user = c.get('user');
  if (!['admin', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const body = await c.req.json<{ referenceId?: string; utrNumber?: string }>();
  if (!body.referenceId || !body.utrNumber) {
    return c.json({ error: 'referenceId and utrNumber are required' }, 400);
  }
  try {
    const sdk = new BillingClient({ baseUrl: c.env.PAY_API_URL });
    return c.json(await sdk.submitUpiUtr(body.referenceId, body.utrNumber));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to submit UTR';
    return c.json({ error: message }, 502);
  }
});

app.post('/api/clients/lifecycle/run', async (c) => {
  const user = c.get('user');
  if (user.role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const summary = await runSubscriptionLifecycleCron(c.env);
  return c.json({ ok: true, summary });
});

app.get('/api/institution/subscription', async (c) => {
  const user = c.get('user');
  const targetClientId = user.role === 'super_admin' ? c.req.query('clientId') || user.clientId : user.clientId;
  if (!targetClientId) return c.json({ error: 'clientId required' }, 400);
  const subscription = await syncAndGetInstitutionSubscription(c.env.DB, targetClientId);
  if (!subscription) return c.json({ error: 'Institution not found' }, 404);
  const sdk = new BillingClient({
    baseUrl: c.env.PAY_API_URL,
    hostedCheckoutBaseUrl: c.env.PAY_APP_URL,
  });
  return c.json({
    subscription,
    hostedCheckoutUrl: sdk.getHostedCheckoutUrl('edai', targetClientId),
  });
});

app.post('/api/institution/subscription/request', async (c) => {
  const user = c.get('user');
  if (!['admin', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  if (!user.clientId) return c.json({ error: 'clientId required' }, 400);
  const body: { plan?: string; contactEmail?: string; notes?: string } = await c.req
    .json<{ plan?: string; contactEmail?: string; notes?: string }>()
    .catch(() => ({}));
  const sub = await syncAndGetInstitutionSubscription(c.env.DB, user.clientId);

  const { results: superAdmins } = await c.env.DB.prepare(
    `SELECT email FROM users WHERE role = 'super_admin' AND is_active = 1`,
  ).all<{ email: string }>();

  for (const sa of superAdmins) {
    await sendEdaiEmail(c.env, {
      to: sa.email,
      subject: `Subscription Request: ${sub?.institutionName || user.clientId} (${body.plan || 'campus_yearly'})`,
      text: `Institution: ${sub?.institutionName || user.clientId} (${sub?.institutionCode || ''})\nRequested By: ${user.firstName} ${user.lastName} <${user.email}>\nPlan: ${body.plan || 'campus_yearly'}\nContact Email: ${body.contactEmail || user.email}\nNotes: ${body.notes || 'None'}`,
    });
  }

  return c.json({ ok: true, message: 'Subscription activation request sent. Our team will activate your yearly plan shortly.' });
});

app.get('/api/institution/export', async (c) => {
  const user = c.get('user');
  if (!['admin', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const targetClientId = user.role === 'super_admin' ? c.req.query('clientId') || user.clientId : user.clientId;
  if (!targetClientId) return c.json({ error: 'clientId required' }, 400);
  const exportData = await buildInstitutionExport(c.env.DB, targetClientId);
  return c.json(exportData);
});

app.get('/api/institution', async (c) => {
  const user = c.get('user');
  if (!['admin', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const targetClientId = user.role === 'super_admin' ? c.req.query('clientId') || user.clientId : user.clientId;
  if (!targetClientId) return c.json({ error: 'clientId required' }, 400);
  const row = await c.env.DB.prepare('SELECT id, name, code, is_active FROM clients WHERE id = ?')
    .bind(targetClientId)
    .first();
  if (!row) return c.json({ error: 'Institution not found' }, 404);
  return c.json({ institution: row });
});

app.patch('/api/institution', async (c) => {
  const user = c.get('user');
  if (!['admin', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const body = await c.req.json<{ clientId?: string; name: string }>();
  const targetClientId = user.role === 'super_admin' ? body.clientId || user.clientId : user.clientId;
  if (!targetClientId || !body.name?.trim()) return c.json({ error: 'name is required' }, 400);
  await c.env.DB.prepare('UPDATE clients SET name = ? WHERE id = ?')
    .bind(body.name.trim(), targetClientId)
    .run();
  return c.json({ ok: true, name: body.name.trim() });
});

app.get('/api/settings', async (c) => {
  const user = c.get('user');
  if (!['admin', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const targetClientId = c.req.query('clientId') || user.clientId;
  if (!targetClientId) return c.json({ error: 'clientId required' }, 400);
  if (user.role !== 'super_admin' && targetClientId !== user.clientId) return c.json({ error: 'Forbidden' }, 403);

  const row = await c.env.DB.prepare('SELECT client_id, groq_api_key, groq_model_name, socratic_default FROM client_settings WHERE client_id = ?')
    .bind(targetClientId)
    .first<{ client_id: string; groq_api_key: string | null; groq_model_name: string; socratic_default: number }>();

  return c.json({
    clientId: targetClientId,
    hasGroqKey: Boolean(row?.groq_api_key),
    groqKeyMasked: row?.groq_api_key ? `••••${row.groq_api_key.slice(-4)}` : null,
    groqModelName: row?.groq_model_name ?? c.env.DEFAULT_LLM_MODEL,
    socraticDefault: Boolean(row?.socratic_default),
  });
});

app.put('/api/settings', async (c) => {
  const user = c.get('user');
  if (!['admin', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const body = await c.req.json<{ clientId?: string; groqApiKey?: string; groqModelName?: string; socraticDefault?: boolean }>();
  const targetClientId = body.clientId || user.clientId;
  if (!targetClientId) return c.json({ error: 'clientId required' }, 400);
  if (user.role !== 'super_admin' && targetClientId !== user.clientId) return c.json({ error: 'Forbidden' }, 403);

  if (user.role !== 'super_admin' && typeof body.groqApiKey === 'string' && body.groqApiKey.trim() !== '') {
    const sub = await syncAndGetInstitutionSubscription(c.env.DB, targetClientId);
    if (sub && !sub.policy.customAiProvider) {
      return c.json(
        {
          error: 'Custom AI provider keys require the Institution Enterprise plan.',
          code: 'PLAN_FEATURE_LOCKED',
          requiredPlan: 'enterprise_yearly',
        },
        403,
      );
    }
  }

  await c.env.DB.prepare(
    `INSERT INTO client_settings (id, client_id, groq_api_key, groq_model_name, socratic_default)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(client_id) DO UPDATE SET
       groq_api_key = COALESCE(?, client_settings.groq_api_key),
       groq_model_name = COALESCE(?, client_settings.groq_model_name),
       socratic_default = COALESCE(?, client_settings.socratic_default),
       updated_at = datetime('now')`,
  )
    .bind(
      crypto.randomUUID(),
      targetClientId,
      body.groqApiKey ?? null,
      body.groqModelName ?? c.env.DEFAULT_LLM_MODEL,
      body.socraticDefault ? 1 : 0,
      body.groqApiKey ?? null,
      body.groqModelName ?? null,
      body.socraticDefault === undefined ? null : body.socraticDefault ? 1 : 0,
    )
    .run();

  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Users & Institution Onboarding
// ---------------------------------------------------------------------------
app.get('/api/users', async (c) => {
  const user = c.get('user');
  if (!['admin', 'teacher', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const clientId = user.role === 'super_admin' ? c.req.query('clientId') || user.clientId : user.clientId;
  if (!clientId) return c.json({ users: [] });

  const { results } = await c.env.DB.prepare(
    'SELECT id, client_id, email, first_name, last_name, role, phone, is_active, created_at FROM users WHERE client_id = ? ORDER BY created_at DESC',
  )
    .bind(clientId)
    .all();
  return c.json({ users: results });
});

app.post('/api/users', async (c) => {
  const user = c.get('user');
  if (!['admin', 'teacher', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const body = await c.req.json<{
    clientId?: string;
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    role: UserRole;
    phone?: string;
  }>();

  if (user.role === 'teacher' && body.role !== 'student') {
    return c.json({ error: 'Teachers can only onboard student accounts.' }, 403);
  }
  if (user.role === 'admin' && !['teacher', 'student'].includes(body.role)) {
    return c.json({ error: 'Institutions can only onboard teachers and students.' }, 403);
  }

  const targetClientId = user.role === 'super_admin' ? body.clientId || user.clientId : user.clientId;
  if (!targetClientId) return c.json({ error: 'clientId required' }, 400);

  if (user.role !== 'super_admin' && (body.role === 'student' || body.role === 'teacher')) {
    const sub = await syncAndGetInstitutionSubscription(c.env.DB, targetClientId);
    if (sub) {
      const cap = body.role === 'student' ? sub.policy.maxStudents : sub.policy.maxTeachers;
      if (cap !== null) {
        const countRow = await c.env.DB.prepare(
          'SELECT COUNT(*) as total FROM users WHERE client_id = ? AND role = ?',
        )
          .bind(targetClientId, body.role)
          .first<{ total: number }>();
        if ((countRow?.total ?? 0) >= cap) {
          return c.json(
            {
              error: `Your ${sub.policy.label} plan allows up to ${cap} ${body.role}s. Upgrade to add more.`,
              code: 'PLAN_LIMIT_REACHED',
              requiredPlan: 'campus_yearly',
            },
            403,
          );
        }
      }
    }
  }

  const id = crypto.randomUUID();
  const temporaryPassword = body.password?.trim() || generateTempPassword();
  const pwHash = await hashPassword(temporaryPassword);
  await c.env.DB.prepare(
    'INSERT INTO users (id, client_id, email, password_hash, first_name, last_name, role, phone, must_reset_password) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)',
  )
    .bind(id, targetClientId, body.email.toLowerCase().trim(), pwHash, body.firstName.trim(), body.lastName.trim(), body.role, body.phone ?? null)
    .run();

  c.executionCtx.waitUntil(
    sendEdaiEmail(c.env, {
      to: body.email.toLowerCase().trim(),
      subject: 'Your EdAI Account Credentials',
      text: `Hello ${body.firstName.trim()},\n\nYour EdAI ${body.role} account has been created.\nEmail: ${body.email.toLowerCase().trim()}\nTemporary Password: ${temporaryPassword}\n\nYou will be asked to set your own password on first sign-in.`,
    }),
  );

  return c.json({ id, email: body.email.toLowerCase().trim(), role: body.role, temporaryPassword }, 201);
});

app.post('/api/notifications/push-token', async (c) => {
  const user = c.get('user');
  const body = await c.req.json<{ token: string; platform?: string }>();
  if (!body.token?.trim()) return c.json({ error: 'Push token required' }, 400);

  await c.env.DB.prepare(
    `INSERT INTO expo_push_tokens (id, user_id, token, platform)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(token) DO UPDATE SET user_id = ?, platform = ?, updated_at = datetime('now')`,
  )
    .bind(crypto.randomUUID(), user.id, body.token.trim(), body.platform || 'ios', user.id, body.platform || 'ios')
    .run();
  return c.json({ ok: true });
});

app.post('/api/users/bulk', async (c) => {
  const user = c.get('user');
  const perms = await getUserDelegatedPermissions(c.env.DB, user.id, user.clientId);
  const canBulk = ['admin', 'super_admin'].includes(user.role) || (user.role === 'teacher' && perms.includes('onboard_edit_students'));
  if (!canBulk) return c.json({ error: 'Forbidden' }, 403);
  if (!user.clientId) return c.json({ error: 'Institution required' }, 400);

  const body = await c.req.json<{
    rows: Array<{ firstName: string; lastName?: string; email: string; phone?: string }>;
  }>();
  const rows = Array.isArray(body.rows) ? body.rows.slice(0, 100) : [];

  if (user.role !== 'super_admin') {
    const sub = await syncAndGetInstitutionSubscription(c.env.DB, user.clientId);
    if (sub && !sub.policy.bulkCsvImport) {
      return c.json(
        {
          error: 'Bulk CSV student onboarding requires Campus Yearly or Institution Enterprise.',
          code: 'PLAN_FEATURE_LOCKED',
          requiredPlan: 'campus_yearly',
        },
        403,
      );
    }
    if (sub && sub.policy.maxStudents !== null) {
      const countRow = await c.env.DB.prepare(
        "SELECT COUNT(*) as total FROM users WHERE client_id = ? AND role = 'student'",
      )
        .bind(user.clientId)
        .first<{ total: number }>();
      const remaining = Math.max(0, sub.policy.maxStudents - (countRow?.total ?? 0));
      if (remaining === 0 || rows.length > remaining) {
        return c.json(
          {
            error:
              remaining === 0
                ? `Student limit (${sub.policy.maxStudents}) reached on ${sub.policy.label}. Upgrade to import more students.`
                : `Only ${remaining} student slot(s) remaining on ${sub.policy.label} (tried importing ${rows.length}).`,
            code: 'PLAN_LIMIT_REACHED',
            requiredPlan: 'campus_yearly',
          },
          403,
        );
      }
    }
  }

  const created: Array<{ email: string; firstName: string; lastName: string; temporaryPassword: string }> = [];
  const skipped: Array<{ email: string; reason: string }> = [];

  for (const r of rows) {
    const email = (r.email || '').toLowerCase().trim();
    const firstName = (r.firstName || '').trim();
    const lastName = (r.lastName || '').trim();
    if (!email || !firstName) {
      skipped.push({ email: email || '(missing)', reason: 'Missing email or firstName' });
      continue;
    }
    const existing = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
    if (existing) {
      skipped.push({ email, reason: 'Already exists' });
      continue;
    }
    const temporaryPassword = generateTempPassword();
    const pwHash = await hashPassword(temporaryPassword);
    await c.env.DB.prepare(
      'INSERT INTO users (id, client_id, email, password_hash, first_name, last_name, role, phone, must_reset_password) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)',
    )
      .bind(crypto.randomUUID(), user.clientId, email, pwHash, firstName, lastName, 'student', r.phone?.trim() || null)
      .run();

    created.push({ email, firstName, lastName, temporaryPassword });
    c.executionCtx.waitUntil(
      sendEdaiEmail(c.env, {
        to: email,
        subject: 'Your EdAI Student Credentials',
        text: `Hello ${firstName},\n\nYour EdAI student account is ready.\nEmail: ${email}\nTemporary Password: ${temporaryPassword}\n\nYou will be asked to set your own password on first sign-in.`,
      }),
    );
  }

  await writeAuditLog(c.env.DB, {
    clientId: user.clientId,
    actor: user,
    action: 'bulk_students_onboarded',
    targetType: 'user',
    targetLabel: `${created.length} students`,
    details: { createdCount: created.length, skippedCount: skipped.length },
  });

  return c.json({ created, skipped }, 201);
});

app.post('/api/parents/link', async (c) => {
  const user = c.get('user');
  const perms = await getUserDelegatedPermissions(c.env.DB, user.id, user.clientId);
  const canLink = ['admin', 'super_admin'].includes(user.role) || (user.role === 'teacher' && perms.includes('onboard_edit_students'));
  if (!canLink) return c.json({ error: 'Forbidden' }, 403);
  if (!user.clientId) return c.json({ error: 'Institution required' }, 400);

  const body = await c.req.json<{ parentId: string; studentId: string }>();
  if (!body.parentId || !body.studentId) return c.json({ error: 'parentId and studentId required' }, 400);

  await c.env.DB.prepare(
    'INSERT OR IGNORE INTO parent_student_links (id, client_id, parent_id, student_id) VALUES (?, ?, ?, ?)',
  )
    .bind(crypto.randomUUID(), user.clientId, body.parentId, body.studentId)
    .run();

  await writeAuditLog(c.env.DB, {
    clientId: user.clientId,
    actor: user,
    action: 'parent_linked',
    targetType: 'user',
    targetId: body.studentId,
    details: { parentId: body.parentId, studentId: body.studentId },
  });

  return c.json({ ok: true }, 201);
});

app.get('/api/parents/children', async (c) => {
  const user = c.get('user');
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.first_name, u.last_name, u.email,
      (SELECT COUNT(*) FROM attendance_records ar WHERE ar.student_id = u.id) as total_att,
      (SELECT COUNT(*) FROM attendance_records ar WHERE ar.student_id = u.id AND ar.status IN ('present', 'late', 'excused')) as present_att,
      (SELECT AVG(CAST(score AS REAL) / NULLIF(total, 0) * 100) FROM quiz_attempts qa WHERE qa.student_id = u.id) as quiz_avg
     FROM parent_student_links psl
     JOIN users u ON u.id = psl.student_id
     WHERE psl.parent_id = ?`,
  )
    .bind(user.id)
    .all<{
      id: string;
      first_name: string;
      last_name: string;
      email: string;
      total_att: number;
      present_att: number;
      quiz_avg: number | null;
    }>();

  return c.json({
    children: results.map((ch) => ({
      id: ch.id,
      name: `${ch.first_name} ${ch.last_name}`.trim(),
      email: ch.email,
      attendancePercentage: ch.total_att > 0 ? Math.round((ch.present_att / ch.total_att) * 100) : 100,
      quizAveragePercentage: ch.quiz_avg !== null ? Math.round(ch.quiz_avg) : 0,
    })),
  });
});

app.patch('/api/users/:id', async (c) => {
  const user = c.get('user');
  const targetId = c.req.param('id');
  const perms = await getUserDelegatedPermissions(c.env.DB, user.id, user.clientId);
  const canEdit = ['admin', 'super_admin'].includes(user.role) || (user.role === 'teacher' && perms.includes('onboard_edit_students'));
  if (!canEdit) return c.json({ error: 'Forbidden' }, 403);

  const target = await c.env.DB.prepare('SELECT id, client_id, email, first_name, last_name, role FROM users WHERE id = ?')
    .bind(targetId)
    .first<{ id: string; client_id: string | null; email: string; first_name: string; last_name: string; role: UserRole }>();
  if (!target) return c.json({ error: 'Member not found' }, 404);
  if (user.role !== 'super_admin' && target.client_id !== user.clientId) return c.json({ error: 'Forbidden' }, 403);
  if (user.role === 'teacher' && target.role !== 'student') return c.json({ error: 'Teachers can only edit student details' }, 403);

  const body = await c.req.json<{ firstName?: string; lastName?: string; phone?: string; dateOfBirth?: string; address?: string }>();
  await c.env.DB.prepare(
    'UPDATE users SET first_name = COALESCE(?, first_name), last_name = COALESCE(?, last_name), phone = COALESCE(?, phone), date_of_birth = COALESCE(?, date_of_birth), address = COALESCE(?, address) WHERE id = ?',
  )
    .bind(body.firstName?.trim() ?? null, body.lastName?.trim() ?? null, body.phone?.trim() ?? null, body.dateOfBirth?.trim() ?? null, body.address?.trim() ?? null, targetId)
    .run();

  if (target.client_id) {
    await writeAuditLog(c.env.DB, {
      clientId: target.client_id,
      actor: user,
      action: 'member_updated',
      targetType: 'user',
      targetId,
      targetLabel: `${body.firstName ?? target.first_name} ${body.lastName ?? target.last_name}`.trim(),
      details: body,
    });
  }
  return c.json({ ok: true });
});

app.patch('/api/users/:id/status', async (c) => {
  const user = c.get('user');
  const targetId = c.req.param('id');
  const perms = await getUserDelegatedPermissions(c.env.DB, user.id, user.clientId);
  const canToggle = ['admin', 'super_admin'].includes(user.role) || (user.role === 'teacher' && perms.includes('manage_student_status'));
  if (!canToggle) return c.json({ error: 'Forbidden' }, 403);

  const target = await c.env.DB.prepare('SELECT id, client_id, email, first_name, last_name, role FROM users WHERE id = ?')
    .bind(targetId)
    .first<{ id: string; client_id: string | null; email: string; first_name: string; last_name: string; role: UserRole }>();
  if (!target) return c.json({ error: 'Member not found' }, 404);
  if (target.id === user.id) return c.json({ error: 'Cannot disable your own account' }, 400);
  if (user.role !== 'super_admin' && target.client_id !== user.clientId) return c.json({ error: 'Forbidden' }, 403);
  if (user.role === 'teacher' && target.role !== 'student') return c.json({ error: 'Teachers can only manage student status' }, 403);

  const body = await c.req.json<{ isActive: boolean }>();
  await c.env.DB.prepare('UPDATE users SET is_active = ? WHERE id = ?').bind(body.isActive ? 1 : 0, targetId).run();

  if (target.client_id) {
    await writeAuditLog(c.env.DB, {
      clientId: target.client_id,
      actor: user,
      action: body.isActive ? 'member_activated' : 'member_disabled',
      targetType: 'user',
      targetId,
      targetLabel: `${target.first_name} ${target.last_name} (${target.email})`,
    });
  }
  return c.json({ ok: true });
});

app.delete('/api/users/:id', async (c) => {
  const user = c.get('user');
  const targetId = c.req.param('id');
  const perms = await getUserDelegatedPermissions(c.env.DB, user.id, user.clientId);
  const canDelete = ['admin', 'super_admin'].includes(user.role) || (user.role === 'teacher' && perms.includes('manage_student_status'));
  if (!canDelete) return c.json({ error: 'Forbidden' }, 403);

  const target = await c.env.DB.prepare('SELECT id, client_id, email, first_name, last_name, role FROM users WHERE id = ?')
    .bind(targetId)
    .first<{ id: string; client_id: string | null; email: string; first_name: string; last_name: string; role: UserRole }>();
  if (!target) return c.json({ error: 'Member not found' }, 404);
  if (target.id === user.id) return c.json({ error: 'Cannot delete your own account' }, 400);
  if (user.role !== 'super_admin' && target.client_id !== user.clientId) return c.json({ error: 'Forbidden' }, 403);
  if (user.role === 'teacher' && target.role !== 'student') return c.json({ error: 'Teachers can only remove students' }, 403);

  await c.env.DB.prepare('DELETE FROM group_members WHERE user_id = ?').bind(targetId).run();
  await c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(targetId).run();

  if (target.client_id) {
    await writeAuditLog(c.env.DB, {
      clientId: target.client_id,
      actor: user,
      action: 'member_deleted',
      targetType: 'user',
      targetId,
      targetLabel: `${target.first_name} ${target.last_name} (${target.email})`,
    });
  }
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Organization Structure (Classes / Departments / Delegated Heads)
// ---------------------------------------------------------------------------
app.get('/api/org-units', async (c) => {
  const user = c.get('user');
  if (!user.clientId && user.role !== 'super_admin') return c.json({ units: [] });
  const clientId = user.role === 'super_admin' ? c.req.query('clientId') || user.clientId : user.clientId;
  if (!clientId) return c.json({ units: [] });

  const { results } = await c.env.DB.prepare(
    `SELECT ug.*,
      (SELECT first_name || ' ' || last_name FROM users u WHERE u.id = ug.head_user_id) as head_name,
      (SELECT COUNT(*) FROM group_members gm WHERE gm.group_id = ug.id) as member_count
     FROM user_groups ug
     WHERE ug.client_id = ?
     ORDER BY ug.created_at DESC`,
  )
    .bind(clientId)
    .all<{
      id: string;
      name: string;
      unit_type: string;
      head_user_id: string | null;
      head_name: string | null;
      head_permissions_json: string;
      member_count: number;
    }>();

  const { results: memberships } = await c.env.DB.prepare(
    `SELECT gm.group_id, gm.user_id FROM group_members gm
     JOIN user_groups ug ON ug.id = gm.group_id
     WHERE ug.client_id = ?`,
  )
    .bind(clientId)
    .all<{ group_id: string; user_id: string }>();

  const membersByGroup = new Map<string, string[]>();
  for (const m of memberships) {
    const arr = membersByGroup.get(m.group_id) || [];
    arr.push(m.user_id);
    membersByGroup.set(m.group_id, arr);
  }

  return c.json({
    units: results.map((u) => {
      let permissions: string[] = [];
      try {
        permissions = JSON.parse(u.head_permissions_json || '[]') as string[];
      } catch {
        permissions = [];
      }
      return {
        ...u,
        permissions,
        memberIds: membersByGroup.get(u.id) || [],
      };
    }),
  });
});

app.post('/api/org-units', async (c) => {
  const user = c.get('user');
  if (!['admin', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  if (!user.clientId) return c.json({ error: 'Institution required' }, 400);

  const body = await c.req.json<{ name: string; unitType?: string; headUserId?: string | null; permissions?: string[] }>();
  if (!body.name?.trim()) return c.json({ error: 'Unit name is required' }, 400);

  const id = crypto.randomUUID();
  const permsJson = JSON.stringify(body.permissions || []);
  await c.env.DB.prepare(
    'INSERT INTO user_groups (id, client_id, name, unit_type, head_user_id, head_permissions_json) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(id, user.clientId, body.name.trim(), body.unitType || 'class', body.headUserId ?? null, permsJson)
    .run();

  await writeAuditLog(c.env.DB, {
    clientId: user.clientId,
    actor: user,
    action: 'org_unit_created',
    targetType: 'org_unit',
    targetId: id,
    targetLabel: body.name.trim(),
    details: { unitType: body.unitType || 'class', headUserId: body.headUserId ?? null, permissions: body.permissions || [] },
  });

  return c.json({ id, name: body.name.trim() }, 201);
});

app.patch('/api/org-units/:id', async (c) => {
  const user = c.get('user');
  if (!['admin', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const id = c.req.param('id');

  const existing = await c.env.DB.prepare('SELECT id, client_id, name FROM user_groups WHERE id = ?')
    .bind(id)
    .first<{ id: string; client_id: string; name: string }>();
  if (!existing) return c.json({ error: 'Unit not found' }, 404);
  if (user.role !== 'super_admin' && existing.client_id !== user.clientId) return c.json({ error: 'Forbidden' }, 403);

  const body = await c.req.json<{
    name?: string;
    unitType?: string;
    headUserId?: string | null;
    permissions?: string[];
    memberIds?: string[];
  }>();

  await c.env.DB.prepare(
    `UPDATE user_groups SET
      name = COALESCE(?, name),
      unit_type = COALESCE(?, unit_type),
      head_user_id = ?,
      head_permissions_json = COALESCE(?, head_permissions_json)
     WHERE id = ?`,
  )
    .bind(
      body.name?.trim() ?? null,
      body.unitType ?? null,
      body.headUserId === undefined ? null : body.headUserId,
      body.permissions ? JSON.stringify(body.permissions) : null,
      id,
    )
    .run();

  if (Array.isArray(body.memberIds)) {
    await c.env.DB.prepare('DELETE FROM group_members WHERE group_id = ?').bind(id).run();
    for (const uid of body.memberIds) {
      await c.env.DB.prepare('INSERT OR IGNORE INTO group_members (group_id, user_id) VALUES (?, ?)').bind(id, uid).run();
    }
  }

  await writeAuditLog(c.env.DB, {
    clientId: existing.client_id,
    actor: user,
    action: 'org_unit_updated',
    targetType: 'org_unit',
    targetId: id,
    targetLabel: body.name?.trim() || existing.name,
    details: { headUserId: body.headUserId, permissions: body.permissions, memberCount: body.memberIds?.length },
  });

  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Institution Analytics & Audit Logs
// ---------------------------------------------------------------------------
app.get('/api/analytics/institution', async (c) => {
  const user = c.get('user');
  if (!['admin', 'teacher', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const clientId = user.role === 'super_admin' ? c.req.query('clientId') || user.clientId : user.clientId;
  if (!clientId) return c.json({ summary: {}, attendanceBreakdown: {}, leaveBreakdown: {}, unitStats: [] });

  const groupId = c.req.query('groupId') || '';

  const userRows = groupId
    ? await c.env.DB.prepare(
        `SELECT u.role, u.is_active FROM users u
         JOIN group_members gm ON gm.user_id = u.id
         WHERE u.client_id = ? AND gm.group_id = ?`,
      )
        .bind(clientId, groupId)
        .all<{ role: string; is_active: number }>()
    : await c.env.DB.prepare('SELECT role, is_active FROM users WHERE client_id = ?')
        .bind(clientId)
        .all<{ role: string; is_active: number }>();

  let activeStudents = 0;
  let disabledStudents = 0;
  let totalStaff = 0;
  for (const r of userRows.results) {
    if (r.role === 'student' || r.role === 'parent') {
      if (r.is_active) activeStudents++;
      else disabledStudents++;
    } else {
      totalStaff++;
    }
  }

  const attRows = groupId
    ? await c.env.DB.prepare(
        `SELECT ar.status, COUNT(*) as cnt FROM attendance_records ar
         JOIN group_members gm ON gm.user_id = ar.student_id
         WHERE ar.client_id = ? AND gm.group_id = ?
         GROUP BY ar.status`,
      )
        .bind(clientId, groupId)
        .all<{ status: string; cnt: number }>()
    : await c.env.DB.prepare('SELECT status, COUNT(*) as cnt FROM attendance_records WHERE client_id = ? GROUP BY status')
        .bind(clientId)
        .all<{ status: string; cnt: number }>();

  const attMap: Record<string, number> = { present: 0, absent: 0, late: 0 };
  for (const a of attRows.results) attMap[a.status] = a.cnt;

  const leaveRows = groupId
    ? await c.env.DB.prepare(
        `SELECT lr.status, COUNT(*) as cnt FROM leave_requests lr
         JOIN group_members gm ON gm.user_id = lr.student_id
         WHERE lr.client_id = ? AND gm.group_id = ?
         GROUP BY lr.status`,
      )
        .bind(clientId, groupId)
        .all<{ status: string; cnt: number }>()
    : await c.env.DB.prepare('SELECT status, COUNT(*) as cnt FROM leave_requests WHERE client_id = ? GROUP BY status')
        .bind(clientId)
        .all<{ status: string; cnt: number }>();

  const leaveMap: Record<string, number> = { pending: 0, approved: 0, rejected: 0 };
  for (const l of leaveRows.results) leaveMap[l.status] = l.cnt;

  const { results: unitRows } = await c.env.DB.prepare(
    `SELECT ug.id, ug.name, ug.unit_type,
      (SELECT COUNT(*) FROM group_members gm WHERE gm.group_id = ug.id) as member_count,
      (SELECT COUNT(*) FROM attendance_records ar JOIN group_members gm2 ON gm2.user_id = ar.student_id WHERE gm2.group_id = ug.id AND ar.status = 'present') as present_cnt,
      (SELECT COUNT(*) FROM attendance_records ar2 JOIN group_members gm3 ON gm3.user_id = ar2.student_id WHERE gm3.group_id = ug.id) as total_att
     FROM user_groups ug WHERE ug.client_id = ? ORDER BY ug.name ASC`,
  )
    .bind(clientId)
    .all<{ id: string; name: string; unit_type: string; member_count: number; present_cnt: number; total_att: number }>();

  return c.json({
    summary: {
      totalMembers: activeStudents + disabledStudents + totalStaff,
      activeStudents,
      disabledStudents,
      totalStaff,
    },
    attendanceBreakdown: {
      present: attMap.present,
      absent: attMap.absent,
      late: attMap.late,
      total: attMap.present + attMap.absent + attMap.late,
    },
    leaveBreakdown: {
      pending: leaveMap.pending,
      approved: leaveMap.approved,
      rejected: leaveMap.rejected,
      total: leaveMap.pending + leaveMap.approved + leaveMap.rejected,
    },
    unitStats: unitRows.map((u) => ({
      id: u.id,
      name: u.name,
      unitType: u.unit_type,
      memberCount: u.member_count,
      attendanceRate: u.total_att > 0 ? Math.round((u.present_cnt / u.total_att) * 100) : 100,
    })),
  });
});

app.get('/api/audit-logs', async (c) => {
  const user = c.get('user');
  const perms = await getUserDelegatedPermissions(c.env.DB, user.id, user.clientId);
  const canView = ['admin', 'super_admin'].includes(user.role) || (user.role === 'teacher' && perms.includes('view_audit_logs'));
  if (!canView) return c.json({ error: 'Forbidden' }, 403);
  if (!user.clientId && user.role !== 'super_admin') return c.json({ logs: [] });

  const clientId = user.role === 'super_admin' ? c.req.query('clientId') || user.clientId : user.clientId;
  if (user.role !== 'super_admin' && clientId) {
    const sub = await syncAndGetInstitutionSubscription(c.env.DB, clientId);
    if (sub && !sub.policy.auditLogs) {
      return c.json(
        {
          error: 'Full Audit History requires Campus Yearly or Institution Enterprise.',
          code: 'PLAN_FEATURE_LOCKED',
          requiredPlan: 'campus_yearly',
        },
        403,
      );
    }
  }
  const { results } = await c.env.DB.prepare(
    'SELECT * FROM audit_logs WHERE client_id = ? ORDER BY created_at DESC LIMIT 60',
  )
    .bind(clientId)
    .all();
  return c.json({ logs: results });
});

// ---------------------------------------------------------------------------
// Courses & Assignments
// ---------------------------------------------------------------------------
app.get('/api/courses', async (c) => {
  const user = c.get('user');
  if (!user.clientId && user.role !== 'super_admin') return c.json({ courses: [] });

  if (user.role === 'admin' || user.role === 'super_admin' || user.role === 'teacher') {
    const clientId = user.role === 'super_admin' ? c.req.query('clientId') || user.clientId : user.clientId;
    const { results } = await c.env.DB.prepare(
      `SELECT co.*,
        (SELECT COUNT(*) FROM documents d WHERE d.course_id = co.id) as document_count,
        (SELECT COUNT(*) FROM issues i WHERE i.course_id = co.id AND i.status = 'open') as open_issues_count
       FROM courses co WHERE co.client_id = ? ORDER BY co.created_at DESC`,
    )
      .bind(clientId)
      .all();
    return c.json({ courses: results });
  }

  // Students see published courses assigned directly OR via group_members
  const { results } = await c.env.DB.prepare(
    `SELECT DISTINCT co.*,
      (SELECT COUNT(*) FROM documents d WHERE d.course_id = co.id) as document_count,
      (SELECT COUNT(*) FROM issues i WHERE i.course_id = co.id AND i.status = 'open') as open_issues_count
     FROM courses co
     LEFT JOIN course_assignments ca ON ca.course_id = co.id
     LEFT JOIN group_members gm ON gm.group_id = ca.group_id
     WHERE co.client_id = ? AND co.is_published = 1
       AND (ca.user_id = ? OR gm.user_id = ? OR NOT EXISTS (SELECT 1 FROM course_assignments ca2 WHERE ca2.course_id = co.id))
     ORDER BY co.created_at DESC`,
  )
    .bind(user.clientId, user.id, user.id)
    .all();
  return c.json({ courses: results });
});

app.post('/api/courses', async (c) => {
  const user = c.get('user');
  if (!['admin', 'teacher', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  if (!user.clientId) return c.json({ error: 'Institution required' }, 400);

  const body = await c.req.json<{ title: string; description?: string; socraticMode?: boolean; isPublished?: boolean }>();
  if (!body.title) return c.json({ error: 'title required' }, 400);

  if (user.role !== 'super_admin') {
    const sub = await syncAndGetInstitutionSubscription(c.env.DB, user.clientId);
    if (sub && sub.policy.maxCourses !== null) {
      const countRow = await c.env.DB.prepare('SELECT COUNT(*) as total FROM courses WHERE client_id = ?')
        .bind(user.clientId)
        .first<{ total: number }>();
      if ((countRow?.total ?? 0) >= sub.policy.maxCourses) {
        return c.json(
          {
            error: `Your ${sub.policy.label} plan supports up to ${sub.policy.maxCourses} active courses. Upgrade to Campus Yearly for unlimited courses.`,
            code: 'PLAN_LIMIT_REACHED',
            requiredPlan: 'campus_yearly',
          },
          403,
        );
      }
    }
  }

  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    'INSERT INTO courses (id, client_id, teacher_id, title, description, socratic_mode, is_published) VALUES (?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(id, user.clientId, user.id, body.title.trim(), body.description ?? '', body.socraticMode ? 1 : 0, body.isPublished ? 1 : 0)
    .run();
  await writeAuditLog(c.env.DB, {
    clientId: user.clientId,
    actor: user,
    action: 'course_created',
    targetType: 'course',
    targetId: id,
    targetLabel: body.title.trim(),
  });
  return c.json({ id, title: body.title.trim() }, 201);
});

app.patch('/api/courses/:id', async (c) => {
  const user = c.get('user');
  if (!['admin', 'teacher', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const courseId = c.req.param('id');
  const body = await c.req.json<{ title?: string; description?: string; socraticMode?: boolean; isPublished?: boolean }>();

  await c.env.DB.prepare(
    `UPDATE courses SET
      title = COALESCE(?, title),
      description = COALESCE(?, description),
      socratic_mode = COALESCE(?, socratic_mode),
      is_published = COALESCE(?, is_published),
      updated_at = datetime('now')
     WHERE id = ? AND client_id = ?`,
  )
    .bind(
      body.title ?? null,
      body.description ?? null,
      body.socraticMode === undefined ? null : body.socraticMode ? 1 : 0,
      body.isPublished === undefined ? null : body.isPublished ? 1 : 0,
      courseId,
      user.clientId,
    )
    .run();

  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Documents (Tigris / R2) + Vectorize Chunk Ingestion
// ---------------------------------------------------------------------------
app.get('/api/courses/:id/documents', async (c) => {
  const user = c.get('user');
  const courseId = c.req.param('id');
  const { results } = await c.env.DB.prepare(
    'SELECT * FROM documents WHERE course_id = ? AND client_id = ? ORDER BY created_at DESC',
  )
    .bind(courseId, user.clientId)
    .all();
  return c.json({ documents: results });
});

app.post('/api/courses/:id/documents', async (c) => {
  const user = c.get('user');
  if (!['admin', 'teacher', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  if (!user.clientId) return c.json({ error: 'Institution required' }, 400);

  const courseId = c.req.param('id');
  const formData = await c.req.formData();
  const file = formData.get('file') as File | null;
  const rawText = formData.get('textContent') as string | null;
  const docName = (formData.get('name') as string | null) || file?.name || 'course-notes.txt';

  const docId = crypto.randomUUID();
  const storageKey = `${user.clientId}/${courseId}/${docId}-${docName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const buffer = file ? await file.arrayBuffer() : new TextEncoder().encode(rawText || '').buffer;
  const mimeType = file?.type || 'text/plain';

  const uploaded = await putStorageObject(c.env, storageKey, buffer, mimeType);
  await c.env.DB.prepare(
    'INSERT INTO documents (id, client_id, course_id, name, storage_provider, storage_key, mime_type, embedding_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(docId, user.clientId, courseId, docName, uploaded.provider, uploaded.key, mimeType, 'processing')
    .run();

  return c.json({ id: docId, storageProvider: uploaded.provider, storageKey: uploaded.key }, 201);
});

app.post('/api/documents/:id/ingest', async (c) => {
  const user = c.get('user');
  if (!['admin', 'teacher', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const docId = c.req.param('id');
  const body = await c.req.json<{ chunks: Array<{ content: string; pageLabel?: string }> }>();

  const doc = await c.env.DB.prepare('SELECT id, client_id, course_id FROM documents WHERE id = ? AND client_id = ?')
    .bind(docId, user.clientId)
    .first<{ id: string; client_id: string; course_id: string }>();
  if (!doc) return c.json({ error: 'Document not found' }, 404);

  const chunks = (body.chunks || []).filter((ch) => ch.content.trim().length > 0);
  if (chunks.length === 0) return c.json({ error: 'chunks array required' }, 400);

  const embeddings = await embedTexts(
    c.env,
    chunks.map((ch) => ch.content),
  );

  const vectors: VectorizeVector[] = [];
  for (let i = 0; i < chunks.length; i++) {
    const chunkId = crypto.randomUUID();
    await c.env.DB.prepare(
      'INSERT INTO document_chunks (id, client_id, course_id, document_id, chunk_index, page_label, content) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(chunkId, doc.client_id, doc.course_id, doc.id, i, chunks[i].pageLabel ?? null, chunks[i].content)
      .run();

    vectors.push({
      id: chunkId,
      values: embeddings[i],
      metadata: {
        client_id: doc.client_id,
        course_id: doc.course_id,
        document_id: doc.id,
      },
    });
  }

  await c.env.VECTORIZE.upsert(vectors);
  await c.env.DB.prepare("UPDATE documents SET embedding_status = 'completed', chunk_count = ? WHERE id = ?")
    .bind(chunks.length, doc.id)
    .run();

  return c.json({ ok: true, indexedChunks: chunks.length });
});

app.get('/api/files/:docId', async (c) => {
  const user = c.get('user');
  const docId = c.req.param('docId');
  const doc = await c.env.DB.prepare(
    'SELECT storage_provider, storage_key, name FROM documents WHERE id = ? AND client_id = ?',
  )
    .bind(docId, user.clientId)
    .first<{ storage_provider: string; storage_key: string; name: string }>();
  if (!doc) return c.json({ error: 'Not found' }, 404);

  const obj = await getStorageObject(c.env, doc.storage_provider, doc.storage_key);
  if (!obj) return c.json({ error: 'File missing in storage' }, 404);

  return new Response(obj.body, {
    headers: {
      'Content-Type': obj.contentType,
      'Content-Disposition': `inline; filename="${doc.name}"`,
    },
  });
});

app.delete('/api/documents/:id', async (c) => {
  const user = c.get('user');
  if (!['admin', 'teacher', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const docId = c.req.param('id');
  const doc = await c.env.DB.prepare('SELECT storage_provider, storage_key FROM documents WHERE id = ? AND client_id = ?')
    .bind(docId, user.clientId)
    .first<{ storage_provider: string; storage_key: string }>();
  if (!doc) return c.json({ error: 'Not found' }, 404);

  const { results: chunkRows } = await c.env.DB.prepare('SELECT id FROM document_chunks WHERE document_id = ?')
    .bind(docId)
    .all<{ id: string }>();
  if (chunkRows.length > 0) {
    await c.env.VECTORIZE.deleteByIds(chunkRows.map((r) => r.id));
  }
  await deleteStorageObject(c.env, doc.storage_provider, doc.storage_key);
  await c.env.DB.prepare('DELETE FROM documents WHERE id = ?').bind(docId).run();
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Course RAG Chat + Socratic Mode + Auto-Flagged Knowledge Gap Issues
// ---------------------------------------------------------------------------
app.get('/api/courses/:id/sessions', async (c) => {
  const user = c.get('user');
  const courseId = c.req.param('id');
  const { results } = await c.env.DB.prepare(
    'SELECT * FROM chat_sessions WHERE course_id = ? AND user_id = ? AND client_id = ? ORDER BY updated_at DESC LIMIT 15',
  )
    .bind(courseId, user.id, user.clientId)
    .all();
  return c.json({ sessions: results });
});

app.get('/api/sessions/:id/messages', async (c) => {
  const user = c.get('user');
  const sessionId = c.req.param('id');
  const session = await c.env.DB.prepare('SELECT id FROM chat_sessions WHERE id = ? AND user_id = ?')
    .bind(sessionId, user.id)
    .first();
  if (!session) return c.json({ error: 'Not found' }, 404);

  const { results } = await c.env.DB.prepare(
    'SELECT * FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC',
  )
    .bind(sessionId)
    .all();
  return c.json({ messages: results });
});

app.post('/api/courses/:id/chat', async (c) => {
  const user = c.get('user');
  if (!user.clientId) return c.json({ error: 'Institution required' }, 400);
  const courseId = c.req.param('id');
  const body = await c.req.json<{ sessionId?: string; message: string; socraticOverride?: boolean }>();
  if (!body.message?.trim()) return c.json({ error: 'message required' }, 400);

  const course = await c.env.DB.prepare('SELECT id, title, socratic_mode FROM courses WHERE id = ? AND client_id = ?')
    .bind(courseId, user.clientId)
    .first<{ id: string; title: string; socratic_mode: number }>();
  if (!course) return c.json({ error: 'Course not found' }, 404);

  const settings = await c.env.DB.prepare('SELECT groq_api_key, groq_model_name FROM client_settings WHERE client_id = ?')
    .bind(user.clientId)
    .first<{ groq_api_key: string | null; groq_model_name: string }>();

  let sessionId = body.sessionId;
  if (!sessionId) {
    sessionId = crypto.randomUUID();
    await c.env.DB.prepare('INSERT INTO chat_sessions (id, client_id, course_id, user_id, title) VALUES (?, ?, ?, ?, ?)')
      .bind(sessionId, user.clientId, courseId, user.id, body.message.trim().slice(0, 60))
      .run();
  }

  await c.env.DB.prepare("INSERT INTO chat_messages (id, session_id, sender_type, content) VALUES (?, ?, 'user', ?)")
    .bind(crypto.randomUUID(), sessionId, body.message.trim())
    .run();

  // Vectorize retrieval
  const { matches } = await searchCourseVectors(c.env, body.message.trim(), user.clientId, courseId, 5);
  const threshold = parseFloat(c.env.RAG_CONFIDENCE_THRESHOLD || '0.62');
  const topScore = matches[0]?.score ?? 0;

  let citations: RagCitation[] = [];
  if (matches.length > 0) {
    const placeholders = matches.map(() => '?').join(',');
    const { results: chunkRows } = await c.env.DB.prepare(
      `SELECT dc.id, dc.document_id, dc.page_label, dc.content, d.name as document_name
       FROM document_chunks dc
       JOIN documents d ON d.id = dc.document_id
       WHERE dc.id IN (${placeholders})`,
    )
      .bind(...matches.map((m) => m.id))
      .all<{ id: string; document_id: string; page_label: string | null; content: string; document_name: string }>();

    const scoreMap = new Map(matches.map((m) => [m.id, m.score]));
    citations = chunkRows.map((row) => ({
      chunkId: row.id,
      documentId: row.document_id,
      documentName: row.document_name,
      pageLabel: row.page_label,
      score: scoreMap.get(row.id) ?? 0,
      excerpt: row.content,
    }));
  }

  const relevantCitations = citations.filter((ct) => ct.score >= threshold);
  let assistantReply = '';
  let autoIssueCode: string | null = null;

  if (relevantCitations.length === 0) {
    // Auto-create Knowledge Gap Issue instead of hallucinating!
    const issueId = crypto.randomUUID();
    autoIssueCode = `GAP-${Math.floor(100 + Math.random() * 900)}`;
    await c.env.DB.prepare(
      `INSERT INTO issues (id, code, client_id, course_id, created_by, source, status, title, context_body)
       VALUES (?, ?, ?, ?, ?, 'auto_rag_gap', 'open', ?, ?)`,
    )
      .bind(
        issueId,
        autoIssueCode,
        user.clientId,
        courseId,
        user.id,
        `Missing syllabus coverage: ${body.message.trim().slice(0, 70)}`,
        `Student question: "${body.message.trim()}"\nTop RAG similarity: ${(topScore * 100).toFixed(0)}% (below ${(threshold * 100).toFixed(0)}% threshold).`,
      )
      .run();

    assistantReply = `I could not find a verified answer in **${course.title}**'s course materials (top match: ${(topScore * 100).toFixed(0)}%).\n\nTo avoid guessing, I automatically logged Knowledge Gap **#${autoIssueCode}** for your faculty so they can upload notes or provide a verified answer.`;
  } else {
    const useSocratic = body.socraticOverride ?? Boolean(course.socratic_mode);
    const contextBlock = relevantCitations
      .map((ct, idx) => `[${idx + 1}] (${ct.documentName}${ct.pageLabel ? `, ${ct.pageLabel}` : ''}): ${ct.excerpt}`)
      .join('\n\n');

    const systemPrompt = useSocratic
      ? `You are EdAI in Socratic Tutor Mode for "${course.title}". Guide the student with targeted hints and exact source references from the context below—do NOT hand over the final homework answer directly. Cite sources like [1].\n\nContext:\n${contextBlock}`
      : `You are EdAI, a strict grounded academic assistant for "${course.title}". Answer ONLY using the verified course context below. Cite sources like [1]. If something is missing, say so clearly.\n\nContext:\n${contextBlock}`;

    assistantReply = await callServerLlm(c.env, settings?.groq_api_key, settings?.groq_model_name || c.env.DEFAULT_LLM_MODEL, [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: body.message.trim() },
    ]);
  }

  const msgId = crypto.randomUUID();
  await c.env.DB.prepare(
    "INSERT INTO chat_messages (id, session_id, sender_type, content, citations_json, confidence_score) VALUES (?, ?, 'assistant', ?, ?, ?)",
  )
    .bind(msgId, sessionId, assistantReply, JSON.stringify(relevantCitations), topScore)
    .run();
  await c.env.DB.prepare("UPDATE chat_sessions SET updated_at = datetime('now') WHERE id = ?").bind(sessionId).run();

  return c.json({
    sessionId,
    messageId: msgId,
    reply: assistantReply,
    citations: relevantCitations,
    confidenceScore: topScore,
    autoIssueCode,
  });
});

// ---------------------------------------------------------------------------
// Issues (Auto-RAG Gaps, Student Flags, Teacher-Raised Issues) + 1-Click AI Polish
// ---------------------------------------------------------------------------
app.get('/api/issues', async (c) => {
  const user = c.get('user');
  const courseId = c.req.query('courseId');
  const status = c.req.query('status');

  let sql = `SELECT i.*, co.title as course_title, u.first_name || ' ' || u.last_name as creator_name
             FROM issues i
             JOIN courses co ON co.id = i.course_id
             JOIN users u ON u.id = i.created_by
             WHERE i.client_id = ?`;
  const params: unknown[] = [user.clientId];

  if (courseId) {
    sql += ' AND i.course_id = ?';
    params.push(courseId);
  }
  if (status) {
    sql += ' AND i.status = ?';
    params.push(status);
  }
  sql += ' ORDER BY i.created_at DESC';

  const { results } = await c.env.DB.prepare(sql).bind(...params).all();
  return c.json({ issues: results });
});

app.post('/api/issues', async (c) => {
  const user = c.get('user');
  if (!user.clientId) return c.json({ error: 'Institution required' }, 400);
  const body = await c.req.json<{
    courseId: string;
    title: string;
    contextBody: string;
    source?: 'student_flag' | 'teacher_issue';
  }>();

  const id = crypto.randomUUID();
  const source = user.role === 'teacher' || user.role === 'admin' ? body.source || 'teacher_issue' : 'student_flag';
  const code = source === 'teacher_issue' ? `FAC-${Math.floor(100 + Math.random() * 900)}` : `ISS-${Math.floor(100 + Math.random() * 900)}`;

  await c.env.DB.prepare(
    `INSERT INTO issues (id, code, client_id, course_id, created_by, source, status, title, context_body)
     VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
  )
    .bind(id, code, user.clientId, body.courseId, user.id, source, body.title.trim(), body.contextBody.trim())
    .run();

  return c.json({ id, code, source }, 201);
});

app.post('/api/issues/:id/polish', async (c) => {
  const user = c.get('user');
  if (!['admin', 'teacher', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const issueId = c.req.param('id');
  const body = await c.req.json<{ draftAnswer: string; indexToRag?: boolean }>();

  const issue = await c.env.DB.prepare('SELECT * FROM issues WHERE id = ? AND client_id = ?')
    .bind(issueId, user.clientId)
    .first<{ id: string; code: string; course_id: string; client_id: string; created_by: string | null; title: string; context_body: string }>();
  if (!issue) return c.json({ error: 'Issue not found' }, 404);

  const settings = await c.env.DB.prepare('SELECT groq_api_key, groq_model_name FROM client_settings WHERE client_id = ?')
    .bind(user.clientId)
    .first<{ groq_api_key: string | null; groq_model_name: string }>();

  const polished = await callServerLlm(c.env, settings?.groq_api_key, settings?.groq_model_name || c.env.DEFAULT_LLM_MODEL, [
    {
      role: 'system',
      content:
        'You are an academic curriculum editor. Rewrite the instructor draft into a clear, accurate, concise, student-friendly explanation ready to be added to official course notes.',
    },
    {
      role: 'user',
      content: `Issue: ${issue.title}\nContext: ${issue.context_body}\nInstructor Draft: ${body.draftAnswer}`,
    },
  ]);

  let indexed = 0;
  if (body.indexToRag !== false) {
    const docId = crypto.randomUUID();
    const chunkId = crypto.randomUUID();
    const docName = `Faculty_Resolution_${issue.code}.md`;
    const fullDoc = `# ${issue.title}\n\n${polished}`;
    const [vec] = await embedTexts(c.env, [fullDoc]);

    await c.env.DB.prepare(
      "INSERT INTO documents (id, client_id, course_id, name, storage_provider, storage_key, mime_type, embedding_status, chunk_count) VALUES (?, ?, ?, ?, 'inline', ?, 'text/markdown', 'completed', 1)",
    )
      .bind(docId, issue.client_id, issue.course_id, docName, `inline/${docId}`)
      .run();

    await c.env.DB.prepare(
      "INSERT INTO document_chunks (id, client_id, course_id, document_id, chunk_index, page_label, content) VALUES (?, ?, ?, ?, 0, ?, ?)",
    )
      .bind(chunkId, issue.client_id, issue.course_id, docId, `Issue ${issue.code}`, fullDoc)
      .run();

    await c.env.VECTORIZE.upsert([
      {
        id: chunkId,
        values: vec,
        metadata: { client_id: issue.client_id, course_id: issue.course_id, document_id: docId },
      },
    ]);
    indexed = 1;
  }

  await c.env.DB.prepare(
    "UPDATE issues SET resolution_answer = ?, resolved_by = ?, status = 'resolved', is_indexed_to_rag = ?, updated_at = datetime('now') WHERE id = ?",
  )
    .bind(polished, user.id, indexed, issue.id)
    .run();

  if (issue.created_by) {
    c.executionCtx.waitUntil(
      sendExpoPush(c.env.DB, [issue.created_by], {
        title: `Issue #${issue.code} Resolved`,
        body: `Faculty answered: ${issue.title}`,
        data: { courseId: issue.course_id, issueId: issue.id },
      }),
    );
  }

  return c.json({ ok: true, polishedAnswer: polished, isIndexedToRag: Boolean(indexed) });
});

app.get('/api/issues/:id/comments', async (c) => {
  const issueId = c.req.param('id');
  const { results } = await c.env.DB.prepare(
    `SELECT ic.*, u.first_name || ' ' || u.last_name as author_name
     FROM issue_comments ic JOIN users u ON u.id = ic.user_id
     WHERE ic.issue_id = ? ORDER BY ic.created_at ASC`,
  )
    .bind(issueId)
    .all();
  return c.json({ comments: results });
});

app.post('/api/issues/:id/comments', async (c) => {
  const user = c.get('user');
  const issueId = c.req.param('id');
  const body = await c.req.json<{ content: string }>();
  const id = crypto.randomUUID();
  await c.env.DB.prepare('INSERT INTO issue_comments (id, issue_id, user_id, role, content) VALUES (?, ?, ?, ?, ?)')
    .bind(id, issueId, user.id, user.role, body.content.trim())
    .run();
  return c.json({ id }, 201);
});

// ---------------------------------------------------------------------------
// Campus OS: Attendance, Leaves, Quizzes, Reports, Notifications
// ---------------------------------------------------------------------------
app.get('/api/attendance', async (c) => {
  const user = c.get('user');
  const courseId = c.req.query('courseId');
  const studentId = user.role === 'student' ? user.id : c.req.query('studentId');

  let sql = `SELECT ar.*, co.title as course_title, u.first_name || ' ' || u.last_name as student_name
             FROM attendance_records ar
             JOIN courses co ON co.id = ar.course_id
             JOIN users u ON u.id = ar.student_id
             WHERE ar.client_id = ?`;
  const params: unknown[] = [user.clientId];

  if (courseId) {
    sql += ' AND ar.course_id = ?';
    params.push(courseId);
  }
  if (studentId) {
    sql += ' AND ar.student_id = ?';
    params.push(studentId);
  }
  sql += ' ORDER BY ar.attendance_date DESC LIMIT 100';

  const { results } = await c.env.DB.prepare(sql).bind(...params).all();
  return c.json({ records: results });
});

app.post('/api/attendance', async (c) => {
  const user = c.get('user');
  if (!['admin', 'teacher', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const body = await c.req.json<{
    courseId: string;
    date: string;
    entries: Array<{ studentId: string; status: 'present' | 'absent' | 'late' | 'excused'; note?: string }>;
  }>();

  for (const entry of body.entries) {
    await c.env.DB.prepare(
      `INSERT INTO attendance_records (id, client_id, course_id, student_id, marked_by, attendance_date, status, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(course_id, student_id, attendance_date) DO UPDATE SET
         status = excluded.status, note = excluded.note, marked_by = excluded.marked_by`,
    )
      .bind(crypto.randomUUID(), user.clientId, body.courseId, entry.studentId, user.id, body.date, entry.status, entry.note ?? null)
      .run();
  }

  return c.json({ ok: true, count: body.entries.length });
});

app.get('/api/leaves', async (c) => {
  const user = c.get('user');
  let sql = `SELECT lr.*, u.first_name || ' ' || u.last_name as student_name
             FROM leave_requests lr JOIN users u ON u.id = lr.student_id
             WHERE lr.client_id = ?`;
  const params: unknown[] = [user.clientId];
  if (user.role === 'student') {
    sql += ' AND lr.student_id = ?';
    params.push(user.id);
  }
  sql += ' ORDER BY lr.created_at DESC';
  const { results } = await c.env.DB.prepare(sql).bind(...params).all();
  return c.json({ leaves: results });
});

app.post('/api/leaves', async (c) => {
  const user = c.get('user');
  const body = await c.req.json<{ fromDate: string; toDate: string; leaveType: 'medical' | 'personal' | 'academic'; reason: string }>();
  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    'INSERT INTO leave_requests (id, client_id, student_id, from_date, to_date, leave_type, reason) VALUES (?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(id, user.clientId, user.id, body.fromDate, body.toDate, body.leaveType || 'medical', body.reason.trim())
    .run();
  return c.json({ id, status: 'pending' }, 201);
});

app.patch('/api/leaves/:id', async (c) => {
  const user = c.get('user');
  if (!['admin', 'teacher', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const leaveId = c.req.param('id');
  const body = await c.req.json<{ status: 'approved' | 'rejected'; reviewNote?: string }>();
  await c.env.DB.prepare(
    "UPDATE leave_requests SET status = ?, reviewed_by = ?, review_note = ?, updated_at = datetime('now') WHERE id = ? AND client_id = ?",
  )
    .bind(body.status, user.id, body.reviewNote ?? null, leaveId, user.clientId)
    .run();

  const leaveRow = await c.env.DB.prepare(
    'SELECT student_id, from_date, to_date FROM leave_requests WHERE id = ?',
  )
    .bind(leaveId)
    .first<{ student_id: string; from_date: string; to_date: string }>();
  if (leaveRow?.student_id) {
    c.executionCtx.waitUntil(
      sendExpoPush(c.env.DB, [leaveRow.student_id], {
        title: `Leave ${body.status === 'approved' ? 'Approved' : 'Rejected'}`,
        body: `Your leave (${leaveRow.from_date} to ${leaveRow.to_date}) was ${body.status}.`,
        data: { leaveId },
      }),
    );
  }

  return c.json({ ok: true });
});

app.post('/api/attendance/qr', async (c) => {
  const user = c.get('user');
  if (!['admin', 'teacher', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  if (!user.clientId) return c.json({ error: 'Institution required' }, 400);

  const body = await c.req.json<{ courseId: string }>();
  if (!body.courseId) return c.json({ error: 'courseId required' }, 400);

  const code = `EDAI-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  await c.env.DB.prepare(
    'INSERT INTO attendance_sessions (id, client_id, course_id, teacher_id, code, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(crypto.randomUUID(), user.clientId, body.courseId, user.id, code, expiresAt)
    .run();

  return c.json({ code, expiresAt }, 201);
});

app.post('/api/attendance/check-in', async (c) => {
  const user = c.get('user');
  const body = await c.req.json<{ code: string }>();
  if (!body.code?.trim()) return c.json({ error: 'Check-in code required' }, 400);

  const session = await c.env.DB.prepare(
    'SELECT id, client_id, course_id, expires_at FROM attendance_sessions WHERE code = ?',
  )
    .bind(body.code.trim().toUpperCase())
    .first<{ id: string; client_id: string; course_id: string; expires_at: string }>();

  if (!session || new Date(session.expires_at).getTime() < Date.now()) {
    return c.json({ error: 'Invalid or expired check-in code' }, 400);
  }
  if (session.client_id !== user.clientId) return c.json({ error: 'Session belongs to another institution' }, 403);

  const today = new Date().toISOString().slice(0, 10);
  await c.env.DB.prepare(
    `INSERT INTO attendance_records (id, client_id, course_id, student_id, attendance_date, status, marked_by)
     VALUES (?, ?, ?, ?, ?, 'present', ?)
     ON CONFLICT(course_id, student_id, attendance_date) DO UPDATE SET status = 'present'`,
  )
    .bind(crypto.randomUUID(), session.client_id, session.course_id, user.id, today, user.id)
    .run();

  const { results: parents } = await c.env.DB.prepare(
    'SELECT parent_id FROM parent_student_links WHERE student_id = ?',
  )
    .bind(user.id)
    .all<{ parent_id: string }>();
  if (parents.length > 0) {
    c.executionCtx.waitUntil(
      sendExpoPush(
        c.env.DB,
        parents.map((p) => p.parent_id),
        {
          title: 'Attendance Check-In',
          body: `${user.firstName} checked in present today.`,
        },
      ),
    );
  }

  return c.json({ ok: true, date: today, courseId: session.course_id });
});

app.get('/api/courses/:id/offline-bundle', async (c) => {
  const user = c.get('user');
  const courseId = c.req.param('id');
  const course = await c.env.DB.prepare('SELECT id, title, description FROM courses WHERE id = ? AND client_id = ?')
    .bind(courseId, user.clientId)
    .first<{ id: string; title: string; description: string }>();
  if (!course) return c.json({ error: 'Course not found' }, 404);

  const { results: notes } = await c.env.DB.prepare(
    `SELECT d.name as doc_name, dc.page_label, dc.content
     FROM document_chunks dc
     JOIN documents d ON d.id = dc.document_id
     WHERE dc.course_id = ? AND dc.client_id = ?
     ORDER BY d.created_at DESC, dc.chunk_index ASC
     LIMIT 60`,
  )
    .bind(courseId, user.clientId)
    .all<{ doc_name: string; page_label: string | null; content: string }>();

  const { results: quizzes } = await c.env.DB.prepare(
    'SELECT title, questions_json FROM quizzes WHERE course_id = ? AND client_id = ? ORDER BY created_at DESC LIMIT 5',
  )
    .bind(courseId, user.clientId)
    .all<{ title: string; questions_json: string }>();

  return c.json({ course, notes, quizzes });
});

app.get('/api/courses/:id/quizzes', async (c) => {
  const user = c.get('user');
  const courseId = c.req.param('id');
  const { results } = await c.env.DB.prepare(
    'SELECT * FROM quizzes WHERE course_id = ? AND client_id = ? ORDER BY created_at DESC',
  )
    .bind(courseId, user.clientId)
    .all();
  return c.json({ quizzes: results });
});

app.post('/api/courses/:id/quizzes/generate', async (c) => {
  const user = c.get('user');
  if (!['admin', 'teacher', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const courseId = c.req.param('id');
  const body = await c.req.json<{ title: string; count?: number }>();

  const { results: chunks } = await c.env.DB.prepare(
    'SELECT content FROM document_chunks WHERE course_id = ? AND client_id = ? LIMIT 8',
  )
    .bind(courseId, user.clientId)
    .all<{ content: string }>();

  const settings = await c.env.DB.prepare('SELECT groq_api_key, groq_model_name FROM client_settings WHERE client_id = ?')
    .bind(user.clientId)
    .first<{ groq_api_key: string | null; groq_model_name: string }>();

  const count = Math.min(10, Math.max(3, body.count ?? 5));
  const contextText = chunks.map((ch) => ch.content).join('\n\n') || body.title;
  const rawJson = await callServerLlm(c.env, settings?.groq_api_key, settings?.groq_model_name || c.env.DEFAULT_LLM_MODEL, [
    {
      role: 'system',
      content: `Generate exactly ${count} multiple-choice questions strictly from the syllabus context. Return ONLY valid JSON array: [{"question":"...","options":["A","B","C","D"],"correctIndex":0,"explanation":"..."}]`,
    },
    { role: 'user', content: contextText },
  ]);

  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    'INSERT INTO quizzes (id, client_id, course_id, created_by, title, questions_json, is_ai_generated) VALUES (?, ?, ?, ?, ?, ?, 1)',
  )
    .bind(id, user.clientId, courseId, user.id, body.title.trim(), rawJson)
    .run();

  const { results: students } = await c.env.DB.prepare(
    "SELECT id FROM users WHERE client_id = ? AND role = 'student' AND is_active = 1",
  )
    .bind(user.clientId)
    .all<{ id: string }>();
  if (students.length > 0) {
    c.executionCtx.waitUntil(
      sendExpoPush(
        c.env.DB,
        students.map((s) => s.id),
        {
          title: 'New Practice Quiz Posted',
          body: body.title.trim(),
          data: { courseId, quizId: id },
        },
      ),
    );
  }

  return c.json({ id, title: body.title.trim(), questionsJson: rawJson }, 201);
});

app.post('/api/quizzes/:id/attempt', async (c) => {
  const user = c.get('user');
  const quizId = c.req.param('id');
  const body = await c.req.json<{ answers: number[]; score: number; total: number }>();
  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    'INSERT INTO quiz_attempts (id, quiz_id, student_id, answers_json, score, total) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(id, quizId, user.id, JSON.stringify(body.answers), body.score, body.total)
    .run();
  return c.json({ id, score: body.score, total: body.total }, 201);
});

app.get('/api/reports/overview', async (c) => {
  const user = c.get('user');
  const clientId = user.clientId;
  if (!clientId) return c.json({ overview: {} });

  const [courses, docs, openIssues, pendingLeaves, attendanceStats, quizStats] = await Promise.all([
    c.env.DB.prepare('SELECT COUNT(*) as total FROM courses WHERE client_id = ?').bind(clientId).first<{ total: number }>(),
    c.env.DB.prepare('SELECT COUNT(*) as total FROM documents WHERE client_id = ?').bind(clientId).first<{ total: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) as total FROM issues WHERE client_id = ? AND status = 'open'").bind(clientId).first<{ total: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) as total FROM leave_requests WHERE client_id = ? AND status = 'pending'").bind(clientId).first<{ total: number }>(),
    c.env.DB.prepare(
      `SELECT
        COUNT(*) as total_marks,
        SUM(CASE WHEN status IN ('present', 'late', 'excused') THEN 1 ELSE 0 END) as attended
       FROM attendance_records WHERE client_id = ? ${user.role === 'student' ? 'AND student_id = ?' : ''}`,
    )
      .bind(...(user.role === 'student' ? [clientId, user.id] : [clientId]))
      .first<{ total_marks: number; attended: number }>(),
    c.env.DB.prepare(
      `SELECT COUNT(*) as attempts, AVG(CAST(score AS REAL) / NULLIF(total, 0) * 100) as avg_pct
       FROM quiz_attempts qa JOIN quizzes q ON q.id = qa.quiz_id
       WHERE q.client_id = ? ${user.role === 'student' ? 'AND qa.student_id = ?' : ''}`,
    )
      .bind(...(user.role === 'student' ? [clientId, user.id] : [clientId]))
      .first<{ attempts: number; avg_pct: number | null }>(),
  ]);

  const attendancePct =
    attendanceStats && attendanceStats.total_marks > 0
      ? Math.round((attendanceStats.attended / attendanceStats.total_marks) * 100)
      : 100;

  return c.json({
    overview: {
      totalCourses: courses?.total ?? 0,
      totalDocuments: docs?.total ?? 0,
      openIssues: openIssues?.total ?? 0,
      pendingLeaves: pendingLeaves?.total ?? 0,
      attendancePercentage: attendancePct,
      quizAttempts: quizStats?.attempts ?? 0,
      quizAveragePercentage: Math.round(quizStats?.avg_pct ?? 0),
    },
  });
});

app.get('/api/notifications', async (c) => {
  const user = c.get('user');
  const { results } = await c.env.DB.prepare(
    'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30',
  )
    .bind(user.id)
    .all();
  return c.json({ notifications: results });
});

export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runSubscriptionLifecycleCron(env));
  },
};
