import type { Env } from '../types';

export async function sendEdaiEmail(
  env: Env,
  params: {
    to: string;
    subject: string;
    text: string;
    html?: string;
  },
): Promise<boolean> {
  if (!env.EMAIL) return false;
  const fromEmail = env.EMAIL_FROM || 'noreply@edai.byfaraaz.com';
  try {
    await (env.EMAIL as unknown as { send: (msg: Record<string, unknown>) => Promise<unknown> }).send({
      to: params.to,
      from: { email: fromEmail, name: 'EdAI' },
      subject: params.subject,
      text: params.text,
      html: params.html || `<p>${params.text.replace(/\n/g, '<br/>')}</p>`,
    });
    return true;
  } catch (err) {
    console.warn('Email send failed:', err instanceof Error ? err.message : err);
    return false;
  }
}
