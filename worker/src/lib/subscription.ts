import { and, desc, eq, isNotNull, isNull, or, sql } from 'drizzle-orm';
import {
  attendanceRecords,
  attendanceSessions,
  auditLogs,
  clients,
  courseDocuments,
  courses,
  getDb,
  issues,
  leaveRequests,
  quizAttempts,
  quizzes,
  userGroups,
  users,
} from '../db';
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
  d1: D1Database,
  clientId: string | null | undefined,
): Promise<InstitutionSubscriptionState | null> {
  if (!clientId) return null;

  const db = getDb(d1);
  const row = await db.select().from(clients).where(eq(clients.id, clientId)).get();
  if (!row) return null;

  const now = Date.now();
  const trialMs = parseSqliteDate(row.trialEndsAt);
  const subMs = parseSqliteDate(row.subscriptionEndsAt);

  const hasValidSub =
    row.isActive === 1 &&
    ((row.subscriptionStatus === 'active' && (subMs === null || subMs > now)) ||
      (row.subscriptionStatus === 'trial' && trialMs !== null && trialMs > now));

  if (!hasValidSub) {
    const nextStatus = row.subscriptionStatus === 'disabled' ? 'disabled' : 'expired';
    if (
      row.isActive === 1 ||
      !row.disabledAt ||
      !row.deletionScheduledAt ||
      row.subscriptionStatus !== nextStatus
    ) {
      await db
        .update(clients)
        .set({
          isActive: 0,
          subscriptionStatus: nextStatus,
          disabledAt: sql`COALESCE(${clients.disabledAt}, datetime('now'))`,
          deletionScheduledAt: sql`COALESCE(${clients.deletionScheduledAt}, datetime('now', '+60 days'))`,
          updatedAt: sql`datetime('now')`,
        })
        .where(eq(clients.id, row.id));

      const updated = await db.select().from(clients).where(eq(clients.id, row.id)).get();
      if (updated) {
        return {
          clientId: updated.id,
          institutionName: updated.name,
          institutionCode: updated.code,
          isActive: false,
          subscriptionStatus: nextStatus,
          subscriptionPlan: updated.subscriptionPlan,
          policy: getPlanPolicy(updated.subscriptionPlan),
          trialEndsAt: updated.trialEndsAt,
          subscriptionEndsAt: updated.subscriptionEndsAt,
          disabledAt: updated.disabledAt,
          deletionScheduledAt: updated.deletionScheduledAt,
          daysUntilDeletion: computeDaysRemaining(updated.deletionScheduledAt),
        };
      }
    }
  }

  return {
    clientId: row.id,
    institutionName: row.name,
    institutionCode: row.code,
    isActive: hasValidSub,
    subscriptionStatus: (hasValidSub
      ? row.subscriptionStatus
      : 'expired') as InstitutionSubscriptionState['subscriptionStatus'],
    subscriptionPlan: row.subscriptionPlan,
    policy: getPlanPolicy(row.subscriptionPlan),
    trialEndsAt: row.trialEndsAt,
    subscriptionEndsAt: row.subscriptionEndsAt,
    disabledAt: row.disabledAt,
    deletionScheduledAt: row.deletionScheduledAt,
    daysUntilDeletion: hasValidSub ? null : computeDaysRemaining(row.deletionScheduledAt),
  };
}

