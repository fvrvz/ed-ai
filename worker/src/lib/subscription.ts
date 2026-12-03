import type { Env } from '../types';
import { sendEdaiEmail } from './email';
import { getPlanPolicy, type EdaiPlanPolicy } from './plan-policies';
import { deleteStorageObject } from './storage';

export interface InstitutionSubscriptionState {
  clientId: string;
  institutionName: string;
  institutionCode: string;
  isActive: boolean;
  subscriptionStatus: 'trial' | 'active' | 'expired' | 'disabled';
  subscriptionPlan: string;
  policy: EdaiPlanPolicy;
  trialEndsAt: string | null;
  subscriptionEndsAt: string | null;
  disabledAt: string | null;
  deletionScheduledAt: string | null;
  daysUntilDeletion: number | null;
}

interface ClientSubRow {
  id: string;
  name: string;
  code: string;
  is_active: number;
  subscription_status: string;
  subscription_plan: string;
  trial_ends_at: string | null;
  subscription_ends_at: string | null;
  disabled_at: string | null;
  deletion_scheduled_at: string | null;
  final_export_emailed_at: string | null;
}

function parseSqliteDate(value: string | null): number | null {
  if (!value) return null;
  const normalized = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? null : ms;
}

function computeDaysRemaining(targetIso: string | null): number | null {
  const ms = parseSqliteDate(targetIso);
  if (ms === null) return null;
  return Math.max(0, Math.ceil((ms - Date.now()) / (24 * 60 * 60 * 1000)));
}

export async function syncAndGetInstitutionSubscription(
  db: D1Database,
  clientId: string | null | undefined,
): Promise<InstitutionSubscriptionState | null> {
  if (!clientId) return null;

  const row = await db
    .prepare(
      `SELECT id, name, code, is_active, subscription_status, subscription_plan,
              trial_ends_at, subscription_ends_at, disabled_at, deletion_scheduled_at, final_export_emailed_at
       FROM clients WHERE id = ?`,
    )
    .bind(clientId)
    .first<ClientSubRow>();

  if (!row) return null;

  const now = Date.now();
  const trialMs = parseSqliteDate(row.trial_ends_at);
  const subMs = parseSqliteDate(row.subscription_ends_at);

  const hasValidSub =
    row.is_active === 1 &&
    ((row.subscription_status === 'active' && (subMs === null || subMs > now)) ||
      (row.subscription_status === 'trial' && trialMs !== null && trialMs > now));

  if (!hasValidSub) {
    const nextStatus = row.subscription_status === 'disabled' ? 'disabled' : 'expired';
    if (
      row.is_active === 1 ||
      !row.disabled_at ||
      !row.deletion_scheduled_at ||
      row.subscription_status !== nextStatus
    ) {
      await db
        .prepare(
          `UPDATE clients
           SET is_active = 0,
               subscription_status = ?,
               disabled_at = COALESCE(disabled_at, datetime('now')),
               deletion_scheduled_at = COALESCE(deletion_scheduled_at, datetime('now', '+60 days')),
               updated_at = datetime('now')
           WHERE id = ?`,
        )
        .bind(nextStatus, row.id)
        .run();

      const updated = await db
        .prepare(
          `SELECT id, name, code, is_active, subscription_status, subscription_plan,
                  trial_ends_at, subscription_ends_at, disabled_at, deletion_scheduled_at, final_export_emailed_at
           FROM clients WHERE id = ?`,
        )
        .bind(row.id)
        .first<ClientSubRow>();

      if (updated) {
        return {
          clientId: updated.id,
          institutionName: updated.name,
          institutionCode: updated.code,
          isActive: false,
          subscriptionStatus: nextStatus,
          subscriptionPlan: updated.subscription_plan,
          policy: getPlanPolicy(updated.subscription_plan),
          trialEndsAt: updated.trial_ends_at,
          subscriptionEndsAt: updated.subscription_ends_at,
          disabledAt: updated.disabled_at,
          deletionScheduledAt: updated.deletion_scheduled_at,
          daysUntilDeletion: computeDaysRemaining(updated.deletion_scheduled_at),
        };
      }
    }
  }

  return {
    clientId: row.id,
    institutionName: row.name,
    institutionCode: row.code,
    isActive: hasValidSub,
    subscriptionStatus: (hasValidSub ? row.subscription_status : 'expired') as InstitutionSubscriptionState['subscriptionStatus'],
    subscriptionPlan: row.subscription_plan,
    policy: getPlanPolicy(row.subscription_plan),
    trialEndsAt: row.trial_ends_at,
    subscriptionEndsAt: row.subscription_ends_at,
    disabledAt: row.disabled_at,
    deletionScheduledAt: row.deletion_scheduled_at,
    daysUntilDeletion: hasValidSub ? null : computeDaysRemaining(row.deletion_scheduled_at),
  };
}

