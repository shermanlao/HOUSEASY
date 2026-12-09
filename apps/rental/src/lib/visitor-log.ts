import { createHash } from 'crypto';
import {
  getClientIp,
  sanitizePublicPath,
  truncate,
} from '@/lib/visitor-request';

const BOT_UA =
  /bot|crawler|spider|slurp|facebookexternalhit|whatsapp|telegram|preview|headless|lighthouse|pagespeed|bingpreview|googlebot|bingbot|yandex|baiduspider|duckduckbot|semrush|ahrefs|petalbot/i;

const MAX_REFERRER = 500;
const MAX_USER_AGENT = 400;

export type VisitorIngestPayload = {
  app: 'search' | 'rental';
  path: string;
  referrer?: string | null;
  userAgent?: string | null;
  ip?: string | null;
};

export { getClientIp, sanitizePublicPath, truncate };

/** Privacy-conscious: salted SHA-256 truncated — not reversible without the salt. */
export function hashIp(ip: string | null | undefined): string | null {
  if (!ip || ip === 'unknown') return null;
  const salt = process.env.VISITOR_IP_SALT || process.env.JWT_SECRET || 'visitor-ip-salt';
  return createHash('sha256').update(`${salt}:${ip}`).digest('hex').slice(0, 16);
}

export function isBotUserAgent(userAgent: string | null | undefined): boolean {
  if (!userAgent) return false;
  return BOT_UA.test(userAgent);
}

export function deviceHintFromUserAgent(userAgent: string | null | undefined): string | null {
  if (!userAgent) return null;
  const ua = userAgent.toLowerCase();
  let form = 'Desktop';
  if (/ipad|tablet/.test(ua)) form = 'Tablet';
  else if (/mobi|iphone|android/.test(ua)) form = 'Mobile';

  let browser = 'Other';
  if (ua.includes('edg/')) browser = 'Edge';
  else if (ua.includes('chrome/') && !ua.includes('chromium')) browser = 'Chrome';
  else if (ua.includes('safari/') && !ua.includes('chrome')) browser = 'Safari';
  else if (ua.includes('firefox/')) browser = 'Firefox';

  return `${form} · ${browser}`;
}

/** Start of current calendar day in Asia/Hong_Kong, as UTC Date. */
export function hktDayStartUtc(now = new Date()): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  if (!y || !m || !d) return now;
  return new Date(`${y}-${m}-${d}T00:00:00+08:00`);
}

export function formatHktDateTime(iso: string): string {
  return new Date(iso).toLocaleString('zh-Hant', {
    timeZone: 'Asia/Hong_Kong',
    hour12: false,
  });
}

export function buildVisitRecord(payload: VisitorIngestPayload) {
  const path = sanitizePublicPath(payload.path);
  if (!path) return null;

  const userAgent = payload.userAgent ? truncate(payload.userAgent, MAX_USER_AGENT) : null;
  const referrer = payload.referrer ? truncate(payload.referrer, MAX_REFERRER) : null;
  const ipHash = hashIp(payload.ip);
  const isBot = isBotUserAgent(userAgent);

  return {
    app: payload.app,
    path,
    referrer,
    userAgent,
    deviceHint: deviceHintFromUserAgent(userAgent),
    ipHash,
    isBot,
  };
}