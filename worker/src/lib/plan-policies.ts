export type EdaiPlanId = 'trial' | 'starter_yearly' | 'campus_yearly' | 'enterprise_yearly';

export interface EdaiPlanPolicy {
  id: EdaiPlanId;
  label: string;
  maxStudents: number | null;
  maxTeachers: number | null;
  maxCourses: number | null;
  bulkCsvImport: boolean;
  auditLogs: boolean;
  customAiProvider: boolean;
  multiCampus: boolean;
}

export const EDAI_PLAN_POLICIES: Record<EdaiPlanId, EdaiPlanPolicy> = {
  trial: {
    id: 'trial',
    label: 'Free Trial',
    maxStudents: 50,
    maxTeachers: 5,
    maxCourses: 5,
    bulkCsvImport: false,
    auditLogs: false,
    customAiProvider: false,
    multiCampus: false,
  },
  starter_yearly: {
    id: 'starter_yearly',
    label: 'Starter Yearly',
    maxStudents: 150,
    maxTeachers: 15,
    maxCourses: 25,
    bulkCsvImport: true,
    auditLogs: false,
    customAiProvider: false,
    multiCampus: false,
  },
  campus_yearly: {
    id: 'campus_yearly',
    label: 'Campus Yearly',
    maxStudents: 500,
    maxTeachers: null,
    maxCourses: null,
    bulkCsvImport: true,
    auditLogs: true,
    customAiProvider: false,
    multiCampus: false,
  },
  enterprise_yearly: {
    id: 'enterprise_yearly',
    label: 'Institution Enterprise',
    maxStudents: null,
    maxTeachers: null,
    maxCourses: null,
    bulkCsvImport: true,
    auditLogs: true,
    customAiProvider: true,
    multiCampus: true,
  },
};

export function getPlanPolicy(plan: string | null | undefined): EdaiPlanPolicy {
  const key = (plan || 'trial') as EdaiPlanId;
  return EDAI_PLAN_POLICIES[key] ?? EDAI_PLAN_POLICIES.trial;
}