export async function buildInstitutionExport(db: D1Database, clientId: string) {
  const [
    institution,
    units,
    users,
    courses,
    documents,
    quizzes,
    quizAttempts,
    attendanceSessions,
    attendanceRecords,
    leaves,
    issues,
    auditLogs,
  ] = await Promise.all([
    db.prepare('SELECT id, name, code, is_active, subscription_status, subscription_plan, trial_ends_at, subscription_ends_at, disabled_at, deletion_scheduled_at, created_at FROM clients WHERE id = ?').bind(clientId).first(),
    db.prepare('SELECT id, name, description, unit_type, parent_group_id, head_user_id, created_at FROM user_groups WHERE client_id = ?').bind(clientId).all(),
    db.prepare('SELECT id, email, first_name, last_name, role, phone, is_active, date_of_birth, address, bio, created_at FROM users WHERE client_id = ?').bind(clientId).all(),
    db.prepare('SELECT id, teacher_id, title, description, socratic_mode, is_published, created_at FROM courses WHERE client_id = ?').bind(clientId).all(),
    db.prepare('SELECT id, course_id, file_name, mime_type, file_size_bytes, chunk_count, created_at FROM course_documents WHERE client_id = ?').bind(clientId).all(),
    db.prepare('SELECT id, course_id, title, is_ai_generated, created_at FROM quizzes WHERE client_id = ?').bind(clientId).all(),
    db.prepare('SELECT qa.id, qa.quiz_id, qa.student_id, qa.score, qa.total, qa.created_at FROM quiz_attempts qa JOIN quizzes q ON q.id = qa.quiz_id WHERE q.client_id = ?').bind(clientId).all(),
    db.prepare('SELECT id, course_id, title, session_date, created_at FROM attendance_sessions WHERE client_id = ?').bind(clientId).all(),
    db.prepare('SELECT ar.id, ar.session_id, ar.student_id, ar.status, ar.marked_at FROM attendance_records ar JOIN attendance_sessions s ON s.id = ar.session_id WHERE s.client_id = ?').bind(clientId).all(),
    db.prepare('SELECT id, student_id, reason, start_date, end_date, status, review_note, created_at FROM leave_requests WHERE client_id = ?').bind(clientId).all(),
    db.prepare('SELECT id, code, course_id, source, status, title, context_body, resolution_answer, created_at FROM issues WHERE client_id = ?').bind(clientId).all(),
    db.prepare('SELECT id, actor_name, actor_role, action, target_type, target_label, details_json, created_at FROM audit_logs WHERE client_id = ? ORDER BY created_at DESC LIMIT 500').bind(clientId).all(),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    institution,
    organizationUnits: units.results,
    users: users.results,
    courses: courses.results,
    courseDocuments: documents.results,
    quizzes: quizzes.results,
    quizAttempts: quizAttempts.results,
    attendanceSessions: attendanceSessions.results,
    attendanceRecords: attendanceRecords.results,
    leaveRequests: leaves.results,
    issues: issues.results,
    auditLogs: auditLogs.results,
  };
}

export async function runSubscriptionLifecycleCron(env: Env): Promise<{
  disabledCount: number;
  finalWarningEmailedCount: number;
  deletedCount: number;
}> {
  let disabledCount = 0;
  let finalWarningEmailedCount = 0;
  let deletedCount = 0;

  // 1. Auto-disable institutions whose trial or subscription has expired
  const { results: toDisable } = await env.DB.prepare(
    `SELECT id, name, code FROM clients
     WHERE is_active = 1
       AND (
         (subscription_status = 'trial' AND trial_ends_at IS NOT NULL AND trial_ends_at <= datetime('now'))
         OR (subscription_status = 'active' AND subscription_ends_at IS NOT NULL AND subscription_ends_at <= datetime('now'))
       )`,
  ).all<{ id: string; name: string; code: string }>();

  for (const inst of toDisable) {
    await env.DB.prepare(
      `UPDATE clients
       SET is_active = 0,
           subscription_status = 'expired',
           disabled_at = COALESCE(disabled_at, datetime('now')),
           deletion_scheduled_at = COALESCE(deletion_scheduled_at, datetime('now', '+60 days')),
           updated_at = datetime('now')
       WHERE id = ?`,
    )
      .bind(inst.id)
      .run();
    disabledCount++;

    const { results: admins } = await env.DB.prepare(
      `SELECT email, first_name FROM users WHERE client_id = ? AND role = 'admin' AND is_active = 1`,
    )
      .bind(inst.id)
      .all<{ email: string; first_name: string }>();

    for (const admin of admins) {
      await sendEdaiEmail(env, {
        to: admin.email,
        subject: `Action Required: ${inst.name} EdAI Subscription Expired`,
        text: `Hello ${admin.first_name},\n\nYour institution (${inst.name} · ${inst.code}) has been automatically disabled because there is no active EdAI subscription.\n\nPlease purchase a yearly subscription to reactivate access. You can also download your institution's data directly from the app during the 2-month retention window.\n\nIf the institution is not reactivated within 60 days, all data will be permanently deleted (with an automatic final backup emailed in the last 3 days).`,
      });
    }
  }

  // 2. Last 3 days: automatically email full institution data export before permanent deletion
  const { results: finalWarningClients } = await env.DB.prepare(
    `SELECT id, name, code, deletion_scheduled_at FROM clients
     WHERE is_active = 0
       AND deletion_scheduled_at IS NOT NULL
       AND final_export_emailed_at IS NULL
       AND deletion_scheduled_at <= datetime('now', '+3 days')
       AND deletion_scheduled_at > datetime('now')`,
  ).all<{ id: string; name: string; code: string; deletion_scheduled_at: string }>();

  for (const inst of finalWarningClients) {
    const exportPayload = await buildInstitutionExport(env.DB, inst.id);
    const exportJson = JSON.stringify(exportPayload, null, 2);
    const truncatedPreview =
      exportJson.length > 120000
        ? `${exportJson.slice(0, 120000)}\n... [truncated for email size; sign in as admin to download full archive before deletion]`
        : exportJson;

    const { results: admins } = await env.DB.prepare(
      `SELECT email, first_name FROM users WHERE client_id = ? AND role = 'admin'`,
    )
      .bind(inst.id)
      .all<{ email: string; first_name: string }>();

    for (const admin of admins) {
      await sendEdaiEmail(env, {
        to: admin.email,
        subject: `Final Notice (3 Days Left): ${inst.name} Data Export & Scheduled Deletion`,
        text: `Hello ${admin.first_name},\n\nYour institution (${inst.name} · ${inst.code}) has been inactive for nearly 2 months and is scheduled for permanent deletion on ${inst.deletion_scheduled_at}.\n\nAttached below is your automatic data backup. To keep your account and data, please purchase a yearly subscription before the deletion date.\n\n--- INSTITUTION DATA EXPORT (JSON) ---\n${truncatedPreview}`,
      });
    }

    await env.DB.prepare(
      `UPDATE clients SET final_export_emailed_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`,
    )
      .bind(inst.id)
      .run();
    finalWarningEmailedCount++;
  }

  // 3. Delete institutions past the 2-month (60 days) continuous inactivity window
  const { results: expiredClients } = await env.DB.prepare(
    `SELECT id FROM clients
     WHERE is_active = 0
       AND deletion_scheduled_at IS NOT NULL
       AND deletion_scheduled_at <= datetime('now')`,
  ).all<{ id: string }>();

  for (const inst of expiredClients) {
    const [{ results: avatars }, { results: docs }] = await Promise.all([
      env.DB.prepare('SELECT avatar_key FROM users WHERE client_id = ? AND avatar_key IS NOT NULL').bind(inst.id).all<{ avatar_key: string }>(),
      env.DB.prepare('SELECT storage_key FROM course_documents WHERE client_id = ? AND storage_key IS NOT NULL').bind(inst.id).all<{ storage_key: string }>(),
    ]);

    for (const a of avatars) {
      await deleteStorageObject(env, env.STORAGE_PROVIDER, a.avatar_key).catch(() => {});
    }
    for (const d of docs) {
      await deleteStorageObject(env, env.STORAGE_PROVIDER, d.storage_key).catch(() => {});
    }

    // Explicitly delete all linked users (teachers, parents, students, admins) and the institution
    await env.DB.batch([
      env.DB.prepare('PRAGMA foreign_keys = ON'),
      env.DB.prepare('DELETE FROM users WHERE client_id = ?').bind(inst.id),
      env.DB.prepare('DELETE FROM clients WHERE id = ?').bind(inst.id),
    ]);
    deletedCount++;
  }

  return { disabledCount, finalWarningEmailedCount, deletedCount };
}
