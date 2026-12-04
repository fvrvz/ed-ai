import type { Env } from '../types';

function paypalBaseUrl(env: Env): string {
  return env.PAYPAL_ENV === 'live'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';
}

async function getPayPalAccessToken(env: Env): Promise<string> {
  if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_CLIENT_SECRET) {
    throw new Error('PayPal is not configured on this server. Please use UPI or contact support.');
  }
  const auth = btoa(`${env.PAYPAL_CLIENT_ID}:${env.PAYPAL_CLIENT_SECRET}`);
  const res = await fetch(`${paypalBaseUrl(env)}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  if (!res.ok) {
    throw new Error('Failed to authenticate with PayPal.');
  }
  const json = (await res.json()) as { access_token?: string };
  if (!json.access_token) {
    throw new Error('PayPal did not return an access token.');
  }
  return json.access_token;
}

export const EDAI_PLAN_PRICES_USD: Record<string, number> = {
  starter_yearly: 199,
  campus_yearly: 499,
  enterprise_yearly: 1299,
};

export async function createEdaiPayPalOrder(params: {
  env: Env;
  origin: string;
  planId: string;
  clientId: string;
}): Promise<{ orderId: string; approveUrl: string; amountUsd: number }> {
  const planId = EDAI_PLAN_PRICES_USD[params.planId] ? params.planId : 'campus_yearly';
  const amountUsd = EDAI_PLAN_PRICES_USD[planId];
  const token = await getPayPalAccessToken(params.env);

  const res = await fetch(`${paypalBaseUrl(params.env)}/v2/checkout/orders`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [
        {
          custom_id: `${params.clientId}:${planId}`,
          description: `EdAI ${planId} (1 Year)`,
          amount: {
            currency_code: 'USD',
            value: amountUsd.toFixed(2),
          },
        },
      ],
      application_context: {
        return_url: `${params.origin}/api/billing/paypal/return?plan=${planId}&clientId=${params.clientId}`,
        cancel_url: `${params.origin}/api/billing/paypal/cancel`,
      },
    }),
  });

  if (!res.ok) {
    throw new Error('Could not create PayPal checkout order.');
  }
  const data = (await res.json()) as {
    id?: string;
    links?: Array<{ rel?: string; href?: string }>;
  };
  const approveUrl = data.links?.find((l) => l.rel === 'approve')?.href;
  if (!data.id || !approveUrl) {
    throw new Error('PayPal did not return an approval link.');
  }
  return { orderId: data.id, approveUrl, amountUsd };
}

export async function captureEdaiPayPalOrder(params: {
  env: Env;
  orderId: string;
}): Promise<{ captured: boolean; status: string; orderId: string }> {
  const token = await getPayPalAccessToken(params.env);
  const res = await fetch(`${paypalBaseUrl(params.env)}/v2/checkout/orders/${encodeURIComponent(params.orderId)}/capture`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });
  if (!res.ok) {
    throw new Error('Failed to capture PayPal order.');
  }
  const data = (await res.json()) as { id?: string; status?: string };
  return {
    captured: data.status === 'COMPLETED',
    status: data.status || 'UNKNOWN',
    orderId: data.id || params.orderId,
  };
}
