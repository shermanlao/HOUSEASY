import { createHash } from 'crypto';
import {
  getClientIp,
  sanitizePublicPath,
  truncate,
} from '@/lib/visitor-request';
import { classifyVisitorBot } from '@/lib/visitor-bot';
import { parseUtmFromSearch } from '@/lib/visitor-source';

const MAX_REFERRER = 500;
const MAX_USER_AGENT = 400;

export const VISIT_IDLE_MS = 30 * 60 * 1000;

export type VisitorIngestPayload = {
  app: 'search' | 'rental';
  path: string;
  search?: string | null;
  referrer?: string | null;
  userAgent?: string | null;
  ip?: string | null;
  /** Houseasy Tester / internal checks — stamped into stored UA for monitor exclusion. */
  houseasyInternalVisit?: boolean;
};

export const HOUSEASY_INTERNAL_UA_STAMP = 'Houseasy-Internal/1';
/** Space + stamp — reserved when truncating so the full marker survives ingest. */
export const HOUSEASY_INTERNAL_UA_SUFFIX = ` ${HOUSEASY_INTERNAL_UA_STAMP}`;

export { getClientIp, sanitizePublicPath, truncate };

/** Privacy-conscious: salted SHA-256 truncated — not reversible without the salt. */
export function hashIp(ip: string | null | undefined): string | null {
  if (!ip || ip === 'unknown') return null;
  const salt = process.env.VISITOR_IP_SALT || process.env.JWT_SECRET || 'visitor-ip-salt';
  return createHash('sha256').update(`${salt}:${ip}`).digest('hex').slice(0, 16);
}

/** @deprecated Use classifyVisitorBot — kept for tests/callers expecting boolean bots. */
export function isBotUserAgent(userAgent: string | null | undefined): boolean {
  return classifyVisitorBot(userAgent) !== null;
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

export type DeviceFilterBucket = 'mobile' | 'desktop';

export function deviceHintMatchesFilter(
  deviceHint: string | null | undefined,
  filter: DeviceFilterBucket,
): boolean {
  if (!deviceHint) return filter === 'desktop';
  if (filter === 'mobile') {
    return /Mobile|Tablet/.test(deviceHint);
  }
  return /Desktop/.test(deviceHint);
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

export function hktRangeStartUtc(days: 1 | 7 | 30, now = new Date()): Date {
  const todayStart = hktDayStartUtc(now);
  if (days === 1) return todayStart;
  return new Date(todayStart.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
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

  const rawUserAgent = payload.userAgent?.trim() || null;
  let userAgent: string | null;
  if (payload.houseasyInternalVisit) {
    const maxBase = MAX_USER_AGENT - HOUSEASY_INTERNAL_UA_SUFFIX.length;
    const base = rawUserAgent ? truncate(rawUserAgent, maxBase) : null;
    userAgent = base ? `${base}${HOUSEASY_INTERNAL_UA_SUFFIX}` : HOUSEASY_INTERNAL_UA_STAMP;
  } else {
    userAgent = rawUserAgent ? truncate(rawUserAgent, MAX_USER_AGENT) : null;
  }
  const referrer = payload.referrer ? truncate(payload.referrer, MAX_REFERRER) : null;
  const ipHash = hashIp(payload.ip);
  const botKind = classifyVisitorBot(userAgent);
  const isBot = botKind !== null;
  const utm = parseUtmFromSearch(payload.search);

  return {
    app: payload.app,
    path,
    referrer,
    userAgent,
    deviceHint: deviceHintFromUserAgent(userAgent),
    ipHash,
    isBot,
    botKind,
    utmSource: utm.utmSource ?? null,
    utmMedium: utm.utmMedium ?? null,
    utmCampaign: utm.utmCampaign ?? null,
  };
}