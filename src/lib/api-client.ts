import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

export type UserRole = 'super_admin' | 'admin' | 'teacher' | 'student' | 'parent';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  clientId: string | null;
  firstName: string;
  lastName: string;
  phone?: string | null;
  avatarUrl?: string | null;
  dateOfBirth?: string | null;
  address?: string | null;
  bio?: string | null;
  delegatedPermissions?: string[];
  mustResetPassword?: boolean;
}

export interface InstitutionSubscription {
  clientId: string;
  institutionName: string;
  institutionCode: string;
  isActive: boolean;
  subscriptionStatus: 'trial' | 'active' | 'expired' | 'disabled';
  subscriptionPlan: string;
  trialEndsAt: string | null;
  subscriptionEndsAt: string | null;
  disabledAt: string | null;
  deletionScheduledAt: string | null;
  daysUntilDeletion: number | null;
}

export interface UserProfile {
  id: string;
  email: string;
  role: UserRole;
  firstName: string;
  lastName: string;
  phone: string;
  dateOfBirth: string;
  address: string;
  bio: string;
  avatarUrl: string | null;
}

export interface OrgUnitItem {
  id: string;
  name: string;
  unit_type: string;
  head_user_id: string | null;
  head_name: string | null;
  permissions: string[];
  member_count: number;
  memberIds: string[];
}

export interface AuditLogItem {
  id: string;
  actor_name: string;
  actor_role: string;
  action: string;
  target_type: string;
  target_label: string | null;
  details_json: string | null;
  created_at: string;
}

export interface InstitutionAnalytics {
  summary: {
    totalMembers: number;
    activeStudents: number;
    disabledStudents: number;
    totalStaff: number;
  };
  attendanceBreakdown: {
    present: number;
    absent: number;
    late: number;
    total: number;
  };
  leaveBreakdown: {
    pending: number;
    approved: number;
    rejected: number;
    total: number;
  };
  unitStats: Array<{
    id: string;
    name: string;
    unitType: string;
    memberCount: number;
    attendanceRate: number;
  }>;
}

export interface CourseItem {
  id: string;
  client_id: string;
  teacher_id: string | null;
  title: string;
  description: string | null;
  socratic_mode: number;
  is_published: number;
  document_count?: number;
  open_issues_count?: number;
  created_at: string;
}

export interface RagCitation {
  chunkId: string;
  documentId: string;
  documentName: string;
  pageLabel: string | null;
  score: number;
  excerpt: string;
}

export interface IssueItem {
  id: string;
  code: string;
  client_id: string;
  course_id: string;
  course_title?: string;
  creator_name?: string;
  source: 'auto_rag_gap' | 'student_flag' | 'teacher_issue';
  status: 'open' | 'resolved' | 'closed';
  title: string;
  context_body: string;
  resolution_answer: string | null;
  is_indexed_to_rag: number;
  created_at: string;
}

export interface LeaveItem {
  id: string;
  student_id: string;
  student_name?: string;
  from_date: string;
  to_date: string;
  leave_type: 'medical' | 'personal' | 'academic';
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  review_note: string | null;
  created_at: string;
}

export interface AttendanceRecord {
  id: string;
  course_id: string;
  course_title?: string;
  student_id: string;
  student_name?: string;
  attendance_date: string;
  status: 'present' | 'absent' | 'late' | 'excused';
  note: string | null;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
}

export interface QuizItem {
  id: string;
  course_id: string;
  title: string;
  questions_json: string;
  is_ai_generated: number;
  created_at: string;
}

const TOKEN_KEY = 'edai_auth_token_v2';
const PROD_API_URL = 'https://edai-api.codefaraaz.workers.dev';
const API_BASE =
  process.env.EXPO_PUBLIC_API_URL ||
  (typeof __DEV__ !== 'undefined' && __DEV__ ? 'http://127.0.0.1:8787' : PROD_API_URL);

let unauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export async function getStoredToken(): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      // Remove any legacy localStorage token from prior versions
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(TOKEN_KEY);
        return window.sessionStorage.getItem(TOKEN_KEY);
      }
    } catch {
      return null;
    }
    return null;
  }
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setStoredToken(token: string | null): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(TOKEN_KEY);
        if (token) window.sessionStorage.setItem(TOKEN_KEY, token);
        else window.sessionStorage.removeItem(TOKEN_KEY);
      }
    } catch {
      // Ignore storage errors on restricted browsers
    }
    return;
  }
  if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
  else await SecureStore.deleteItemAsync(TOKEN_KEY);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = await getStoredToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch {
    throw new Error('Unable to reach EdAI servers. Please check your internet connection and try again.');
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }

  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/api/auth/login') && !path.startsWith('/api/auth/register')) {
      unauthorizedHandler?.();
    }
    const errMsg = (data as { error?: string } | null)?.error || `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export const api = {
  // Auth
  login: (email: string, password: string) =>
    request<{ token: string; user: AuthUser; institutionSubscription?: InstitutionSubscription | null }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (payload: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    institutionCode?: string;
    role?: UserRole;
  }) =>
    request<{ token: string; user: AuthUser; institutionSubscription?: InstitutionSubscription | null }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  me: () => request<{ user: AuthUser; institutionSubscription?: InstitutionSubscription | null }>('/api/auth/me'),
  changePassword: (payload: { currentPassword?: string; newPassword: string }) =>
    request<{ token: string; user: AuthUser }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  forgotPassword: (email: string) =>
    request<{ ok: boolean; message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  resetPasswordWithCode: (payload: { email: string; code: string; newPassword: string }) =>
    request<{ ok: boolean }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  registerPushToken: (token: string, platform: string) =>
    request<{ ok: boolean }>('/api/notifications/push-token', {
      method: 'POST',
      body: JSON.stringify({ token, platform }),
    }),

  // Clients (Super Admin)
  listClients: () =>
    request<{
      clients: Array<{
        id: string;
        name: string;
        code: string;
        user_count: number;
        course_count: number;
        total_paid?: number;
        is_active: number;
        subscription_status?: string;
        subscription_plan?: string;
        trial_ends_at?: string | null;
        subscription_ends_at?: string | null;
        disabled_at?: string | null;
        deletion_scheduled_at?: string | null;
      }>;
    }>('/api/clients'),
  getClient: (clientId: string) =>
    request<{
      client: {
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
        created_at: string;
      };
      roleStats: Array<{ role: string; total: number }>;
      courseCount: number;
      payments: Array<{
        id: string;
        plan: string;
        action: string;
        amount: number;
        currency: string;
        payment_method: string;
        payment_ref: string | null;
        notes: string | null;
        period_days: number;
        recorded_by: string | null;
        created_at: string;
      }>;
    }>(`/api/clients/${clientId}`),
  updateClient: (clientId: string, payload: { name?: string; code?: string }) =>
    request<{ ok: boolean }>(`/api/clients/${clientId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  createClient: (payload: {
    name: string;
    code: string;
    adminEmail?: string;
    adminPassword?: string;
    adminFirstName?: string;
    adminLastName?: string;
  }) =>
    request<{ id: string; name: string; code: string; adminTempPassword?: string }>('/api/clients', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateClientSubscription: (
    clientId: string,
    payload: {
      action: 'activate_yearly' | 'renew' | 'change_plan' | 'extend_trial' | 'disable' | 'reactivate';
      plan?: string;
      days?: number;
      amount?: number;
      currency?: string;
      paymentMethod?: string;
      paymentRef?: string;
      notes?: string;
    },
  ) =>
    request<{ ok: boolean; subscription: InstitutionSubscription }>(`/api/clients/${clientId}/subscription`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Institution (Admin)
  getInstitution: () =>
    request<{ institution: { id: string; name: string; code: string; is_active: number } }>('/api/institution'),
  updateInstitution: (name: string) =>
    request<{ ok: boolean; name: string }>('/api/institution', {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    }),
  getInstitutionSubscription: () =>
    request<{ subscription: InstitutionSubscription }>('/api/institution/subscription'),
  requestInstitutionSubscription: (payload?: { plan?: string; contactEmail?: string; notes?: string }) =>
    request<{ ok: boolean; message: string }>('/api/institution/subscription/request', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),
  createPayPalOrder: (plan: string) =>
    request<{ orderId: string; approveUrl: string; amountUsd: number }>('/api/billing/paypal/create-order', {
      method: 'POST',
      body: JSON.stringify({ plan }),
    }),
  createUpiIntent: (plan: string) =>
    request<{
      configured: boolean;
      planId: string;
      referenceId: string;
      upiId: string;
      upiName: string;
      amountUsd: number;
      amountInr: number;
      upiUri: string;
    }>('/api/billing/upi/create-intent', {
      method: 'POST',
      body: JSON.stringify({ plan }),
    }),
  submitUpiUtr: (payload: { referenceId: string; utrNumber: string; plan: string; amountUsd?: number }) =>
    request<{ ok: boolean; message: string }>('/api/billing/upi/submit-utr', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  exportInstitutionData: () => request<Record<string, unknown>>('/api/institution/export'),

  // Settings
  getSettings: (clientId?: string) =>
    request<{ hasGroqKey: boolean; groqKeyMasked: string | null; groqModelName: string; socraticDefault: boolean }>(
      `/api/settings${clientId ? `?clientId=${encodeURIComponent(clientId)}` : ''}`,
    ),
  updateSettings: (payload: { clientId?: string; groqApiKey?: string; groqModelName?: string; socraticDefault?: boolean }) =>
    request<{ ok: boolean }>('/api/settings', { method: 'PUT', body: JSON.stringify(payload) }),

  // Profile & Avatars
  resolveAssetUrl: (path: string | null | undefined) => {
    if (!path) return null;
    if (path.startsWith('http')) return path;
    return `${API_BASE}${path}`;
  },
  getProfile: () => request<{ profile: UserProfile }>('/api/profile'),
  updateProfile: (payload: {
    firstName: string;
    lastName?: string;
    phone?: string;
    dateOfBirth?: string;
    address?: string;
    bio?: string;
  }) => request<{ ok: boolean }>('/api/profile', { method: 'PATCH', body: JSON.stringify(payload) }),
  uploadAvatar: async (localUri: string) => {
    const token = await getStoredToken();
    const form = new FormData();
    form.append('file', { uri: localUri, name: 'avatar.jpg', type: 'image/jpeg' } as unknown as Blob);
    const res = await fetch(`${API_BASE}/api/profile/avatar`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: form,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data as { error?: string }).error || 'Avatar upload failed');
    return data as { avatarUrl: string };
  },

  // Users
  listUsers: () =>
    request<{ users: Array<{ id: string; email: string; first_name: string; last_name: string; role: UserRole; phone?: string | null; is_active: number }> }>('/api/users'),
  createUser: (payload: {
    email: string;
    password?: string;
    firstName: string;
    lastName: string;
    role: UserRole;
    phone?: string;
  }) =>
    request<{ id: string; email: string; role: UserRole; temporaryPassword: string }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateUser: (id: string, payload: { firstName?: string; lastName?: string; phone?: string }) =>
    request<{ ok: boolean }>(`/api/users/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  setUserStatus: (id: string, isActive: boolean) =>
    request<{ ok: boolean }>(`/api/users/${id}/status`, { method: 'PATCH', body: JSON.stringify({ isActive }) }),
  deleteUser: (id: string) => request<{ ok: boolean }>(`/api/users/${id}`, { method: 'DELETE' }),
  bulkCreateStudents: (rows: Array<{ firstName: string; lastName?: string; email: string; phone?: string }>) =>
    request<{
      created: Array<{ email: string; firstName: string; lastName: string; temporaryPassword: string }>;
      skipped: Array<{ email: string; reason: string }>;
    }>('/api/users/bulk', { method: 'POST', body: JSON.stringify({ rows }) }),
  linkParentStudent: (parentId: string, studentId: string) =>
    request<{ ok: boolean }>('/api/parents/link', { method: 'POST', body: JSON.stringify({ parentId, studentId }) }),
  getParentChildren: () =>
    request<{
      children: Array<{
        id: string;
        name: string;
        email: string;
        attendancePercentage: number;
        quizAveragePercentage: number;
      }>;
    }>('/api/parents/children'),
  createAttendanceQr: (courseId: string) =>
    request<{ code: string; expiresAt: string }>('/api/attendance/qr', {
      method: 'POST',
      body: JSON.stringify({ courseId }),
    }),
  checkInAttendance: (code: string) =>
    request<{ ok: boolean; date: string; courseId: string }>('/api/attendance/check-in', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),
  getCourseOfflineBundle: (courseId: string) =>
    request<{
      course: { id: string; title: string; description: string };
      notes: Array<{ doc_name: string; page_label: string | null; content: string }>;
      quizzes: Array<{ title: string; questions_json: string }>;
    }>(`/api/courses/${courseId}/offline-bundle`),

  // Org Structure & Analytics & Audit Logs
  listOrgUnits: () => request<{ units: OrgUnitItem[] }>('/api/org-units'),
  createOrgUnit: (payload: { name: string; unitType?: string; headUserId?: string | null; permissions?: string[] }) =>
    request<{ id: string; name: string }>('/api/org-units', { method: 'POST', body: JSON.stringify(payload) }),
  updateOrgUnit: (
    id: string,
    payload: { name?: string; unitType?: string; headUserId?: string | null; permissions?: string[]; memberIds?: string[] },
  ) => request<{ ok: boolean }>(`/api/org-units/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  getInstitutionAnalytics: (groupId?: string) =>
    request<InstitutionAnalytics>(
      `/api/analytics/institution${groupId ? `?groupId=${encodeURIComponent(groupId)}` : ''}`,
    ),
  listAuditLogs: () => request<{ logs: AuditLogItem[] }>('/api/audit-logs'),

  // Courses
  listCourses: () => request<{ courses: CourseItem[] }>('/api/courses'),
  createCourse: (payload: { title: string; description?: string; socraticMode?: boolean; isPublished?: boolean }) =>
    request<{ id: string; title: string }>('/api/courses', { method: 'POST', body: JSON.stringify(payload) }),
  updateCourse: (id: string, payload: { title?: string; description?: string; socraticMode?: boolean; isPublished?: boolean }) =>
    request<{ ok: boolean }>(`/api/courses/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  // Documents & Vectorize
  listDocuments: (courseId: string) =>
    request<{ documents: Array<{ id: string; name: string; storage_provider: string; embedding_status: string; chunk_count: number; created_at: string }> }>(
      `/api/courses/${courseId}/documents`,
    ),
  uploadDocumentText: async (courseId: string, name: string, textContent: string) => {
    const form = new FormData();
    form.append('name', name);
    form.append('textContent', textContent);
    return request<{ id: string }>(`/api/courses/${courseId}/documents`, { method: 'POST', body: form });
  },
  ingestDocumentChunks: (docId: string, chunks: Array<{ content: string; pageLabel?: string }>) =>
    request<{ ok: boolean; indexedChunks: number }>(`/api/documents/${docId}/ingest`, {
      method: 'POST',
      body: JSON.stringify({ chunks }),
    }),
  deleteDocument: (docId: string) => request<{ ok: boolean }>(`/api/documents/${docId}`, { method: 'DELETE' }),

  // RAG Chat
  listSessions: (courseId: string) =>
    request<{ sessions: Array<{ id: string; title: string; updated_at: string }> }>(`/api/courses/${courseId}/sessions`),
  listMessages: (sessionId: string) =>
    request<{ messages: Array<{ id: string; sender_type: 'user' | 'assistant'; content: string; citations_json: string | null; confidence_score: number | null }> }>(
      `/api/sessions/${sessionId}/messages`,
    ),
  sendChat: (courseId: string, payload: { sessionId?: string; message: string; socraticOverride?: boolean }) =>
    request<{ sessionId: string; messageId: string; reply: string; citations: RagCitation[]; confidenceScore: number; autoIssueCode: string | null }>(
      `/api/courses/${courseId}/chat`,
      { method: 'POST', body: JSON.stringify(payload) },
    ),

  // Issues & 1-Click AI Polish
  listIssues: (params?: { courseId?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (params?.courseId) qs.set('courseId', params.courseId);
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ issues: IssueItem[] }>(`/api/issues${suffix}`);
  },
  createIssue: (payload: { courseId: string; title: string; contextBody: string; source?: 'student_flag' | 'teacher_issue' }) =>
    request<{ id: string; code: string }>('/api/issues', { method: 'POST', body: JSON.stringify(payload) }),
  polishAndResolveIssue: (issueId: string, draftAnswer: string, indexToRag = true) =>
    request<{ ok: boolean; polishedAnswer: string; isIndexedToRag: boolean }>(`/api/issues/${issueId}/polish`, {
      method: 'POST',
      body: JSON.stringify({ draftAnswer, indexToRag }),
    }),

  // Campus OS: Attendance, Leaves, Quizzes, Reports
  listAttendance: (courseId?: string) =>
    request<{ records: AttendanceRecord[] }>(`/api/attendance${courseId ? `?courseId=${encodeURIComponent(courseId)}` : ''}`),
  markAttendance: (payload: { courseId: string; date: string; entries: Array<{ studentId: string; status: 'present' | 'absent' | 'late' | 'excused'; note?: string }> }) =>
    request<{ ok: boolean; count: number }>('/api/attendance', { method: 'POST', body: JSON.stringify(payload) }),
  listLeaves: () => request<{ leaves: LeaveItem[] }>('/api/leaves'),
  applyLeave: (payload: { fromDate: string; toDate: string; leaveType: 'medical' | 'personal' | 'academic'; reason: string }) =>
    request<{ id: string }>('/api/leaves', { method: 'POST', body: JSON.stringify(payload) }),
  reviewLeave: (id: string, status: 'approved' | 'rejected', reviewNote?: string) =>
    request<{ ok: boolean }>(`/api/leaves/${id}`, { method: 'PATCH', body: JSON.stringify({ status, reviewNote }) }),
  listQuizzes: (courseId: string) => request<{ quizzes: QuizItem[] }>(`/api/courses/${courseId}/quizzes`),
  generateQuiz: (courseId: string, title: string, count = 5) =>
    request<{ id: string; title: string; questionsJson: string }>(`/api/courses/${courseId}/quizzes/generate`, {
      method: 'POST',
      body: JSON.stringify({ title, count }),
    }),
  submitQuizAttempt: (quizId: string, answers: number[], score: number, total: number) =>
    request<{ id: string }>(`/api/quizzes/${quizId}/attempt`, { method: 'POST', body: JSON.stringify({ answers, score, total }) }),
  getReportsOverview: () =>
    request<{
      overview: {
        totalCourses: number;
        totalDocuments: number;
        openIssues: number;
        pendingLeaves: number;
        attendancePercentage: number;
        quizAttempts: number;
        quizAveragePercentage: number;
      };
    }>('/api/reports/overview'),
  listNotifications: () =>
    request<{ notifications: Array<{ id: string; title: string; body: string; is_read: number; created_at: string }> }>('/api/notifications'),
};
