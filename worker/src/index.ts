import { and, asc, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import {
  attendanceRecords,
  attendanceSessions,
  auditLogs,
  chatMessages,
  chatSessions,
  clients,
  clientSettings,
  courseAssignments,
  courses,
  documentChunks,
  documents,
  expoPushTokens,
  getDb,
  groupMembers,
  issueComments,
  issues,
  leaveRequests,
  notifications,
  parentStudentLinks,
  passwordResetCodes,
  quizAttempts,
  quizzes,
  userGroups,
  users,
} from './db';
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
  d1: D1Database,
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
  const db = getDb(d1);
  const actorName = `${params.actor.firstName} ${params.actor.lastName}`.trim() || params.actor.email;
  await db.insert(auditLogs).values({
    id: crypto.randomUUID(),
    clientId: params.clientId,
    actorId: params.actor.id,
    actorName,
    actorRole: params.actor.role,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId ?? null,
    targetLabel: params.targetLabel ?? null,
    detailsJson: params.details ? JSON.stringify(params.details) : null,
  });
}

async function getUserDelegatedPermissions(
  d1: D1Database,
  userId: string,
  clientId: string | null,
): Promise<string[]> {
  if (!clientId) return [];
  const db = getDb(d1);
  const results = await db
    .select({ headPermissionsJson: userGroups.headPermissionsJson })
    .from(userGroups)
    .where(and(eq(userGroups.clientId, clientId), eq(userGroups.headUserId, userId)))
    .all();
  const perms = new Set<string>();
  for (const row of results) {
    try {
      const parsed = JSON.parse(row.headPermissionsJson || '[]') as string[];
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

  const db = getDb(c.env.DB);
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, body.email.toLowerCase().trim()))
    .get();
  if (existing) return c.json({ error: 'Account already exists' }, 409);

  let clientId: string | null = null;
  if (body.institutionCode) {
    const client = await db
      .select({ id: clients.id, isActive: clients.isActive })
      .from(clients)
      .where(eq(clients.code, body.institutionCode.trim().toUpperCase()))
      .get();
    if (!client || !client.isActive) {
      return c.json({ error: 'Invalid or inactive institution code' }, 400);
    }
    clientId = client.id;
  }

  // First user ever created without institutionCode becomes super_admin.
  // Students and institutions are onboarded by admins/teachers, not self-registered.
  const userCount = await db.select({ cnt: sql<number>`COUNT(*)` }).from(users).get();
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

  await db.insert(users).values({
    id,
    clientId,
    email: body.email.toLowerCase().trim(),
    passwordHash,
    firstName: body.firstName.trim(),
    lastName: (body.lastName || '').trim(),
    role,
  });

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

  const db = getDb(c.env.DB);
  const row = await db
    .select({
      id: users.id,
      clientId: users.clientId,
      email: users.email,
      passwordHash: users.passwordHash,
      firstName: users.firstName,
      lastName: users.lastName,
      role: users.role,
      isActive: users.isActive,
      mustResetPassword: users.mustResetPassword,
    })
    .from(users)
    .where(eq(users.email, body.email.toLowerCase().trim()))
    .get();

  if (!row || !row.isActive) return c.json({ error: 'Invalid credentials' }, 401);
  const valid = await verifyPassword(body.password, row.passwordHash);
  if (!valid) return c.json({ error: 'Invalid credentials' }, 401);

  const authUser: AuthUser = {
    id: row.id,
    email: row.email,
    role: row.role as UserRole,
    clientId: row.clientId,
    firstName: row.firstName,
    lastName: row.lastName,
    mustResetPassword: Boolean(row.mustResetPassword),
  };
  const token = await signJwt(authUser, c.env.JWT_SECRET);
  const institutionSubscription = await syncAndGetInstitutionSubscription(c.env.DB, row.clientId);
  return c.json({ token, user: authUser, institutionSubscription });
});

