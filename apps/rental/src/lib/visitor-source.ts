/** Traffic channel labels (Traditional Chinese, admin UI). */
export type VisitorChannel =
  | 'direct'
  | 'search_engine'
  | 'social'
  | 'whatsapp_telegram'
  | 'other_site';

export const CHANNEL_LABELS: Record<VisitorChannel, string> = {
  direct: 'Direct',
  search_engine: '搜尋器',
  social: '社交',
  whatsapp_telegram: 'WhatsApp / Telegram',
  other_site: '其他網站',
};

const INTERNAL_HOSTS = new Set([
  'houseasy.io',
  'www.houseasy.io',
  'localhost',
  '127.0.0.1',
]);

function parseHost(url: string): string | null {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host.startsWith('www.') ? host.slice(4) : host;
  } catch {
    return null;
  }
}

export function isInternalReferrer(referrer: string | null | undefined): boolean {
  if (!referrer) return false;
  const host = parseHost(referrer);
  if (!host) return false;
  if (INTERNAL_HOSTS.has(host)) return true;
  return host.endsWith('.houseasy.io');
}

type Utm = {
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
};

function normalizeUtmPart(value: string | null | undefined): string | null {
  if (!value) return null;
  const t = value.trim();
  return t.length ? t.slice(0, 120) : null;
}

/** Parse `?utm_*` from a search string or full URL. */
export function parseUtmFromSearch(search: string | null | undefined): Utm {
  if (!search) return {};
  const raw = search.startsWith('?') ? search.slice(1) : search;
  if (!raw) return {};
  try {
    const params = new URLSearchParams(raw);
    return {
      utmSource: normalizeUtmPart(params.get('utm_source')),
      utmMedium: normalizeUtmPart(params.get('utm_medium')),
      utmCampaign: normalizeUtmPart(params.get('utm_campaign')),
    };
  } catch {
    return {};
  }
}

function utmDisplay(utm: Utm): string | null {
  const parts = [utm.utmSource, utm.utmMedium, utm.utmCampaign].filter(Boolean);
  if (!parts.length) return null;
  return parts.join(' · ');
}

function referrerHostLabel(referrer: string): string {
  const host = parseHost(referrer);
  if (!host) return referrer.slice(0, 80);
  if (/google\./.test(host)) return 'Google';
  if (/bing\.com$/.test(host) || host === 'bing.com') return 'Bing';
  if (/yahoo\./.test(host)) return 'Yahoo';
  if (/facebook\.com$/.test(host) || host === 'facebook.com' || host === 'm.facebook.com') return 'Facebook';
  if (/instagram\.com$/.test(host) || host === 'instagram.com') return 'Instagram';
  if (/threads\.net$/.test(host)) return 'Threads';
  if (/twitter\.com$/.test(host) || host === 'x.com') return 'X / Twitter';
  if (/t\.co$/.test(host)) return 'X / Twitter';
  if (/linkedin\.com$/.test(host)) return 'LinkedIn';
  if (/whatsapp\.com$/.test(host)) return 'WhatsApp';
  if (/telegram\.org$/.test(host) || host === 't.me') return 'Telegram';
  return host;
}

export function classifyChannel(input: {
  utmSource?: string | null;
  utmMedium?: string | null;
  referrer?: string | null;
}): VisitorChannel {
  const src = (input.utmSource || '').toLowerCase();
  const medium = (input.utmMedium || '').toLowerCase();
  const ref = input.referrer || '';
  const refHost = ref ? parseHost(ref) : null;

  if (src.includes('whatsapp') || src.includes('telegram') || medium.includes('whatsapp') || medium.includes('telegram')) {
    return 'whatsapp_telegram';
  }
  if (refHost && (/whatsapp/.test(refHost) || refHost === 't.me' || /telegram/.test(refHost))) {
    return 'whatsapp_telegram';
  }

  if (
    medium.includes('social') ||
    ['facebook', 'instagram', 'threads', 'twitter', 'linkedin'].some((s) => src.includes(s))
  ) {
    return 'social';
  }
  if (refHost) {
    if (/facebook|instagram|threads|twitter|^x\.com$|linkedin/.test(refHost)) return 'social';
    if (/google\.|bing\.com|yahoo\./.test(refHost)) return 'search_engine';
    if (!isInternalReferrer(ref)) return 'other_site';
  }

  if (medium.includes('cpc') || medium.includes('organic') || src.includes('google') || src.includes('bing')) {
    return 'search_engine';
  }

  if (src || medium) return 'other_site';
  if (ref && !isInternalReferrer(ref) && refHost) {
    if (/google\.|bing\.com|yahoo\./.test(refHost)) return 'search_engine';
    return 'other_site';
  }

  return 'direct';
}

/** Entry source for the first page of a visit (UTM > external referrer > Direct). */
export function resolveEntrySource(input: {
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  referrer?: string | null;
}): { channel: VisitorChannel; label: string } {
  const utm: Utm = {
    utmSource: input.utmSource,
    utmMedium: input.utmMedium,
    utmCampaign: input.utmCampaign,
  };
  const utmLabel = utmDisplay(utm);
  if (utmLabel) {
    return { channel: classifyChannel(input), label: utmLabel };
  }

  const ref = input.referrer;
  if (ref && !isInternalReferrer(ref)) {
    return { channel: classifyChannel({ ...input, referrer: ref }), label: referrerHostLabel(ref) };
  }

  return { channel: 'direct', label: '直接到訪' };
}

export const CONTINUED_VISIT_SOURCE_LABEL = '沿用今次到訪入口';