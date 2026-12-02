import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import type { PlayerIdentity } from '../shared/brProtocol.ts';

const VALID_OUTFITS = new Set(['grove_classic', 'coastal_aloha', 'street_overshirt']);

// Read signing secret from environment; fall back to ephemeral CSPRNG secret per boot.
const SESSION_SECRET: Buffer = process.env.SESSION_SECRET
  ? crypto.createHash('sha256').update(process.env.SESSION_SECRET).digest()
  : crypto.randomBytes(32);

interface FirebasePublicConfig {
  projectId?: string;
}

function loadFirebaseProjectId(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as FirebasePublicConfig;
    return typeof parsed.projectId === 'string' && parsed.projectId ? parsed.projectId : null;
  } catch {
    return null;
  }
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();

export interface SessionTokenPayload {
  playerId: string;
  callsign: string;
  outfit: 'grove_classic' | 'coastal_aloha' | 'street_overshirt';
  authProvider: 'guest' | 'firebase';
  uid?: string;
  iat: number;
  exp: number;
}

export function sanitizeCallsign(raw: unknown): string {
  if (typeof raw !== 'string') return 'Operator';
  const cleaned = raw.replace(/[^a-zA-Z0-9_\- ]/g, '').trim().slice(0, 20);
  return cleaned.length >= 2 ? cleaned : 'Operator';
}

export function sanitizeOutfit(
  raw: unknown
): 'grove_classic' | 'coastal_aloha' | 'street_overshirt' {
  if (typeof raw === 'string' && VALID_OUTFITS.has(raw)) {
    return raw as 'grove_classic' | 'coastal_aloha' | 'street_overshirt';
  }
  return 'grove_classic';
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf-8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  return Buffer.from(padded, 'base64');
}

export function issueSessionToken(identity: PlayerIdentity, ttlSec = 60 * 60 * 12): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: SessionTokenPayload = {
    playerId: identity.playerId,
    callsign: sanitizeCallsign(identity.callsign),
    outfit: sanitizeOutfit(identity.outfit),
    authProvider: identity.authProvider,
    uid: identity.uid,
    iat: nowSec,
    exp: nowSec + ttlSec,
  };
  const headerB64 = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'NEXTCITY' }));
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${headerB64}.${payloadB64}`;
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(signingInput).digest();
  return `${signingInput}.${base64UrlEncode(sig)}`;
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return null;

  const signingInput = `${headerB64}.${payloadB64}`;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(signingInput).digest();
  let actualSig: Buffer;
  try {
    actualSig = base64UrlDecode(sigB64);
  } catch {
    return null;
  }
  if (actualSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(actualSig, expectedSig)) return null;

  try {
    const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf-8')) as SessionTokenPayload;
    if (
      typeof payload.playerId !== 'string' ||
      !payload.playerId ||
      typeof payload.exp !== 'number' ||
      payload.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return {
      ...payload,
      callsign: sanitizeCallsign(payload.callsign),
      outfit: sanitizeOutfit(payload.outfit),
    };
  } catch {
    return null;
  }
}

interface CachedCerts {
  certs: Record<string, string>;
  expiresAtMs: number;
}

let cachedFirebaseCerts: CachedCerts | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (cachedFirebaseCerts && cachedFirebaseCerts.expiresAtMs > Date.now()) {
    return cachedFirebaseCerts.certs;
  }
  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) {
    throw new Error(`Unable to fetch Firebase public keys (${res.status})`);
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  const certs = (await res.json()) as Record<string, string>;
  cachedFirebaseCerts = {
    certs,
    expiresAtMs: Date.now() + Math.max(60, maxAgeSec) * 1000,
  };
  return certs;
}

export async function verifyFirebaseIdToken(
  idToken: string
): Promise<{ uid: string; email?: string; name?: string } | null> {
  if (!FIREBASE_PROJECT_ID || typeof idToken !== 'string') return null;
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  try {
    const header = JSON.parse(base64UrlDecode(headerB64).toString('utf-8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;

    const certs = await getFirebasePublicCerts();
    const pem = certs[header.kid];
    if (!pem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    const validSig = verifier.verify(pem, base64UrlDecode(sigB64));
    if (!validSig) return null;

    const claims = JSON.parse(base64UrlDecode(payloadB64).toString('utf-8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      name?: string;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      claims.aud !== FIREBASE_PROJECT_ID ||
      claims.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
      typeof claims.sub !== 'string' ||
      !claims.sub ||
      typeof claims.exp !== 'number' ||
      claims.exp <= nowSec
    ) {
      return null;
    }
    return { uid: claims.sub, email: claims.email, name: claims.name };
  } catch {
    return null;
  }
}

// Single-use short-lived WebSocket connection tickets so Bearer tokens are never sent in URL query strings
interface WsTicketRecord {
  session: SessionTokenPayload;
  expiresAtMs: number;
}
const wsTickets = new Map<string, WsTicketRecord>();

export function createWsTicket(session: SessionTokenPayload): string {
  const now = Date.now();
  for (const [k, rec] of wsTickets.entries()) {
    if (rec.expiresAtMs <= now) wsTickets.delete(k);
  }
  const ticket = crypto.randomBytes(24).toString('hex');
  wsTickets.set(ticket, { session, expiresAtMs: now + 30_000 });
  return ticket;
}

export function consumeWsTicket(ticket: string): SessionTokenPayload | null {
  const rec = wsTickets.get(ticket);
  if (!rec) return null;
  wsTickets.delete(ticket);
  if (rec.expiresAtMs <= Date.now()) return null;
  return rec.session;
}

// Sliding-window rate limiter for HTTP routes and WebSocket sockets
export class SlidingWindowRateLimiter {
  private buckets = new Map<string, number[]>();
  private readonly maxEvents: number;
  private readonly windowMs: number;

  constructor(maxEvents: number, windowMs: number) {
    this.maxEvents = maxEvents;
    this.windowMs = windowMs;
  }

  public allow(key: string): boolean {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const arr = this.buckets.get(key) ?? [];
    while (arr.length > 0 && arr[0] <= cutoff) {
      arr.shift();
    }
    if (arr.length >= this.maxEvents) {
      this.buckets.set(key, arr);
      return false;
    }
    arr.push(now);
    this.buckets.set(key, arr);
    return true;
  }

  public prune(): void {
    const cutoff = Date.now() - this.windowMs;
    for (const [k, arr] of this.buckets.entries()) {
      while (arr.length > 0 && arr[0] <= cutoff) {
        arr.shift();
      }
      if (arr.length === 0) this.buckets.delete(k);
    }
  }
}

export interface AuthenticatedRequest extends Request {
  playerSession?: SessionTokenPayload;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }
  req.playerSession = session;
  next();
}

export function createIpRateLimitMiddleware(limiter: SlidingWindowRateLimiter) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!limiter.allow(ip)) {
      res.status(429).json({ error: 'Rate limit exceeded. Slow down and retry.' });
      return;
    }
    next();
  };
}
