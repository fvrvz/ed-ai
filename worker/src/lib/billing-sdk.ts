export type EdaiBillingEventType =
  | 'payment.completed'
  | 'payment.rejected'
  | 'subscription.renewed'
  | 'subscription.updated'
  | 'subscription.expired'
  | 'subscription.expiring_soon';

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

const DEFAULT_PAY_APP_URL = 'https://billing.byfaraaz.com';
const DEFAULT_PAY_API_URL = 'https://pay-api.codefaraaz.workers.dev';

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
