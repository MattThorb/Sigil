/**
 * Guards every /api/* route.
 * Cloudflare Access sits in front of the site and adds a signed token (JWT) to each request.
 * Here we check that token's signature, audience, expiry and email, so the API stays locked
 * even if Access were ever switched off by mistake.
 */
import { json, type Env } from '../../server/env';

interface Jwk extends JsonWebKey { kid: string }
let certCache: { team: string; keys: Jwk[]; fetchedAt: number } | null = null;

function b64urlToBytes(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function decodePart<T>(s: string): T {
  return JSON.parse(new TextDecoder().decode(b64urlToBytes(s))) as T;
}

async function getKeys(team: string, forceRefresh = false): Promise<Jwk[]> {
  const fresh = certCache && certCache.team === team && Date.now() - certCache.fetchedAt < 3600_000;
  if (fresh && !forceRefresh) return certCache!.keys;
  const res = await fetch(`https://${team}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error(`certs ${res.status}`);
  const body = (await res.json()) as { keys: Jwk[] };
  certCache = { team, keys: body.keys, fetchedAt: Date.now() };
  return body.keys;
}

function readToken(request: Request): string | null {
  const header = request.headers.get('cf-access-jwt-assertion');
  if (header) return header;
  const cookie = request.headers.get('cookie') ?? '';
  const m = cookie.match(/(?:^|;\s*)CF_Authorization=([^;]+)/);
  return m ? m[1] : null;
}

async function verify(token: string, env: Env): Promise<string | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [h, p, sig] = parts;
  const header = decodePart<{ kid?: string; alg?: string }>(h);
  const payload = decodePart<{ aud?: string | string[]; exp?: number; iss?: string; email?: string }>(p);
  if (header.alg !== 'RS256' || !header.kid) return null;

  const team = env.ACCESS_TEAM_DOMAIN.replace(/^https?:\/\//, '').replace(/\/$/, '');
  let keys = await getKeys(team);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    keys = await getKeys(team, true);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) return null;

  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlToBytes(sig), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) return null;

  const auds = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!auds.includes(env.ACCESS_AUD)) return null;
  if (!payload.exp || payload.exp * 1000 < Date.now()) return null;
  if (payload.iss !== `https://${team}`) return null;
  return payload.email?.toLowerCase() ?? null;
}

export const onRequest: PagesFunction<Env> = async (ctx) => {
  const { env, request } = ctx;
  if (env.DEV_BYPASS === '1') return ctx.next();

  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) {
    return json({ error: 'access_not_configured' }, 503);
  }
  const token = readToken(request);
  if (!token) return json({ error: 'unauthenticated' }, 401);

  try {
    const email = await verify(token, env);
    if (!email) return json({ error: 'unauthenticated' }, 401);
    if (email !== env.ALLOWED_EMAIL.toLowerCase()) return json({ error: 'forbidden' }, 403);
  } catch {
    return json({ error: 'auth_check_failed' }, 502);
  }
  return ctx.next();
};
