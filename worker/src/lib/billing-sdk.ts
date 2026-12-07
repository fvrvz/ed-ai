export type EdaiBillingEventType =
  | 'payment.completed'
  | 'payment.rejected'
  | 'subscription.renewed'
  | 'subscription.updated'
  | 'subscription.expired'
  | 'subscription.expiring_soon'
  | 'plan.updated';

export interface EdaiBillingWebhookPayload {
  event: EdaiBillingEventType;
  appId: string;
  tenantId: string;
  planCode?: string;
  status?: 'active' | 'suspended' | 'expired';
  endsAt?: string | null;
  paymentId?: string;
  invoiceNumber?: string | null;
  timestamp: string;
}

export interface LiveBillingPlan {
  id: string;
  app_id: string;
  plan_code: string;
  name: string;
  price_usd: number;
  price_inr: number | null;
  effective_price_inr?: number;
  duration_days: number;
  features?: string[];
}

export interface SecretBindingLike {
  get(): Promise<string>;
}

const DEFAULT_PAY_APP_URL = 'https://billing.byfaraaz.com';
const DEFAULT_PAY_API_URL = 'https://pay-api.codefaraaz.workers.dev';

export async function readBillingSecret(
  val: string | SecretBindingLike | undefined,
): Promise<string | undefined> {
  if (!val) return undefined;
  if (typeof val === 'string') return val;
  return await val.get();
}

export function getEdaiHostedCheckoutUrl(clientId: string, payAppUrl?: string): string {
  const base = (payAppUrl || DEFAULT_PAY_APP_URL).replace(/\/$/, '');
  return `${base}/pay/edai/${encodeURIComponent(clientId)}`;
}

export async function fetchLiveEdaiPlans(payApiUrl?: string): Promise<{
  plans: LiveBillingPlan[];
  usdToInrRate: number;
}> {
  const base = (payApiUrl || DEFAULT_PAY_API_URL).replace(/\/$/, '');
  const res = await fetch(`${base}/api/plans?appId=edai`);
  if (!res.ok) throw new Error(`Failed to load live plans (${res.status})`);
  return (await res.json()) as { plans: LiveBillingPlan[]; usdToInrRate: number };
}

export class EdaiBillingClient {
  private readonly baseUrl: string;
  private readonly adminKey?: string;

  constructor(options: { baseUrl?: string; adminKey?: string } = {}) {
    this.baseUrl = (options.baseUrl || DEFAULT_PAY_API_URL).replace(/\/$/, '');
    this.adminKey = options.adminKey;
  }

  private async json<T>(path: string, init?: RequestInit, requireAdmin = false): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(init?.headers as Record<string, string> | undefined),
    };
    if (requireAdmin) {
      if (!this.adminKey) throw new Error('BILLING_ADMIN_KEY is not configured');
      headers['X-Admin-Key'] = this.adminKey;
    }
    const res = await fetch(`${this.baseUrl}${path}`, { ...init, headers });
    const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
    if (!res.ok) throw new Error(data.error || `Billing API failed (${res.status})`);
    return data;
  }

  createPayPalCheckout(payload: {
    tenantId: string;
    planCode: string;
    redirectUrl?: string;
  }): Promise<{ orderId: string; approveUrl: string; amountUsd: number; durationDays: number }> {
    return this.json('/api/checkout/paypal/create', {
      method: 'POST',
      body: JSON.stringify({ appId: 'edai', ...payload }),
    });
  }

  capturePayPalOrder(orderId: string): Promise<{ ok: boolean; status: string; invoiceNumber?: string }> {
    return this.json('/api/checkout/paypal/capture', {
      method: 'POST',
      body: JSON.stringify({ orderId }),
    });
  }

  createUpiIntent(payload: {
    tenantId: string;
    planCode: string;
  }): Promise<{
    configured: boolean;
    referenceId: string;
    upiId: string;
    upiName: string;
    amountUsd: number;
    amountInr: number;
    upiUri: string;
  }> {
    return this.json('/api/checkout/upi/intent', {
      method: 'POST',
      body: JSON.stringify({ appId: 'edai', ...payload }),
    });
  }

  submitUpiUtr(referenceId: string, utrNumber: string): Promise<{ ok: boolean; message: string }> {
    return this.json('/api/checkout/upi/submit-utr', {
      method: 'POST',
      body: JSON.stringify({ referenceId, utrNumber }),
    });
  }

  adminRenewSubscription(payload: {
    tenantId: string;
    planCode: string;
    durationDays?: number;
    amountUsd?: number;
    notes?: string;
    status?: 'active' | 'suspended';
  }): Promise<{ ok: boolean; endsAt: string | null }> {
    return this.json(
      '/api/admin/subscriptions/renew',
      { method: 'POST', body: JSON.stringify({ appId: 'edai', ...payload }) },
      true,
    );
  }
}

export async function verifyBillingWebhookSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  secret: string,
): Promise<boolean> {
  if (!signatureHeader || !secret) return false;
  const normalized = signatureHeader.startsWith('sha256=')
    ? signatureHeader.slice('sha256='.length).trim().toLowerCase()
    : signatureHeader.trim().toLowerCase();
  if (!normalized) return false;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(rawBody));
  const expected = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  if (normalized.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < normalized.length; i++) {
    diff |= normalized.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}
