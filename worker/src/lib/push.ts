import { inArray } from 'drizzle-orm';
import { expoPushTokens, getDb } from '../db';

export async function sendExpoPush(
  d1: D1Database,
  userIds: string[],
  payload: { title: string; body: string; data?: Record<string, unknown> },
): Promise<void> {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  if (uniqueIds.length === 0) return;

  const db = getDb(d1);
  const results = await db
    .select({ token: expoPushTokens.token })
    .from(expoPushTokens)
    .where(inArray(expoPushTokens.userId, uniqueIds))
    .all();

  if (results.length === 0) return;

  const messages = results.map((r) => ({
    to: r.token,
    sound: 'default',
    channelId: 'edai_alerts',
    priority: 'high',
    title: payload.title,
    body: payload.body,
    data: payload.data ?? {},
  }));

  try {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(messages),
    });
    if (res.ok) {
      const json = (await res.json().catch(() => null)) as {
        data?: Array<{ status?: string; details?: { error?: string } }>;
      } | null;
      if (Array.isArray(json?.data)) {
        const invalidTokens = results
          .filter((_, idx) => json.data?.[idx]?.details?.error === 'DeviceNotRegistered')
          .map((r) => r.token);
        if (invalidTokens.length > 0) {
          await db.delete(expoPushTokens).where(inArray(expoPushTokens.token, invalidTokens));
        }
      }
    }
  } catch (err) {
    console.warn('Expo push failed:', err instanceof Error ? err.message : err);
  }
}