export async function buildInstitutionExport(d1: D1Database, clientId: string) {
  const db = getDb(d1);
  const [
    institution,
    units,
    userRows,
    courseRows,
    docRows,
    quizRows,
    quizAttemptRows,
    attendanceSessionRows,
    attendanceRecordRows,
    leaveRows,
    issueRows,
    auditLogRows,
  ] = await Promise.all([
    db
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
        created_at: clients.createdAt,
      })
      .from(clients)
      .where(eq(clients.id, clientId))
      .get(),
    db
      .select({
        id: userGroups.id,
        name: userGroups.name,
        description: userGroups.description,
        unit_type: userGroups.unitType,
        parent_group_id: userGroups.parentGroupId,
        head_user_id: userGroups.headUserId,
        created_at: userGroups.createdAt,
      })
      .from(userGroups)
      .where(eq(userGroups.clientId, clientId))
      .all(),
    db
      .select({
        id: users.id,
        email: users.email,
        first_name: users.firstName,
        last_name: users.lastName,
        role: users.role,
        phone: users.phone,
        is_active: users.isActive,
        date_of_birth: users.dateOfBirth,
        address: users.address,
        bio: users.bio,
        created_at: users.createdAt,
      })
      .from(users)
      .where(eq(users.clientId, clientId))
      .all(),
    db
      .select({
        id: courses.id,
        teacher_id: courses.teacherId,
        title: courses.title,
        description: courses.description,
        socratic_mode: courses.socraticMode,
        is_published: courses.isPublished,
        created_at: courses.createdAt,
      })
      .from(courses)
      .where(eq(courses.clientId, clientId))
      .all(),
    db
      .select({
        id: courseDocuments.id,
        course_id: courseDocuments.courseId,
        file_name: courseDocuments.fileName,
        mime_type: courseDocuments.mimeType,
        file_size_bytes: courseDocuments.fileSizeBytes,
        chunk_count: courseDocuments.chunkCount,
        created_at: courseDocuments.createdAt,
      })
      .from(courseDocuments)
      .where(eq(courseDocuments.clientId, clientId))
      .all(),
    db
      .select({
        id: quizzes.id,
        course_id: quizzes.courseId,
        title: quizzes.title,
        is_ai_generated: quizzes.isAiGenerated,
        created_at: quizzes.createdAt,
      })
      .from(quizzes)
      .where(eq(quizzes.clientId, clientId))
      .all(),
    db
      .select({
        id: quizAttempts.id,
        quiz_id: quizAttempts.quizId,
        student_id: quizAttempts.studentId,
        score: quizAttempts.score,
        total: quizAttempts.total,
        created_at: quizAttempts.createdAt,
      })
      .from(quizAttempts)
      .innerJoin(quizzes, eq(quizzes.id, quizAttempts.quizId))
      .where(eq(quizzes.clientId, clientId))
      .all(),
    db
      .select({
        id: attendanceSessions.id,
        course_id: attendanceSessions.courseId,
        title: attendanceSessions.title,
        session_date: attendanceSessions.sessionDate,
        created_at: attendanceSessions.createdAt,
      })
      .from(attendanceSessions)
      .where(eq(attendanceSessions.clientId, clientId))
      .all(),
    db
      .select({
        id: attendanceRecords.id,
        session_id: attendanceRecords.sessionId,
        student_id: attendanceRecords.studentId,
        status: attendanceRecords.status,
        marked_at: attendanceRecords.markedAt,
      })
      .from(attendanceRecords)
      .innerJoin(attendanceSessions, eq(attendanceSessions.id, attendanceRecords.sessionId))
      .where(eq(attendanceSessions.clientId, clientId))
      .all(),
    db
      .select({
        id: leaveRequests.id,
        student_id: leaveRequests.studentId,
        reason: leaveRequests.reason,
        start_date: leaveRequests.startDate,
        end_date: leaveRequests.endDate,
        status: leaveRequests.status,
        review_note: leaveRequests.reviewNote,
        created_at: leaveRequests.createdAt,
      })
      .from(leaveRequests)
      .where(eq(leaveRequests.clientId, clientId))
      .all(),
    db
      .select({
        id: issues.id,
        code: issues.code,
        course_id: issues.courseId,
        source: issues.source,
        status: issues.status,
        title: issues.title,
        context_body: issues.contextBody,
        resolution_answer: issues.resolutionAnswer,
        created_at: issues.createdAt,
      })
      .from(issues)
      .where(eq(issues.clientId, clientId))
      .all(),
    db
      .select({
        id: auditLogs.id,
        actor_name: auditLogs.actorName,
        actor_role: auditLogs.actorRole,
        action: auditLogs.action,
        target_type: auditLogs.targetType,
        target_label: auditLogs.targetLabel,
        details_json: auditLogs.detailsJson,
        created_at: auditLogs.createdAt,
      })
      .from(auditLogs)
      .where(eq(auditLogs.clientId, clientId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(500)
      .all(),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    institution,
    organizationUnits: units,
    users: userRows,
    courses: courseRows,
    courseDocuments: docRows,
    quizzes: quizRows,
    quizAttempts: quizAttemptRows,
    attendanceSessions: attendanceSessionRows,
    attendanceRecords: attendanceRecordRows,
    leaveRequests: leaveRows,
    issues: issueRows,
    auditLogs: auditLogRows,
  };
}

export async function runSubscriptionLifecycleCron(env: Env): Promise<{
  disabledCount: number;
  finalWarningEmailedCount: number;
  deletedCount: number;
}> {
  const db = getDb(env.DB);
  let disabledCount = 0;
  let finalWarningEmailedCount = 0;
  let deletedCount = 0;

  // 1. Auto-disable institutions whose trial or subscription has expired
  const toDisable = await db
    .select({ id: clients.id, name: clients.name, code: clients.code })
    .from(clients)
    .where(
      and(
        eq(clients.isActive, 1),
        or(
          and(
            eq(clients.subscriptionStatus, 'trial'),
            isNotNull(clients.trialEndsAt),
            sql`${clients.trialEndsAt} <= datetime('now')`,
          ),
          and(
            eq(clients.subscriptionStatus, 'active'),
            isNotNull(clients.subscriptionEndsAt),
            sql`${clients.subscriptionEndsAt} <= datetime('now')`,
          ),
        ),
      ),
    )
    .all();

  for (const inst of toDisable) {
    await db
      .update(clients)
      .set({
        isActive: 0,
        subscriptionStatus: 'expired',
        disabledAt: sql`COALESCE(${clients.disabledAt}, datetime('now'))`,
        deletionScheduledAt: sql`COALESCE(${clients.deletionScheduledAt}, datetime('now', '+60 days'))`,
        updatedAt: sql`datetime('now')`,
      })
      .where(eq(clients.id, inst.id));
    disabledCount++;

    const admins = await db
      .select({ email: users.email, firstName: users.firstName })
      .from(users)
      .where(and(eq(users.clientId, inst.id), eq(users.role, 'admin'), eq(users.isActive, 1)))
      .all();

    for (const admin of admins) {
      await sendEdaiEmail(env, {
        to: admin.email,
        subject: `Action Required: ${inst.name} EdAI Subscription Expired`,
        text: `Hello ${admin.firstName},\n\nYour institution (${inst.name} · ${inst.code}) has been automatically disabled because there is no active EdAI subscription.\n\nPlease purchase a yearly subscription to reactivate access. You can also download your institution's data directly from the app during the 2-month retention window.\n\nIf the institution is not reactivated within 60 days, all data will be permanently deleted (with an automatic final backup emailed in the last 3 days).`,
      });
    }
  }

  // 2. Last 3 days: automatically email full institution data export before permanent deletion
  const finalWarningClients = await db
    .select({
      id: clients.id,
      name: clients.name,
      code: clients.code,
      deletionScheduledAt: clients.deletionScheduledAt,
    })
    .from(clients)
    .where(
      and(
        eq(clients.isActive, 0),
        isNotNull(clients.deletionScheduledAt),
        isNull(clients.finalExportEmailedAt),
        sql`${clients.deletionScheduledAt} <= datetime('now', '+3 days')`,
        sql`${clients.deletionScheduledAt} > datetime('now')`,
      ),
    )
    .all();

  for (const inst of finalWarningClients) {
    const exportPayload = await buildInstitutionExport(env.DB, inst.id);
    const exportJson = JSON.stringify(exportPayload, null, 2);
    const truncatedPreview =
      exportJson.length > 120000
        ? `${exportJson.slice(0, 120000)}\n... [truncated for email size; sign in as admin to download full archive before deletion]`
        : exportJson;

    const admins = await db
      .select({ email: users.email, firstName: users.firstName })
      .from(users)
      .where(and(eq(users.clientId, inst.id), eq(users.role, 'admin')))
      .all();

    for (const admin of admins) {
      await sendEdaiEmail(env, {
        to: admin.email,
        subject: `Final Notice (3 Days Left): ${inst.name} Data Export & Scheduled Deletion`,
        text: `Hello ${admin.firstName},\n\nYour institution (${inst.name} · ${inst.code}) has been inactive for nearly 2 months and is scheduled for permanent deletion on ${inst.deletionScheduledAt}.\n\nAttached below is your automatic data backup. To keep your account and data, please purchase a yearly subscription before the deletion date.\n\n--- INSTITUTION DATA EXPORT (JSON) ---\n${truncatedPreview}`,
      });
    }

    await db
      .update(clients)
      .set({
        finalExportEmailedAt: sql`datetime('now')`,
        updatedAt: sql`datetime('now')`,
      })
      .where(eq(clients.id, inst.id));
    finalWarningEmailedCount++;
  }

  // 3. Delete institutions past the 2-month (60 days) continuous inactivity window
  const expiredClients = await db
    .select({ id: clients.id })
    .from(clients)
    .where(
      and(
        eq(clients.isActive, 0),
        isNotNull(clients.deletionScheduledAt),
        sql`${clients.deletionScheduledAt} <= datetime('now')`,
      ),
    )
    .all();

  for (const inst of expiredClients) {
    const [avatars, docs] = await Promise.all([
      db
        .select({ avatarKey: users.avatarKey })
        .from(users)
        .where(and(eq(users.clientId, inst.id), isNotNull(users.avatarKey)))
        .all(),
      db
        .select({ storageKey: courseDocuments.storageKey })
        .from(courseDocuments)
        .where(and(eq(courseDocuments.clientId, inst.id), isNotNull(courseDocuments.storageKey)))
        .all(),
    ]);

    for (const a of avatars) {
      if (a.avatarKey) {
        await deleteStorageObject(env, env.STORAGE_PROVIDER, a.avatarKey).catch(() => {});
      }
    }
    for (const d of docs) {
      if (d.storageKey) {
        await deleteStorageObject(env, env.STORAGE_PROVIDER, d.storageKey).catch(() => {});
      }
    }

    await db.delete(users).where(eq(users.clientId, inst.id));
    await db.delete(clients).where(eq(clients.id, inst.id));
    deletedCount++;
  }

  return { disabledCount, finalWarningEmailedCount, deletedCount };
}
