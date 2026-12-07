import type { JwtPayload } from './types';
import { constantTimeEqualHex } from './security';

const ALGORITHM = { name: 'HMAC', hash: 'SHA-256' };

// Dummy valid PBKDF2-SHA256 hash used when username is not found to eliminate timing-based username enumeration
export const DUMMY_PASSWORD_HASH =
  'pbkdf2:00112233445566778899aabbccddeeff:0000000000000000000000000000000000000000000000000000000000000000';

async function getKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  return crypto.subtle.importKey('raw', enc.encode(secret), ALGORITHM, false, ['sign', 'verify']);
}

function bytesToB64url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

function b64urlToBytes(str: string): Uint8Array {
  let s = str.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const binary = atob(s);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function b64url(data: string): string {
  return bytesToB64url(new TextEncoder().encode(data));
}

function decodeB64url(str: string): string {
  return new TextDecoder().decode(b64urlToBytes(str));
}

export async function signScopedJwt(
  payload: Record<string, unknown>,
  secret: string,
  ttlSeconds = 60 * 60 * 8
): Promise<string> {
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const body = b64url(JSON.stringify({ ...payload, exp }));
  const key = await getKey(secret);
  const sig = await crypto.subtle.sign(ALGORITHM, key, new TextEncoder().encode(`${header}.${body}`));
  const sigB64 = bytesToB64url(new Uint8Array(sig));
  return `${header}.${body}.${sigB64}`;
}

export async function verifyScopedJwt<T extends { exp?: unknown }>(token: string, secret: string): Promise<T | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sigStr] = parts;
    const key = await getKey(secret);
    const sigBuf = b64urlToBytes(sigStr);
    const valid = await crypto.subtle.verify(ALGORITHM, key, sigBuf, new TextEncoder().encode(`${header}.${body}`));
    if (!valid) return null;
    const payload: T = JSON.parse(decodeB64url(body));
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function signJwt(payload: Omit<JwtPayload, 'exp'>, secret: string): Promise<string> {
  return signScopedJwt(payload, secret, 60 * 60 * 8);
}

export async function verifyJwt(token: string, secret: string): Promise<JwtPayload | null> {
  const payload = await verifyScopedJwt<JwtPayload>(token, secret);
  if (!payload || typeof payload.sub !== 'number' || typeof payload.username !== 'string') {
    return null;
  }
  return payload;
}

// PBKDF2-SHA256 password hashing (bcrypt not available in Workers)
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100_000 },
    key, 256
  );
  const saltHex = Array.from(salt).map(b => b.toString(16).padStart(2, '0')).join('');
  const hashHex = Array.from(new Uint8Array(bits)).map(b => b.toString(16).padStart(2, '0')).join('');
  return `pbkdf2:${saltHex}:${hashHex}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split(':');
  if (parts.length !== 3 || parts[0] !== 'pbkdf2') return false;
  const salt = Uint8Array.from(parts[1].match(/.{2}/g)!.map(b => parseInt(b, 16)));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100_000 },
    key, 256
  );
  const hashHex = Array.from(new Uint8Array(bits)).map(b => b.toString(16).padStart(2, '0')).join('');
  return constantTimeEqualHex(hashHex, parts[2]);
}