app.post('/api/auth/forgot-password', async (c) => {
  const body = await c.req.json<{ email: string }>();
  if (!body.email?.trim()) return c.json({ error: 'Email is required' }, 400);

  const db = getDb(c.env.DB);
  const userRow = await db
    .select({
      id: users.id,
      email: users.email,
      firstName: users.firstName,
      isActive: users.isActive,
    })
    .from(users)
    .where(eq(users.email, body.email.toLowerCase().trim()))
    .get();

  if (userRow && userRow.isActive) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const codeHash = await hashPassword(code);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    await db.insert(passwordResetCodes).values({
      id: crypto.randomUUID(),
      userId: userRow.id,
      codeHash,
      expiresAt,
    });

    c.executionCtx.waitUntil(
      sendEdaiEmail(c.env, {
        to: userRow.email,
        subject: 'EdAI Password Reset Code',
        text: `Hello ${userRow.firstName},\n\nYour password reset verification code is: ${code}\n\nThis code expires in 15 minutes.`,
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

  const db = getDb(c.env.DB);
  const userRow = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, body.email.toLowerCase().trim()))
    .get();
  if (!userRow) return c.json({ error: 'Invalid reset code' }, 400);

  const resetRow = await db
    .select({
      id: passwordResetCodes.id,
      codeHash: passwordResetCodes.codeHash,
      expiresAt: passwordResetCodes.expiresAt,
    })
    .from(passwordResetCodes)
    .where(and(eq(passwordResetCodes.userId, userRow.id), eq(passwordResetCodes.used, 0)))
    .orderBy(desc(passwordResetCodes.createdAt))
    .limit(1)
    .get();
  if (!resetRow || new Date(resetRow.expiresAt).getTime() < Date.now()) {
    return c.json({ error: 'Reset code expired or invalid' }, 400);
  }

  const valid = await verifyPassword(body.code.trim(), resetRow.codeHash);
  if (!valid) return c.json({ error: 'Invalid reset code' }, 400);

  const nextHash = await hashPassword(body.newPassword);
  await db
    .update(users)
    .set({ passwordHash: nextHash, mustResetPassword: 0 })
    .where(eq(users.id, userRow.id));
  await db.update(passwordResetCodes).set({ used: 1 }).where(eq(passwordResetCodes.id, resetRow.id));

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

  const db = getDb(c.env.DB);
  if (
    payload.event === 'payment.completed' ||
    payload.event === 'subscription.renewed' ||
    payload.event === 'subscription.updated'
  ) {
    const nextStatus = payload.status === 'suspended' ? 'disabled' : 'active';
    const isActive = nextStatus === 'active' ? 1 : 0;
    await db
      .update(clients)
      .set({
        isActive,
        subscriptionStatus: nextStatus,
        ...(payload.planCode ? { subscriptionPlan: payload.planCode } : {}),
        ...(payload.endsAt ? { subscriptionEndsAt: payload.endsAt } : {}),
        disabledAt: isActive === 1 ? null : sql`COALESCE(${clients.disabledAt}, datetime('now'))`,
        ...(isActive === 1 ? { deletionScheduledAt: null } : {}),
        updatedAt: sql`datetime('now')`,
      })
      .where(eq(clients.id, payload.tenantId));
  } else if (payload.event === 'subscription.expired') {
    await db
      .update(clients)
      .set({
        isActive: 0,
        subscriptionStatus: 'expired',
        disabledAt: sql`COALESCE(${clients.disabledAt}, datetime('now'))`,
        deletionScheduledAt: sql`COALESCE(${clients.deletionScheduledAt}, datetime('now', '+60 days'))`,
        updatedAt: sql`datetime('now')`,
      })
      .where(eq(clients.id, payload.tenantId));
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
  const db = getDb(c.env.DB);
  const jwtUser = c.get('user');
  const row = await db
    .select({
      id: users.id,
      clientId: users.clientId,
      email: users.email,
      firstName: users.firstName,
      lastName: users.lastName,
      role: users.role,
      phone: users.phone,
      avatarKey: users.avatarKey,
      dateOfBirth: users.dateOfBirth,
      address: users.address,
      bio: users.bio,
      mustResetPassword: users.mustResetPassword,
    })
    .from(users)
    .where(eq(users.id, jwtUser.id))
    .get();
  if (!row) return c.json({ error: 'User not found' }, 404);
  const delegatedPermissions = await getUserDelegatedPermissions(c.env.DB, row.id, row.clientId);
  const institutionSubscription = await syncAndGetInstitutionSubscription(c.env.DB, row.clientId);
  return c.json({
    user: {
      id: row.id,
      email: row.email,
      role: row.role as UserRole,
      clientId: row.clientId,
      firstName: row.firstName,
      lastName: row.lastName,
      phone: row.phone,
      avatarUrl: row.avatarKey ? `/api/avatars/${row.id}?v=${encodeURIComponent(row.avatarKey)}` : null,
      dateOfBirth: row.dateOfBirth,
      address: row.address,
      bio: row.bio,
      delegatedPermissions,
      mustResetPassword: Boolean(row.mustResetPassword),
    },
    institutionSubscription,
  });
});

app.get('/api/profile', async (c) => {
  const db = getDb(c.env.DB);
  const user = c.get('user');
  const row = await db
    .select({
      id: users.id,
      email: users.email,
      firstName: users.firstName,
      lastName: users.lastName,
      role: users.role,
      phone: users.phone,
      avatarKey: users.avatarKey,
      dateOfBirth: users.dateOfBirth,
      address: users.address,
      bio: users.bio,
    })
    .from(users)
    .where(eq(users.id, user.id))
    .get();
  if (!row) return c.json({ error: 'User not found' }, 404);
  return c.json({
    profile: {
      id: row.id,
      email: row.email,
      role: row.role as UserRole,
      firstName: row.firstName,
      lastName: row.lastName,
      phone: row.phone ?? '',
      dateOfBirth: row.dateOfBirth ?? '',
      address: row.address ?? '',
      bio: row.bio ?? '',
      avatarUrl: row.avatarKey ? `/api/avatars/${row.id}?v=${encodeURIComponent(row.avatarKey)}` : null,
    },
  });
});

app.patch('/api/profile', async (c) => {
  const db = getDb(c.env.DB);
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

  await db
    .update(users)
    .set({
      firstName: body.firstName.trim(),
      lastName: (body.lastName ?? '').trim(),
      phone: body.phone?.trim() || null,
      dateOfBirth: body.dateOfBirth?.trim() || null,
      address: body.address?.trim() || null,
      bio: body.bio?.trim() || null,
    })
    .where(eq(users.id, user.id));

  return c.json({ ok: true });
});

app.post('/api/profile/avatar', async (c) => {
  const db = getDb(c.env.DB);
  const user = c.get('user');
  const form = await c.req.formData();
  const file = form.get('file');
  if (!file || typeof file === 'string') return c.json({ error: 'Image file required' }, 400);

  const f = file as unknown as File;
  const buf = await f.arrayBuffer();
  const key = `avatars/${user.clientId || 'global'}/${user.id}-${Date.now()}.jpg`;
  await putStorageObject(c.env, key, buf, f.type || 'image/jpeg');
  await db.update(users).set({ avatarKey: key }).where(eq(users.id, user.id));

  return c.json({ avatarUrl: `/api/avatars/${user.id}?v=${encodeURIComponent(key)}` });
});

app.get('/api/avatars/:userId', async (c) => {
  const db = getDb(c.env.DB);
  const userId = c.req.param('userId');
  const row = await db
    .select({ avatarKey: users.avatarKey })
    .from(users)
    .where(eq(users.id, userId))
    .get();
  if (!row?.avatarKey) return c.json({ error: 'Avatar not found' }, 404);

  const obj = await getStorageObject(c.env, c.env.STORAGE_PROVIDER, row.avatarKey);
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

  const db = getDb(c.env.DB);
  const row = await db
    .select({
      id: users.id,
      clientId: users.clientId,
      email: users.email,
      passwordHash: users.passwordHash,
      firstName: users.firstName,
      lastName: users.lastName,
      role: users.role,
      mustResetPassword: users.mustResetPassword,
    })
    .from(users)
    .where(eq(users.id, jwtUser.id))
    .get();
  if (!row) return c.json({ error: 'User not found' }, 404);

  if (!row.mustResetPassword) {
    if (!body.currentPassword) return c.json({ error: 'Current password is required' }, 400);
    const valid = await verifyPassword(body.currentPassword, row.passwordHash);
    if (!valid) return c.json({ error: 'Current password is incorrect' }, 401);
  }

  const nextHash = await hashPassword(body.newPassword);
  await db
    .update(users)
    .set({ passwordHash: nextHash, mustResetPassword: 0 })
    .where(eq(users.id, row.id));

  const updatedUser: AuthUser = {
    id: row.id,
    email: row.email,
    role: row.role as UserRole,
    clientId: row.clientId,
    firstName: row.firstName,
    lastName: row.lastName,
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
  const db = getDb(c.env.DB);
  const results = await db
    .select({
      id: clients.id,
      name: clients.name,
      code: clients.code,
      is_active: clients.isActive,
      subscription_status: clients.subscriptionStatus,
      subscription_plan: clients.subscriptionPlan,
      trial_ends_at: clients.trialEndsAt,
      subscription_ends_at: clients.subscriptionEndsAt,
      disabled_at: clients.disabledAt,
      deletion_scheduled_at: clients.deletionScheduledAt,
      final_export_emailed_at: clients.finalExportEmailedAt,
      created_at: clients.createdAt,
      updated_at: clients.updatedAt,
      user_count: sql<number>`(SELECT COUNT(*) FROM ${users} WHERE ${users.clientId} = ${clients.id})`,
      course_count: sql<number>`(SELECT COUNT(*) FROM ${courses} WHERE ${courses.clientId} = ${clients.id})`,
    })
    .from(clients)
    .orderBy(desc(clients.createdAt))
    .all();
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

  const db = getDb(c.env.DB);
  const id = crypto.randomUUID();
  const code = body.code.trim().toUpperCase();
  await db.insert(clients).values({
    id,
    name: body.name.trim(),
    code,
    subscriptionStatus: 'trial',
    subscriptionPlan: 'trial',
    trialEndsAt: sql`datetime('now', '+14 days')`,
  });
  await db.insert(clientSettings).values({ id: crypto.randomUUID(), clientId: id });

  let adminTempPassword: string | undefined;
  if (body.adminEmail?.trim()) {
    adminTempPassword = body.adminPassword?.trim() || generateTempPassword();
    const pwHash = await hashPassword(adminTempPassword);
    await db.insert(users).values({
      id: crypto.randomUUID(),
      clientId: id,
      email: body.adminEmail.toLowerCase().trim(),
      passwordHash: pwHash,
      firstName: (body.adminFirstName || 'Institution').trim(),
      lastName: (body.adminLastName || 'Admin').trim(),
      role: 'admin',
      mustResetPassword: 1,
    });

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

  const db = getDb(c.env.DB);
  const existing = await db
    .select({ id: clients.id, name: clients.name })
    .from(clients)
    .where(eq(clients.id, clientId))
    .get();
  if (!existing) return c.json({ error: 'Institution not found' }, 404);

  if (body.action === 'activate_yearly') {
    const plan = body.plan || 'campus_yearly';
    await db
      .update(clients)
      .set({
        isActive: 1,
        subscriptionStatus: 'active',
        subscriptionPlan: plan,
        subscriptionEndsAt: sql`datetime('now', '+365 days')`,
        disabledAt: null,
        deletionScheduledAt: null,
        finalExportEmailedAt: null,
        updatedAt: sql`datetime('now')`,
      })
      .where(eq(clients.id, clientId));
  } else if (body.action === 'extend_trial') {
    const days = Math.max(1, Math.min(90, body.days || 14));
    const trialMod = `+${days} days`;
    await db
      .update(clients)
      .set({
        isActive: 1,
        subscriptionStatus: 'trial',
        subscriptionPlan: 'trial',
        trialEndsAt: sql`datetime('now', ${trialMod})`,
        disabledAt: null,
        deletionScheduledAt: null,
        finalExportEmailedAt: null,
        updatedAt: sql`datetime('now')`,
      })
      .where(eq(clients.id, clientId));
  } else if (body.action === 'disable') {
    await db
      .update(clients)
      .set({
        isActive: 0,
        subscriptionStatus: 'expired',
        disabledAt: sql`COALESCE(${clients.disabledAt}, datetime('now'))`,
        deletionScheduledAt: sql`COALESCE(${clients.deletionScheduledAt}, datetime('now', '+60 days'))`,
        updatedAt: sql`datetime('now')`,
      })
      .where(eq(clients.id, clientId));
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

  const db = getDb(c.env.DB);
  const superAdmins = await db
    .select({ email: users.email })
    .from(users)
    .where(and(eq(users.role, 'super_admin'), eq(users.isActive, 1)))
    .all();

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
  const db = getDb(c.env.DB);
  const row = await db
    .select({ id: clients.id, name: clients.name, code: clients.code, is_active: clients.isActive })
    .from(clients)
    .where(eq(clients.id, targetClientId))
    .get();
  if (!row) return c.json({ error: 'Institution not found' }, 404);
  return c.json({ institution: row });
});

app.patch('/api/institution', async (c) => {
  const user = c.get('user');
  if (!['admin', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const body = await c.req.json<{ clientId?: string; name: string }>();
  const targetClientId = user.role === 'super_admin' ? body.clientId || user.clientId : user.clientId;
  if (!targetClientId || !body.name?.trim()) return c.json({ error: 'name is required' }, 400);
  const db = getDb(c.env.DB);
  await db.update(clients).set({ name: body.name.trim() }).where(eq(clients.id, targetClientId));
  return c.json({ ok: true, name: body.name.trim() });
});

app.get('/api/settings', async (c) => {
  const user = c.get('user');
  if (!['admin', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const targetClientId = c.req.query('clientId') || user.clientId;
  if (!targetClientId) return c.json({ error: 'clientId required' }, 400);
  if (user.role !== 'super_admin' && targetClientId !== user.clientId) return c.json({ error: 'Forbidden' }, 403);

  const db = getDb(c.env.DB);
  const row = await db
    .select({
      clientId: clientSettings.clientId,
      groqApiKey: clientSettings.groqApiKey,
      groqModelName: clientSettings.groqModelName,
      socraticDefault: clientSettings.socraticDefault,
    })
    .from(clientSettings)
    .where(eq(clientSettings.clientId, targetClientId))
    .get();

  return c.json({
    clientId: targetClientId,
    hasGroqKey: Boolean(row?.groqApiKey),
    groqKeyMasked: row?.groqApiKey ? `••••${row.groqApiKey.slice(-4)}` : null,
    groqModelName: row?.groqModelName ?? c.env.DEFAULT_LLM_MODEL,
    socraticDefault: Boolean(row?.socraticDefault),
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

  const db = getDb(c.env.DB);
  await db
    .insert(clientSettings)
    .values({
      id: crypto.randomUUID(),
      clientId: targetClientId,
      groqApiKey: body.groqApiKey ?? null,
      groqModelName: body.groqModelName ?? c.env.DEFAULT_LLM_MODEL,
      socraticDefault: body.socraticDefault ? 1 : 0,
    })
    .onConflictDoUpdate({
      target: clientSettings.clientId,
      set: {
        ...(body.groqApiKey !== undefined ? { groqApiKey: body.groqApiKey } : {}),
        ...(body.groqModelName !== undefined ? { groqModelName: body.groqModelName } : {}),
        ...(body.socraticDefault !== undefined
          ? { socraticDefault: body.socraticDefault ? 1 : 0 }
          : {}),
        updatedAt: sql`datetime('now')`,
      },
    });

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

  const db = getDb(c.env.DB);
  const results = await db
    .select({
      id: users.id,
      client_id: users.clientId,
      email: users.email,
      first_name: users.firstName,
      last_name: users.lastName,
      role: users.role,
      phone: users.phone,
      is_active: users.isActive,
      created_at: users.createdAt,
    })
    .from(users)
    .where(eq(users.clientId, clientId))
    .orderBy(desc(users.createdAt))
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
        const db = getDb(c.env.DB);
        const countRow = await db
          .select({ total: sql<number>`COUNT(*)` })
          .from(users)
          .where(and(eq(users.clientId, targetClientId), eq(users.role, body.role)))
          .get();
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

  const db = getDb(c.env.DB);
  const id = crypto.randomUUID();
  const temporaryPassword = body.password?.trim() || generateTempPassword();
  const pwHash = await hashPassword(temporaryPassword);
  await db.insert(users).values({
    id,
    clientId: targetClientId,
    email: body.email.toLowerCase().trim(),
    passwordHash: pwHash,
    firstName: body.firstName.trim(),
    lastName: body.lastName.trim(),
    role: body.role,
    phone: body.phone ?? null,
    mustResetPassword: 1,
  });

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

  const db = getDb(c.env.DB);
  await db
    .insert(expoPushTokens)
    .values({
      id: crypto.randomUUID(),
      userId: user.id,
      token: body.token.trim(),
      platform: body.platform || 'ios',
    })
    .onConflictDoUpdate({
      target: expoPushTokens.token,
      set: {
        userId: user.id,
        platform: body.platform || 'ios',
        updatedAt: sql`datetime('now')`,
      },
    });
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
      const db = getDb(c.env.DB);
      const countRow = await db
        .select({ total: sql<number>`COUNT(*)` })
        .from(users)
        .where(and(eq(users.clientId, user.clientId), eq(users.role, 'student')))
        .get();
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

  const db = getDb(c.env.DB);
  for (const r of rows) {
    const email = (r.email || '').toLowerCase().trim();
    const firstName = (r.firstName || '').trim();
    const lastName = (r.lastName || '').trim();
    if (!email || !firstName) {
      skipped.push({ email: email || '(missing)', reason: 'Missing email or firstName' });
      continue;
    }
    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).get();
    if (existing) {
      skipped.push({ email, reason: 'Already exists' });
      continue;
    }
    const temporaryPassword = generateTempPassword();
    const pwHash = await hashPassword(temporaryPassword);
    await db.insert(users).values({
      id: crypto.randomUUID(),
      clientId: user.clientId,
      email,
      passwordHash: pwHash,
      firstName,
      lastName,
      role: 'student',
      phone: r.phone?.trim() || null,
      mustResetPassword: 1,
    });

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

  const db = getDb(c.env.DB);
  await db
    .insert(parentStudentLinks)
    .values({
      id: crypto.randomUUID(),
      clientId: user.clientId,
      parentId: body.parentId,
      studentId: body.studentId,
    })
    .onConflictDoNothing();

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
  const db = getDb(c.env.DB);
  const results = await db
    .select({
      id: users.id,
      first_name: users.firstName,
      last_name: users.lastName,
      email: users.email,
      total_att: sql<number>`(SELECT COUNT(*) FROM ${attendanceRecords} WHERE ${attendanceRecords.studentId} = ${users.id})`,
      present_att: sql<number>`(SELECT COUNT(*) FROM ${attendanceRecords} WHERE ${attendanceRecords.studentId} = ${users.id} AND ${attendanceRecords.status} IN ('present', 'late', 'excused'))`,
      quiz_avg: sql<number | null>`(SELECT AVG(CAST(${quizAttempts.score} AS REAL) / NULLIF(${quizAttempts.total}, 0) * 100) FROM ${quizAttempts} WHERE ${quizAttempts.studentId} = ${users.id})`,
    })
    .from(parentStudentLinks)
    .innerJoin(users, eq(users.id, parentStudentLinks.studentId))
    .where(eq(parentStudentLinks.parentId, user.id))
    .all();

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

  const db = getDb(c.env.DB);
  const target = await db
    .select({
      id: users.id,
      client_id: users.clientId,
      email: users.email,
      first_name: users.firstName,
      last_name: users.lastName,
      role: users.role,
    })
    .from(users)
    .where(eq(users.id, targetId))
    .get();
  if (!target) return c.json({ error: 'Member not found' }, 404);
  if (user.role !== 'super_admin' && target.client_id !== user.clientId) return c.json({ error: 'Forbidden' }, 403);
  if (user.role === 'teacher' && target.role !== 'student') return c.json({ error: 'Teachers can only edit student details' }, 403);

  const body = await c.req.json<{ firstName?: string; lastName?: string; phone?: string; dateOfBirth?: string; address?: string }>();
  await db
    .update(users)
    .set({
      ...(body.firstName?.trim() ? { firstName: body.firstName.trim() } : {}),
      ...(body.lastName?.trim() ? { lastName: body.lastName.trim() } : {}),
      ...(body.phone?.trim() ? { phone: body.phone.trim() } : {}),
      ...(body.dateOfBirth?.trim() ? { dateOfBirth: body.dateOfBirth.trim() } : {}),
      ...(body.address?.trim() ? { address: body.address.trim() } : {}),
    })
    .where(eq(users.id, targetId));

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

  const db = getDb(c.env.DB);
  const target = await db
    .select({
      id: users.id,
      client_id: users.clientId,
      email: users.email,
      first_name: users.firstName,
      last_name: users.lastName,
      role: users.role,
    })
    .from(users)
    .where(eq(users.id, targetId))
    .get();
  if (!target) return c.json({ error: 'Member not found' }, 404);
  if (target.id === user.id) return c.json({ error: 'Cannot disable your own account' }, 400);
  if (user.role !== 'super_admin' && target.client_id !== user.clientId) return c.json({ error: 'Forbidden' }, 403);
  if (user.role === 'teacher' && target.role !== 'student') return c.json({ error: 'Teachers can only manage student status' }, 403);

  const body = await c.req.json<{ isActive: boolean }>();
  await db.update(users).set({ isActive: body.isActive ? 1 : 0 }).where(eq(users.id, targetId));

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

  const db = getDb(c.env.DB);
  const target = await db
    .select({
      id: users.id,
      client_id: users.clientId,
      email: users.email,
      first_name: users.firstName,
      last_name: users.lastName,
      role: users.role,
    })
    .from(users)
    .where(eq(users.id, targetId))
    .get();
  if (!target) return c.json({ error: 'Member not found' }, 404);
  if (target.id === user.id) return c.json({ error: 'Cannot delete your own account' }, 400);
  if (user.role !== 'super_admin' && target.client_id !== user.clientId) return c.json({ error: 'Forbidden' }, 403);
  if (user.role === 'teacher' && target.role !== 'student') return c.json({ error: 'Teachers can only remove students' }, 403);

  await db.delete(groupMembers).where(eq(groupMembers.userId, targetId));
  await db.delete(users).where(eq(users.id, targetId));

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

  const db = getDb(c.env.DB);
  const results = await db
    .select({
      id: userGroups.id,
      client_id: userGroups.clientId,
      name: userGroups.name,
      description: userGroups.description,
      unit_type: userGroups.unitType,
      parent_group_id: userGroups.parentGroupId,
      head_user_id: userGroups.headUserId,
      head_permissions_json: userGroups.headPermissionsJson,
      created_at: userGroups.createdAt,
      head_name: sql<string | null>`(SELECT ${users.firstName} || ' ' || ${users.lastName} FROM ${users} WHERE ${users.id} = ${userGroups.headUserId})`,
      member_count: sql<number>`(SELECT COUNT(*) FROM ${groupMembers} WHERE ${groupMembers.groupId} = ${userGroups.id})`,
    })
    .from(userGroups)
    .where(eq(userGroups.clientId, clientId))
    .orderBy(desc(userGroups.createdAt))
    .all();

  const memberships = await db
    .select({
      group_id: groupMembers.groupId,
      user_id: groupMembers.userId,
    })
    .from(groupMembers)
    .innerJoin(userGroups, eq(userGroups.id, groupMembers.groupId))
    .where(eq(userGroups.clientId, clientId))
    .all();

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

  const db = getDb(c.env.DB);
  const id = crypto.randomUUID();
  const permsJson = JSON.stringify(body.permissions || []);
  await db.insert(userGroups).values({
    id,
    clientId: user.clientId,
    name: body.name.trim(),
    unitType: body.unitType || 'class',
    headUserId: body.headUserId ?? null,
    headPermissionsJson: permsJson,
  });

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

  const db = getDb(c.env.DB);
  const existing = await db
    .select({ id: userGroups.id, client_id: userGroups.clientId, name: userGroups.name })
    .from(userGroups)
    .where(eq(userGroups.id, id))
    .get();
  if (!existing) return c.json({ error: 'Unit not found' }, 404);
  if (user.role !== 'super_admin' && existing.client_id !== user.clientId) return c.json({ error: 'Forbidden' }, 403);

  const body = await c.req.json<{
    name?: string;
    unitType?: string;
    headUserId?: string | null;
    permissions?: string[];
    memberIds?: string[];
  }>();

  await db
    .update(userGroups)
    .set({
      ...(body.name?.trim() ? { name: body.name.trim() } : {}),
      ...(body.unitType ? { unitType: body.unitType } : {}),
      headUserId: body.headUserId === undefined ? null : body.headUserId,
      ...(body.permissions ? { headPermissionsJson: JSON.stringify(body.permissions) } : {}),
    })
    .where(eq(userGroups.id, id));

  if (Array.isArray(body.memberIds)) {
    await db.delete(groupMembers).where(eq(groupMembers.groupId, id));
    for (const uid of body.memberIds) {
      await db
        .insert(groupMembers)
        .values({ id: crypto.randomUUID(), groupId: id, userId: uid })
        .onConflictDoNothing();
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

  const db = getDb(c.env.DB);
  const groupId = c.req.query('groupId') || '';

  const userRows = groupId
    ? await db
        .select({ role: users.role, is_active: users.isActive })
        .from(users)
        .innerJoin(groupMembers, eq(groupMembers.userId, users.id))
        .where(and(eq(users.clientId, clientId), eq(groupMembers.groupId, groupId)))
        .all()
    : await db
        .select({ role: users.role, is_active: users.isActive })
        .from(users)
        .where(eq(users.clientId, clientId))
        .all();

  let activeStudents = 0;
  let disabledStudents = 0;
  let totalStaff = 0;
  for (const r of userRows) {
    if (r.role === 'student' || r.role === 'parent') {
      if (r.is_active) activeStudents++;
      else disabledStudents++;
    } else {
      totalStaff++;
    }
  }

  const attRows = groupId
    ? await db
        .select({ status: attendanceRecords.status, cnt: sql<number>`COUNT(*)` })
        .from(attendanceRecords)
        .innerJoin(groupMembers, eq(groupMembers.userId, attendanceRecords.studentId))
        .where(and(eq(attendanceRecords.clientId, clientId), eq(groupMembers.groupId, groupId)))
        .groupBy(attendanceRecords.status)
        .all()
    : await db
        .select({ status: attendanceRecords.status, cnt: sql<number>`COUNT(*)` })
        .from(attendanceRecords)
        .where(eq(attendanceRecords.clientId, clientId))
        .groupBy(attendanceRecords.status)
        .all();

  const attMap: Record<string, number> = { present: 0, absent: 0, late: 0 };
  for (const a of attRows) attMap[a.status] = a.cnt;

  const leaveRows = groupId
    ? await db
        .select({ status: leaveRequests.status, cnt: sql<number>`COUNT(*)` })
        .from(leaveRequests)
        .innerJoin(groupMembers, eq(groupMembers.userId, leaveRequests.studentId))
        .where(and(eq(leaveRequests.clientId, clientId), eq(groupMembers.groupId, groupId)))
        .groupBy(leaveRequests.status)
        .all()
    : await db
        .select({ status: leaveRequests.status, cnt: sql<number>`COUNT(*)` })
        .from(leaveRequests)
        .where(eq(leaveRequests.clientId, clientId))
        .groupBy(leaveRequests.status)
        .all();

  const leaveMap: Record<string, number> = { pending: 0, approved: 0, rejected: 0 };
  for (const l of leaveRows) leaveMap[l.status] = l.cnt;

  const unitRows = await db
    .select({
      id: userGroups.id,
      name: userGroups.name,
      unit_type: userGroups.unitType,
      member_count: sql<number>`(SELECT COUNT(*) FROM ${groupMembers} WHERE ${groupMembers.groupId} = ${userGroups.id})`,
      present_cnt: sql<number>`(SELECT COUNT(*) FROM ${attendanceRecords} ar INNER JOIN ${groupMembers} gm2 ON gm2.user_id = ar.student_id WHERE gm2.group_id = ${userGroups.id} AND ar.status = 'present')`,
      total_att: sql<number>`(SELECT COUNT(*) FROM ${attendanceRecords} ar2 INNER JOIN ${groupMembers} gm3 ON gm3.user_id = ar2.student_id WHERE gm3.group_id = ${userGroups.id})`,
    })
    .from(userGroups)
    .where(eq(userGroups.clientId, clientId))
    .orderBy(asc(userGroups.name))
    .all();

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
  if (!clientId) return c.json({ logs: [] });
  const db = getDb(c.env.DB);
  const results = await db
    .select({
      id: auditLogs.id,
      client_id: auditLogs.clientId,
      actor_id: auditLogs.actorId,
      actor_name: auditLogs.actorName,
      actor_role: auditLogs.actorRole,
      action: auditLogs.action,
      target_type: auditLogs.targetType,
      target_id: auditLogs.targetId,
      target_label: auditLogs.targetLabel,
      details_json: auditLogs.detailsJson,
      created_at: auditLogs.createdAt,
    })
    .from(auditLogs)
    .where(eq(auditLogs.clientId, clientId))
    .orderBy(desc(auditLogs.createdAt))
    .limit(60)
    .all();
  return c.json({ logs: results });
});

// ---------------------------------------------------------------------------
// Courses & Assignments
// ---------------------------------------------------------------------------
app.get('/api/courses', async (c) => {
  const user = c.get('user');
  if (!user.clientId && user.role !== 'super_admin') return c.json({ courses: [] });

  const db = getDb(c.env.DB);
  if (user.role === 'admin' || user.role === 'super_admin' || user.role === 'teacher') {
    const clientId = user.role === 'super_admin' ? c.req.query('clientId') || user.clientId : user.clientId;
    if (!clientId) return c.json({ courses: [] });
    const results = await db
      .select({
        id: courses.id,
        client_id: courses.clientId,
        teacher_id: courses.teacherId,
        title: courses.title,
        description: courses.description,
        socratic_mode: courses.socraticMode,
        is_published: courses.isPublished,
        created_at: courses.createdAt,
        updated_at: courses.updatedAt,
        document_count: sql<number>`(SELECT COUNT(*) FROM ${documents} WHERE ${documents.courseId} = ${courses.id})`,
        open_issues_count: sql<number>`(SELECT COUNT(*) FROM ${issues} WHERE ${issues.courseId} = ${courses.id} AND ${issues.status} = 'open')`,
      })
      .from(courses)
      .where(eq(courses.clientId, clientId))
      .orderBy(desc(courses.createdAt))
      .all();
    return c.json({ courses: results });
  }

  // Students see published courses assigned directly OR via group_members
  if (!user.clientId) return c.json({ courses: [] });
  const results = await db
    .selectDistinct({
      id: courses.id,
      client_id: courses.clientId,
      teacher_id: courses.teacherId,
      title: courses.title,
      description: courses.description,
      socratic_mode: courses.socraticMode,
      is_published: courses.isPublished,
      created_at: courses.createdAt,
      updated_at: courses.updatedAt,
      document_count: sql<number>`(SELECT COUNT(*) FROM ${documents} WHERE ${documents.courseId} = ${courses.id})`,
      open_issues_count: sql<number>`(SELECT COUNT(*) FROM ${issues} WHERE ${issues.courseId} = ${courses.id} AND ${issues.status} = 'open')`,
    })
    .from(courses)
    .leftJoin(courseAssignments, eq(courseAssignments.courseId, courses.id))
    .leftJoin(groupMembers, eq(groupMembers.groupId, courseAssignments.groupId))
    .where(
      and(
        eq(courses.clientId, user.clientId),
        eq(courses.isPublished, 1),
        or(
          eq(courseAssignments.userId, user.id),
          eq(groupMembers.userId, user.id),
          sql`NOT EXISTS (SELECT 1 FROM ${courseAssignments} ca2 WHERE ca2.course_id = ${courses.id})`,
        ),
      ),
    )
    .orderBy(desc(courses.createdAt))
    .all();
  return c.json({ courses: results });
});

app.post('/api/courses', async (c) => {
  const user = c.get('user');
  if (!['admin', 'teacher', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  if (!user.clientId) return c.json({ error: 'Institution required' }, 400);

  const body = await c.req.json<{ title: string; description?: string; socraticMode?: boolean; isPublished?: boolean }>();
  if (!body.title) return c.json({ error: 'title required' }, 400);

  const db = getDb(c.env.DB);
  if (user.role !== 'super_admin') {
    const sub = await syncAndGetInstitutionSubscription(c.env.DB, user.clientId);
    if (sub && sub.policy.maxCourses !== null) {
      const countRow = await db
        .select({ total: sql<number>`COUNT(*)` })
        .from(courses)
        .where(eq(courses.clientId, user.clientId))
        .get();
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
  await db.insert(courses).values({
    id,
    clientId: user.clientId,
    teacherId: user.id,
    title: body.title.trim(),
    description: body.description ?? '',
    socraticMode: body.socraticMode ? 1 : 0,
    isPublished: body.isPublished ? 1 : 0,
  });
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

  if (!user.clientId) return c.json({ error: 'Institution required' }, 400);
  const db = getDb(c.env.DB);
  await db
    .update(courses)
    .set({
      ...(body.title !== undefined ? { title: body.title } : {}),
      ...(body.description !== undefined ? { description: body.description } : {}),
      ...(body.socraticMode !== undefined ? { socraticMode: body.socraticMode ? 1 : 0 } : {}),
      ...(body.isPublished !== undefined ? { isPublished: body.isPublished ? 1 : 0 } : {}),
      updatedAt: sql`datetime('now')`,
    })
    .where(and(eq(courses.id, courseId), eq(courses.clientId, user.clientId)));

  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Documents (Tigris / R2) + Vectorize Chunk Ingestion
// ---------------------------------------------------------------------------
app.get('/api/courses/:id/documents', async (c) => {
  const user = c.get('user');
  const courseId = c.req.param('id');
  if (!user.clientId) return c.json({ documents: [] });
  const db = getDb(c.env.DB);
  const results = await db
    .select({
      id: documents.id,
      client_id: documents.clientId,
      course_id: documents.courseId,
      name: documents.name,
      storage_provider: documents.storageProvider,
      storage_key: documents.storageKey,
      mime_type: documents.mimeType,
      embedding_status: documents.embeddingStatus,
      chunk_count: documents.chunkCount,
      created_at: documents.createdAt,
      updated_at: documents.updatedAt,
    })
    .from(documents)
    .where(and(eq(documents.courseId, courseId), eq(documents.clientId, user.clientId)))
    .orderBy(desc(documents.createdAt))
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
  const db = getDb(c.env.DB);
  await db.insert(documents).values({
    id: docId,
    clientId: user.clientId,
    courseId,
    name: docName,
    storageProvider: uploaded.provider,
    storageKey: uploaded.key,
    mimeType,
    embeddingStatus: 'processing',
  });

  return c.json({ id: docId, storageProvider: uploaded.provider, storageKey: uploaded.key }, 201);
});

app.post('/api/documents/:id/ingest', async (c) => {
  const user = c.get('user');
  if (!['admin', 'teacher', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const docId = c.req.param('id');
  const body = await c.req.json<{ chunks: Array<{ content: string; pageLabel?: string }> }>();

  if (!user.clientId) return c.json({ error: 'Institution required' }, 400);
  const db = getDb(c.env.DB);
  const doc = await db
    .select({ id: documents.id, client_id: documents.clientId, course_id: documents.courseId })
    .from(documents)
    .where(and(eq(documents.id, docId), eq(documents.clientId, user.clientId)))
    .get();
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
    await db.insert(documentChunks).values({
      id: chunkId,
      clientId: doc.client_id,
      courseId: doc.course_id,
      documentId: doc.id,
      chunkIndex: i,
      pageLabel: chunks[i].pageLabel ?? null,
      content: chunks[i].content,
    });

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
  await db
    .update(documents)
    .set({ embeddingStatus: 'completed', chunkCount: chunks.length })
    .where(eq(documents.id, doc.id));

  return c.json({ ok: true, indexedChunks: chunks.length });
});

app.get('/api/files/:docId', async (c) => {
  const user = c.get('user');
  const docId = c.req.param('docId');
  if (!user.clientId) return c.json({ error: 'Not found' }, 404);
  const db = getDb(c.env.DB);
  const doc = await db
    .select({
      storage_provider: documents.storageProvider,
      storage_key: documents.storageKey,
      name: documents.name,
    })
    .from(documents)
    .where(and(eq(documents.id, docId), eq(documents.clientId, user.clientId)))
    .get();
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
  if (!user.clientId) return c.json({ error: 'Not found' }, 404);
  const db = getDb(c.env.DB);
  const doc = await db
    .select({ storage_provider: documents.storageProvider, storage_key: documents.storageKey })
    .from(documents)
    .where(and(eq(documents.id, docId), eq(documents.clientId, user.clientId)))
    .get();
  if (!doc) return c.json({ error: 'Not found' }, 404);

  const chunkRows = await db
    .select({ id: documentChunks.id })
    .from(documentChunks)
    .where(eq(documentChunks.documentId, docId))
    .all();
  if (chunkRows.length > 0) {
    await c.env.VECTORIZE.deleteByIds(chunkRows.map((r) => r.id));
  }
  await deleteStorageObject(c.env, doc.storage_provider, doc.storage_key);
  await db.delete(documents).where(eq(documents.id, docId));
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Course RAG Chat + Socratic Mode + Auto-Flagged Knowledge Gap Issues
// ---------------------------------------------------------------------------
app.get('/api/courses/:id/sessions', async (c) => {
  const user = c.get('user');
  const courseId = c.req.param('id');
  if (!user.clientId) return c.json({ sessions: [] });
  const db = getDb(c.env.DB);
  const results = await db
    .select({
      id: chatSessions.id,
      client_id: chatSessions.clientId,
      course_id: chatSessions.courseId,
      user_id: chatSessions.userId,
      title: chatSessions.title,
      created_at: chatSessions.createdAt,
      updated_at: chatSessions.updatedAt,
    })
    .from(chatSessions)
    .where(
      and(
        eq(chatSessions.courseId, courseId),
        eq(chatSessions.userId, user.id),
        eq(chatSessions.clientId, user.clientId),
      ),
    )
    .orderBy(desc(chatSessions.updatedAt))
    .limit(15)
    .all();
  return c.json({ sessions: results });
});

app.get('/api/sessions/:id/messages', async (c) => {
  const user = c.get('user');
  const sessionId = c.req.param('id');
  const db = getDb(c.env.DB);
  const session = await db
    .select({ id: chatSessions.id })
    .from(chatSessions)
    .where(and(eq(chatSessions.id, sessionId), eq(chatSessions.userId, user.id)))
    .get();
  if (!session) return c.json({ error: 'Not found' }, 404);

  const results = await db
    .select({
      id: chatMessages.id,
      session_id: chatMessages.sessionId,
      sender_type: chatMessages.senderType,
      content: chatMessages.content,
      citations_json: chatMessages.citationsJson,
      confidence_score: chatMessages.confidenceScore,
      created_at: chatMessages.createdAt,
    })
    .from(chatMessages)
    .where(eq(chatMessages.sessionId, sessionId))
    .orderBy(asc(chatMessages.createdAt))
    .all();
  return c.json({ messages: results });
});

app.post('/api/courses/:id/chat', async (c) => {
  const user = c.get('user');
  if (!user.clientId) return c.json({ error: 'Institution required' }, 400);
  const courseId = c.req.param('id');
  const body = await c.req.json<{ sessionId?: string; message: string; socraticOverride?: boolean }>();
  if (!body.message?.trim()) return c.json({ error: 'message required' }, 400);

  const db = getDb(c.env.DB);
  const course = await db
    .select({ id: courses.id, title: courses.title, socratic_mode: courses.socraticMode })
    .from(courses)
    .where(and(eq(courses.id, courseId), eq(courses.clientId, user.clientId)))
    .get();
  if (!course) return c.json({ error: 'Course not found' }, 404);

  const settings = await db
    .select({ groq_api_key: clientSettings.groqApiKey, groq_model_name: clientSettings.groqModelName })
    .from(clientSettings)
    .where(eq(clientSettings.clientId, user.clientId))
    .get();

  let sessionId = body.sessionId;
  if (!sessionId) {
    sessionId = crypto.randomUUID();
    await db
      .insert(chatSessions)
      .values({
        id: sessionId,
        clientId: user.clientId,
        courseId,
        userId: user.id,
        title: body.message.trim().slice(0, 60),
      })
      .run();
  }

  await db
    .insert(chatMessages)
    .values({
      id: crypto.randomUUID(),
      sessionId,
      senderType: 'user',
      content: body.message.trim(),
    })
    .run();

  // Vectorize retrieval
  const { matches } = await searchCourseVectors(c.env, body.message.trim(), user.clientId, courseId, 5);
  const threshold = parseFloat(c.env.RAG_CONFIDENCE_THRESHOLD || '0.62');
  const topScore = matches[0]?.score ?? 0;

  let citations: RagCitation[] = [];
  if (matches.length > 0) {
    const chunkRows = await db
      .select({
        id: documentChunks.id,
        document_id: documentChunks.documentId,
        page_label: documentChunks.pageLabel,
        content: documentChunks.content,
        document_name: documents.name,
      })
      .from(documentChunks)
      .innerJoin(documents, eq(documents.id, documentChunks.documentId))
      .where(inArray(documentChunks.id, matches.map((m) => m.id)))
      .all();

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
    await db
      .insert(issues)
      .values({
        id: issueId,
        code: autoIssueCode,
        clientId: user.clientId,
        courseId,
        createdBy: user.id,
        source: 'auto_rag_gap',
        status: 'open',
        title: `Missing syllabus coverage: ${body.message.trim().slice(0, 70)}`,
        contextBody: `Student question: "${body.message.trim()}"\nTop RAG similarity: ${(topScore * 100).toFixed(0)}% (below ${(threshold * 100).toFixed(0)}% threshold).`,
      })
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
  await db
    .insert(chatMessages)
    .values({
      id: msgId,
      sessionId,
      senderType: 'assistant',
      content: assistantReply,
      citationsJson: JSON.stringify(relevantCitations),
      confidenceScore: topScore,
    })
    .run();
  await db
    .update(chatSessions)
    .set({ updatedAt: sql`(datetime('now'))` })
    .where(eq(chatSessions.id, sessionId))
    .run();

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

  const db = getDb(c.env.DB);
  const conditions = [eq(issues.clientId, user.clientId ?? '')];
  if (courseId) conditions.push(eq(issues.courseId, courseId));
  if (status) conditions.push(eq(issues.status, status));

  const results = await db
    .select({
      id: issues.id,
      code: issues.code,
      client_id: issues.clientId,
      course_id: issues.courseId,
      created_by: issues.createdBy,
      source: issues.source,
      status: issues.status,
      title: issues.title,
      context_body: issues.contextBody,
      resolution_answer: issues.resolutionAnswer,
      resolved_by: issues.resolvedBy,
      is_indexed_to_rag: issues.isIndexedToRag,
      created_at: issues.createdAt,
      updated_at: issues.updatedAt,
      course_title: courses.title,
      creator_name: sql<string>`${users.firstName} || ' ' || ${users.lastName}`,
    })
    .from(issues)
    .innerJoin(courses, eq(courses.id, issues.courseId))
    .innerJoin(users, eq(users.id, issues.createdBy))
    .where(and(...conditions))
    .orderBy(desc(issues.createdAt))
    .all();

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

  await getDb(c.env.DB)
    .insert(issues)
    .values({
      id,
      code,
      clientId: user.clientId,
      courseId: body.courseId,
      createdBy: user.id,
      source,
      status: 'open',
      title: body.title.trim(),
      contextBody: body.contextBody.trim(),
    })
    .run();

  return c.json({ id, code, source }, 201);
});

app.post('/api/issues/:id/polish', async (c) => {
  const user = c.get('user');
  if (!['admin', 'teacher', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const issueId = c.req.param('id');
  const body = await c.req.json<{ draftAnswer: string; indexToRag?: boolean }>();

  const db = getDb(c.env.DB);
  const issue = await db
    .select({
      id: issues.id,
      code: issues.code,
      course_id: issues.courseId,
      client_id: issues.clientId,
      created_by: issues.createdBy,
      title: issues.title,
      context_body: issues.contextBody,
    })
    .from(issues)
    .where(and(eq(issues.id, issueId), eq(issues.clientId, user.clientId ?? '')))
    .get();
  if (!issue) return c.json({ error: 'Issue not found' }, 404);

  const settings = await db
    .select({ groq_api_key: clientSettings.groqApiKey, groq_model_name: clientSettings.groqModelName })
    .from(clientSettings)
    .where(eq(clientSettings.clientId, user.clientId ?? ''))
    .get();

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

    await db
      .insert(documents)
      .values({
        id: docId,
        clientId: issue.client_id,
        courseId: issue.course_id,
        name: docName,
        storageProvider: 'inline',
        storageKey: `inline/${docId}`,
        mimeType: 'text/markdown',
        embeddingStatus: 'completed',
        chunkCount: 1,
      })
      .run();

    await db
      .insert(documentChunks)
      .values({
        id: chunkId,
        clientId: issue.client_id,
        courseId: issue.course_id,
        documentId: docId,
        chunkIndex: 0,
        pageLabel: `Issue ${issue.code}`,
        content: fullDoc,
      })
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

  await db
    .update(issues)
    .set({
      resolutionAnswer: polished,
      resolvedBy: user.id,
      status: 'resolved',
      isIndexedToRag: indexed,
      updatedAt: sql`(datetime('now'))`,
    })
    .where(eq(issues.id, issue.id))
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
  const results = await getDb(c.env.DB)
    .select({
      id: issueComments.id,
      issue_id: issueComments.issueId,
      user_id: issueComments.userId,
      role: issueComments.role,
      content: issueComments.content,
      attachment_key: issueComments.attachmentKey,
      created_at: issueComments.createdAt,
      author_name: sql<string>`${users.firstName} || ' ' || ${users.lastName}`,
    })
    .from(issueComments)
    .innerJoin(users, eq(users.id, issueComments.userId))
    .where(eq(issueComments.issueId, issueId))
    .orderBy(asc(issueComments.createdAt))
    .all();
  return c.json({ comments: results });
});

app.post('/api/issues/:id/comments', async (c) => {
  const user = c.get('user');
  const issueId = c.req.param('id');
  const body = await c.req.json<{ content: string }>();
  const id = crypto.randomUUID();
  await getDb(c.env.DB)
    .insert(issueComments)
    .values({
      id,
      issueId,
      userId: user.id,
      role: user.role,
      content: body.content.trim(),
    })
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

  const db = getDb(c.env.DB);
  const conditions = [eq(attendanceRecords.clientId, user.clientId ?? '')];
  if (courseId) conditions.push(eq(attendanceRecords.courseId, courseId));
  if (studentId) conditions.push(eq(attendanceRecords.studentId, studentId));

  const results = await db
    .select({
      id: attendanceRecords.id,
      client_id: attendanceRecords.clientId,
      course_id: attendanceRecords.courseId,
      student_id: attendanceRecords.studentId,
      marked_by: attendanceRecords.markedBy,
      attendance_date: attendanceRecords.attendanceDate,
      session_id: attendanceRecords.sessionId,
      marked_at: attendanceRecords.markedAt,
      status: attendanceRecords.status,
      note: attendanceRecords.note,
      created_at: attendanceRecords.createdAt,
      course_title: courses.title,
      student_name: sql<string>`${users.firstName} || ' ' || ${users.lastName}`,
    })
    .from(attendanceRecords)
    .innerJoin(courses, eq(courses.id, attendanceRecords.courseId))
    .innerJoin(users, eq(users.id, attendanceRecords.studentId))
    .where(and(...conditions))
    .orderBy(desc(attendanceRecords.attendanceDate))
    .limit(100)
    .all();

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

  const db = getDb(c.env.DB);
  for (const entry of body.entries) {
    await db
      .insert(attendanceRecords)
      .values({
        id: crypto.randomUUID(),
        clientId: user.clientId!,
        courseId: body.courseId,
        studentId: entry.studentId,
        markedBy: user.id,
        attendanceDate: body.date,
        status: entry.status,
        note: entry.note ?? null,
      })
      .onConflictDoUpdate({
        target: [attendanceRecords.courseId, attendanceRecords.studentId, attendanceRecords.attendanceDate],
        set: {
          status: entry.status,
          note: entry.note ?? null,
          markedBy: user.id,
        },
      })
      .run();
  }

  return c.json({ ok: true, count: body.entries.length });
});

app.get('/api/leaves', async (c) => {
  const user = c.get('user');
  const db = getDb(c.env.DB);
  const conditions = [eq(leaveRequests.clientId, user.clientId ?? '')];
  if (user.role === 'student') conditions.push(eq(leaveRequests.studentId, user.id));

  const results = await db
    .select({
      id: leaveRequests.id,
      client_id: leaveRequests.clientId,
      student_id: leaveRequests.studentId,
      from_date: leaveRequests.fromDate,
      to_date: leaveRequests.toDate,
      start_date: leaveRequests.startDate,
      end_date: leaveRequests.endDate,
      leave_type: leaveRequests.leaveType,
      reason: leaveRequests.reason,
      status: leaveRequests.status,
      reviewed_by: leaveRequests.reviewedBy,
      review_note: leaveRequests.reviewNote,
      created_at: leaveRequests.createdAt,
      updated_at: leaveRequests.updatedAt,
      student_name: sql<string>`${users.firstName} || ' ' || ${users.lastName}`,
    })
    .from(leaveRequests)
    .innerJoin(users, eq(users.id, leaveRequests.studentId))
    .where(and(...conditions))
    .orderBy(desc(leaveRequests.createdAt))
    .all();

  return c.json({ leaves: results });
});

app.post('/api/leaves', async (c) => {
  const user = c.get('user');
  const body = await c.req.json<{ fromDate: string; toDate: string; leaveType: 'medical' | 'personal' | 'academic'; reason: string }>();
  const id = crypto.randomUUID();
  await getDb(c.env.DB)
    .insert(leaveRequests)
    .values({
      id,
      clientId: user.clientId!,
      studentId: user.id,
      fromDate: body.fromDate,
      toDate: body.toDate,
      leaveType: body.leaveType || 'medical',
      reason: body.reason.trim(),
    })
    .run();
  return c.json({ id, status: 'pending' }, 201);
});

app.patch('/api/leaves/:id', async (c) => {
  const user = c.get('user');
  if (!['admin', 'teacher', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const leaveId = c.req.param('id');
  const body = await c.req.json<{ status: 'approved' | 'rejected'; reviewNote?: string }>();
  const db = getDb(c.env.DB);
  await db
    .update(leaveRequests)
    .set({
      status: body.status,
      reviewedBy: user.id,
      reviewNote: body.reviewNote ?? null,
      updatedAt: sql`(datetime('now'))`,
    })
    .where(and(eq(leaveRequests.id, leaveId), eq(leaveRequests.clientId, user.clientId ?? '')))
    .run();

  const leaveRow = await db
    .select({
      student_id: leaveRequests.studentId,
      from_date: leaveRequests.fromDate,
      to_date: leaveRequests.toDate,
    })
    .from(leaveRequests)
    .where(eq(leaveRequests.id, leaveId))
    .get();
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
  await getDb(c.env.DB)
    .insert(attendanceSessions)
    .values({
      id: crypto.randomUUID(),
      clientId: user.clientId,
      courseId: body.courseId,
      teacherId: user.id,
      code,
      expiresAt,
    })
    .run();

  return c.json({ code, expiresAt }, 201);
});

app.post('/api/attendance/check-in', async (c) => {
  const user = c.get('user');
  const body = await c.req.json<{ code: string }>();
  if (!body.code?.trim()) return c.json({ error: 'Check-in code required' }, 400);

  const db = getDb(c.env.DB);
  const session = await db
    .select({
      id: attendanceSessions.id,
      client_id: attendanceSessions.clientId,
      course_id: attendanceSessions.courseId,
      expires_at: attendanceSessions.expiresAt,
    })
    .from(attendanceSessions)
    .where(eq(attendanceSessions.code, body.code.trim().toUpperCase()))
    .get();

  if (!session || new Date(session.expires_at).getTime() < Date.now()) {
    return c.json({ error: 'Invalid or expired check-in code' }, 400);
  }
  if (session.client_id !== user.clientId) return c.json({ error: 'Session belongs to another institution' }, 403);

  const today = new Date().toISOString().slice(0, 10);
  await db
    .insert(attendanceRecords)
    .values({
      id: crypto.randomUUID(),
      clientId: session.client_id,
      courseId: session.course_id,
      studentId: user.id,
      attendanceDate: today,
      status: 'present',
      markedBy: user.id,
    })
    .onConflictDoUpdate({
      target: [attendanceRecords.courseId, attendanceRecords.studentId, attendanceRecords.attendanceDate],
      set: { status: 'present' },
    })
    .run();

  const parents = await db
    .select({ parent_id: parentStudentLinks.parentId })
    .from(parentStudentLinks)
    .where(eq(parentStudentLinks.studentId, user.id))
    .all();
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
  const db = getDb(c.env.DB);
  const course = await db
    .select({ id: courses.id, title: courses.title, description: courses.description })
    .from(courses)
    .where(and(eq(courses.id, courseId), eq(courses.clientId, user.clientId ?? '')))
    .get();
  if (!course) return c.json({ error: 'Course not found' }, 404);

  const notes = await db
    .select({
      doc_name: documents.name,
      page_label: documentChunks.pageLabel,
      content: documentChunks.content,
    })
    .from(documentChunks)
    .innerJoin(documents, eq(documents.id, documentChunks.documentId))
    .where(and(eq(documentChunks.courseId, courseId), eq(documentChunks.clientId, user.clientId ?? '')))
    .orderBy(desc(documents.createdAt), asc(documentChunks.chunkIndex))
    .limit(60)
    .all();

  const quizList = await db
    .select({ title: quizzes.title, questions_json: quizzes.questionsJson })
    .from(quizzes)
    .where(and(eq(quizzes.courseId, courseId), eq(quizzes.clientId, user.clientId ?? '')))
    .orderBy(desc(quizzes.createdAt))
    .limit(5)
    .all();

  return c.json({ course, notes, quizzes: quizList });
});

app.get('/api/courses/:id/quizzes', async (c) => {
  const user = c.get('user');
  const courseId = c.req.param('id');
  const results = await getDb(c.env.DB)
    .select({
      id: quizzes.id,
      client_id: quizzes.clientId,
      course_id: quizzes.courseId,
      created_by: quizzes.createdBy,
      title: quizzes.title,
      questions_json: quizzes.questionsJson,
      is_ai_generated: quizzes.isAiGenerated,
      created_at: quizzes.createdAt,
    })
    .from(quizzes)
    .where(and(eq(quizzes.courseId, courseId), eq(quizzes.clientId, user.clientId ?? '')))
    .orderBy(desc(quizzes.createdAt))
    .all();
  return c.json({ quizzes: results });
});

app.post('/api/courses/:id/quizzes/generate', async (c) => {
  const user = c.get('user');
  if (!['admin', 'teacher', 'super_admin'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const courseId = c.req.param('id');
  const body = await c.req.json<{ title: string; count?: number }>();

  const db = getDb(c.env.DB);
  const chunks = await db
    .select({ content: documentChunks.content })
    .from(documentChunks)
    .where(and(eq(documentChunks.courseId, courseId), eq(documentChunks.clientId, user.clientId ?? '')))
    .limit(8)
    .all();

  const settings = await db
    .select({ groq_api_key: clientSettings.groqApiKey, groq_model_name: clientSettings.groqModelName })
    .from(clientSettings)
    .where(eq(clientSettings.clientId, user.clientId ?? ''))
    .get();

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
  await db
    .insert(quizzes)
    .values({
      id,
      clientId: user.clientId!,
      courseId,
      createdBy: user.id,
      title: body.title.trim(),
      questionsJson: rawJson,
      isAiGenerated: 1,
    })
    .run();

  const students = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.clientId, user.clientId ?? ''), eq(users.role, 'student'), eq(users.isActive, 1)))
    .all();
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
  await getDb(c.env.DB)
    .insert(quizAttempts)
    .values({
      id,
      quizId,
      studentId: user.id,
      answersJson: JSON.stringify(body.answers),
      score: body.score,
      total: body.total,
    })
    .run();
  return c.json({ id, score: body.score, total: body.total }, 201);
});

app.get('/api/reports/overview', async (c) => {
  const user = c.get('user');
  const clientId = user.clientId;
  if (!clientId) return c.json({ overview: {} });

  const db = getDb(c.env.DB);
  const [courseCount, docsCount, openIssues, pendingLeaves, attendanceStats, quizStats] = await Promise.all([
    db.select({ total: sql<number>`COUNT(*)` }).from(courses).where(eq(courses.clientId, clientId)).get(),
    db.select({ total: sql<number>`COUNT(*)` }).from(documents).where(eq(documents.clientId, clientId)).get(),
    db.select({ total: sql<number>`COUNT(*)` }).from(issues).where(and(eq(issues.clientId, clientId), eq(issues.status, 'open'))).get(),
    db.select({ total: sql<number>`COUNT(*)` }).from(leaveRequests).where(and(eq(leaveRequests.clientId, clientId), eq(leaveRequests.status, 'pending'))).get(),
    db
      .select({
        total_marks: sql<number>`COUNT(*)`,
        attended: sql<number>`SUM(CASE WHEN ${attendanceRecords.status} IN ('present', 'late', 'excused') THEN 1 ELSE 0 END)`,
      })
      .from(attendanceRecords)
      .where(
        user.role === 'student'
          ? and(eq(attendanceRecords.clientId, clientId), eq(attendanceRecords.studentId, user.id))
          : eq(attendanceRecords.clientId, clientId),
      )
      .get(),
    db
      .select({
        attempts: sql<number>`COUNT(*)`,
        avg_pct: sql<number | null>`AVG(CAST(${quizAttempts.score} AS REAL) / NULLIF(${quizAttempts.total}, 0) * 100)`,
      })
      .from(quizAttempts)
      .innerJoin(quizzes, eq(quizzes.id, quizAttempts.quizId))
      .where(
        user.role === 'student'
          ? and(eq(quizzes.clientId, clientId), eq(quizAttempts.studentId, user.id))
          : eq(quizzes.clientId, clientId),
      )
      .get(),
  ]);

  const attendancePct =
    attendanceStats && attendanceStats.total_marks > 0
      ? Math.round((attendanceStats.attended / attendanceStats.total_marks) * 100)
      : 100;

  return c.json({
    overview: {
      totalCourses: courseCount?.total ?? 0,
      totalDocuments: docsCount?.total ?? 0,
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
  const results = await getDb(c.env.DB)
    .select({
      id: notifications.id,
      client_id: notifications.clientId,
      user_id: notifications.userId,
      title: notifications.title,
      body: notifications.body,
      kind: notifications.kind,
      is_read: notifications.isRead,
      created_at: notifications.createdAt,
    })
    .from(notifications)
    .where(eq(notifications.userId, user.id))
    .orderBy(desc(notifications.createdAt))
    .limit(30)
    .all();
  return c.json({ notifications: results });
});

export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runSubscriptionLifecycleCron(env));
  },
};
