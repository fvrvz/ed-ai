import type { Env } from '../types';

export interface RagCitation {
  chunkId: string;
  documentId: string;
  documentName: string;
  pageLabel: string | null;
  score: number;
  excerpt: string;
}

/** Generate 384-dim embeddings via Cloudflare Workers AI (bge-small-en-v1.5). */
export async function embedTexts(env: Env, texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const result = (await env.AI.run('@cf/baai/bge-small-en-v1.5', {
    text: texts,
  })) as { data: number[][] };
  return result.data;
}

/** Query Vectorize strictly scoped to client_id + course_id metadata. */
export async function searchCourseVectors(
  env: Env,
  query: string,
  clientId: string,
  courseId: string,
  topK = 5,
): Promise<{ matches: Array<{ id: string; score: number }> }> {
  const [queryVector] = await embedTexts(env, [query]);
  const res = await env.VECTORIZE.query(queryVector, {
    topK,
    filter: { client_id: clientId, course_id: courseId },
    returnMetadata: 'none',
  });
  return {
    matches: res.matches.map((m) => ({ id: m.id, score: m.score })),
  };
}

/** Call Groq/Grok-compatible chat completion API strictly server-side. */
export async function callServerLlm(
  env: Env,
  apiKey: string | null | undefined,
  model: string,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  temperature = 0.2,
): Promise<string> {
  const resolvedKey = apiKey || env.GROQ_API_KEY;
  if (!resolvedKey) {
    throw new Error('No LLM API key configured for this institution or platform.');
  }

  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resolvedKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: model || env.DEFAULT_LLM_MODEL,
      messages,
      temperature,
      max_tokens: 1024,
    }),
  });

  if (!res.ok) {
    throw new Error(`LLM inference failed (${res.status}): ${await res.text()}`);
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return json.choices?.[0]?.message?.content?.trim() || '';
}
