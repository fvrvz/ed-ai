export async function sendExpoPush(
  db: D1Database,
  userIds: string[],
  payload: { title: string; body: string; data?: Record<string, unknown> },
): Promise<void> {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  if (uniqueIds.length === 0) return;

  const placeholders = uniqueIds.map(() => '?').join(',');
  const { results } = await db
    .prepare(`SELECT token FROM expo_push_tokens WHERE user_id IN (${placeholders})`)
    .bind(...uniqueIds)
    .all<{ token: string }>();

  if (results.length === 0) return;

  const messages = results.map((r) => ({
    to: r.token,
    sound: 'default',
    title: payload.title,
    body: payload.body,
    data: payload.data ?? {},
  }));

  try {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(messages),
    });
  } catch (err) {
    console.warn('Expo push failed:', err instanceof Error ? err.message : err);
  }
}
