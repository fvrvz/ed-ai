export type UserRole = 'super_admin' | 'admin' | 'teacher' | 'student' | 'parent';

export interface BillingSecretBinding {
  get(): Promise<string>;
}

export interface Env {
  DB: D1Database;
  VECTORIZE: VectorizeIndex;
  AI: Ai;
  EMAIL?: SendEmail;
  EMAIL_FROM?: string;
  DOCS_BUCKET?: R2Bucket;
  STORAGE_PROVIDER: string; // 'tigris' | 'r2'
  TIGRIS_ENDPOINT: string;
  TIGRIS_BUCKET: string;
  TIGRIS_REGION: string;
  TIGRIS_ACCESS_KEY_ID?: string;
  TIGRIS_SECRET_ACCESS_KEY?: string;
  JWT_SECRET: string;
  GROQ_API_KEY?: string;
  DEFAULT_LLM_MODEL: string;
  RAG_CONFIDENCE_THRESHOLD: string;
  PAYPAL_CLIENT_ID?: string;
  PAYPAL_CLIENT_SECRET?: string;
  PAYPAL_ENV?: string;
  UPI_ID?: string;
  UPI_NAME?: string;
  USD_TO_INR_RATE?: string;
  PAY_API_URL?: string;
  PAY_APP_URL?: string;
  BILLING_WEBHOOK_SECRET?: string;
  BILLING_ADMIN_KEY?: string | BillingSecretBinding;
}

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  clientId: string | null;
  firstName: string;
  lastName: string;
  mustResetPassword?: boolean;
}

export interface AppVariables {
  user: AuthUser;
}
