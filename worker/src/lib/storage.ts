import type { Env } from '../types';

const encoder = new TextEncoder();

async function sha256Hex(data: ArrayBuffer | string): Promise<string> {
  const buf = typeof data === 'string' ? encoder.encode(data) : data;
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function hmacRaw(key: BufferSource, msg: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(msg));
}

async function signTigrisRequest(
  method: 'PUT' | 'GET' | 'DELETE',
  key: string,
  env: Env,
  body?: ArrayBuffer,
  contentType?: string,
): Promise<Response> {
  if (!env.TIGRIS_ACCESS_KEY_ID || !env.TIGRIS_SECRET_ACCESS_KEY) {
    throw new Error('Tigris credentials (TIGRIS_ACCESS_KEY_ID / TIGRIS_SECRET_ACCESS_KEY) are not configured.');
  }

  const endpoint = env.TIGRIS_ENDPOINT.replace(/\/$/, '');
  const url = new URL(`${endpoint}/${env.TIGRIS_BUCKET}/${key}`);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = env.TIGRIS_REGION || 'auto';
  const payloadHash = await sha256Hex(body ?? '');

  const headers: Record<string, string> = {
    host: url.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (contentType) {
    headers['content-type'] = contentType;
  }

  const sortedKeys = Object.keys(headers).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headers[k]}\n`).join('');
  const signedHeaders = sortedKeys.join(';');
  const canonicalRequest = [method, url.pathname, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');

  const scope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, await sha256Hex(canonicalRequest)].join('\n');

  const kDate = await hmacRaw(encoder.encode(`AWS4${env.TIGRIS_SECRET_ACCESS_KEY}`) as BufferSource, dateStamp);
  const kRegion = await hmacRaw(kDate, region);
  const kService = await hmacRaw(kRegion, 's3');
  const kSigning = await hmacRaw(kService, 'aws4_request');
  const signature = [...new Uint8Array(await hmacRaw(kSigning, stringToSign))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  headers['Authorization'] = `AWS4-HMAC-SHA256 Credential=${env.TIGRIS_ACCESS_KEY_ID}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return fetch(url.toString(), {
    method,
    headers,
    body: body ?? undefined,
  });
}

/** Upload an object to configured storage provider ('tigris' or 'r2'). */
export async function putStorageObject(
  env: Env,
  key: string,
  body: ArrayBuffer,
  contentType: string,
): Promise<{ provider: 'tigris' | 'r2'; key: string }> {
  const provider = env.STORAGE_PROVIDER === 'r2' ? 'r2' : 'tigris';

  if (provider === 'r2') {
    if (!env.DOCS_BUCKET) throw new Error('R2 binding DOCS_BUCKET is not configured.');
    await env.DOCS_BUCKET.put(key, body, { httpMetadata: { contentType } });
    return { provider: 'r2', key };
  }

  const res = await signTigrisRequest('PUT', key, env, body, contentType);
  if (!res.ok) {
    throw new Error(`Tigris upload failed (${res.status}): ${await res.text()}`);
  }
  return { provider: 'tigris', key };
}

/** Fetch an object from configured storage provider ('tigris' or 'r2'). */
export async function getStorageObject(
  env: Env,
  provider: string,
  key: string,
): Promise<{ body: ReadableStream | ArrayBuffer; contentType: string } | null> {
  if (provider === 'r2') {
    if (!env.DOCS_BUCKET) throw new Error('R2 binding DOCS_BUCKET is not configured.');
    const obj = await env.DOCS_BUCKET.get(key);
    if (!obj) return null;
    return {
      body: obj.body,
      contentType: obj.httpMetadata?.contentType ?? 'application/octet-stream',
    };
  }

  const res = await signTigrisRequest('GET', key, env);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Tigris download failed (${res.status})`);
  return {
    body: await res.arrayBuffer(),
    contentType: res.headers.get('content-type') ?? 'application/octet-stream',
  };
}

/** Delete an object from configured storage provider ('tigris' or 'r2'). */
export async function deleteStorageObject(env: Env, provider: string, key: string): Promise<void> {
  if (provider === 'r2') {
    if (!env.DOCS_BUCKET) return;
    await env.DOCS_BUCKET.delete(key);
    return;
  }
  await signTigrisRequest('DELETE', key, env);
}
