/** Traffic channel category (Traditional Chinese labels in admin UI). */
export type VisitorChannel =
  | 'no_source'
  | 'internal'
  | 'search_engine'
  | 'social'
  | 'whatsapp_telegram'
  | 'utm'
  | 'other_site';

/** Legacy DB values written before `no_source` / `internal` existed. */
export type LegacyVisitorChannel = VisitorChannel | 'direct';

export const CHANNEL_LABELS: Record<VisitorChannel, string> = {
  no_source: '冇來源',
  internal: '站內跳轉',
  search_engine: '搜尋器',
  social: '社交',
  whatsapp_telegram: 'WhatsApp / Telegram',
  utm: 'UTM / 行銷',
  other_site: '其他網站',
};

const LEGACY_DIRECT_LABELS = new Set(['直接到訪', 'Direct', 'direct']);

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

export function referrerHostLabel(referrer: string): string {
  const host = parseHost(referrer);
  if (!host) return referrer.slice(0, 80);
  if (/google\./.test(host)) return 'Google';
  if (/baidu\./.test(host)) return 'Baidu';
  if (/bing\.com$/.test(host) || host === 'bing.com') return 'Bing';
  if (/yahoo\./.test(host)) return 'Yahoo';
  if (/duckduckgo\./.test(host)) return 'DuckDuckGo';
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

export function normalizeVisitorChannel(raw: string | null | undefined): VisitorChannel {
  if (raw === 'direct' || !raw) return 'no_source';
  if (raw in CHANNEL_LABELS) return raw as VisitorChannel;
  return 'no_source';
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
    if (/google\.|bing\.com|yahoo\.|baidu\.|duckduckgo\./.test(refHost)) return 'search_engine';
    if (isInternalReferrer(ref)) return 'internal';
    return 'other_site';
  }

  if (medium.includes('cpc') || medium.includes('organic') || src.includes('google') || src.includes('bing')) {
    return 'search_engine';
  }

  if (src || medium) return 'utm';
  return 'no_source';
}

export type ResolvedVisitSource = {
  channel: VisitorChannel;
  /** Category shown in the 渠道 column. */
  channelLabel: string;
  /** Fine-grained name for 來源 and 渠道分佈 chips (Google, 冇來源, …). */
  label: string;
};

/** Entry source for a landing page (UTM > external referrer > internal > none). */
export function resolveEntrySource(input: {
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  referrer?: string | null;
}): ResolvedVisitSource {
  const utm: Utm = {
    utmSource: input.utmSource,
    utmMedium: input.utmMedium,
    utmCampaign: input.utmCampaign,
  };
  const utmLabel = utmDisplay(utm);
  if (utmLabel) {
    const channel = classifyChannel(input);
    const bucket: VisitorChannel =
      channel === 'search_engine' ||
      channel === 'social' ||
      channel === 'whatsapp_telegram'
        ? channel
        : 'utm';
    return {
      channel: bucket,
      channelLabel: CHANNEL_LABELS[bucket],
      label: utmLabel,
    };
  }

  const ref = input.referrer;
  if (ref && isInternalReferrer(ref)) {
    return {
      channel: 'internal',
      channelLabel: CHANNEL_LABELS.internal,
      label: CHANNEL_LABELS.internal,
    };
  }

  if (ref && !isInternalReferrer(ref)) {
    const channel = classifyChannel({ ...input, referrer: ref });
    const label = referrerHostLabel(ref);
    return {
      channel,
      channelLabel: CHANNEL_LABELS[channel],
      label,
    };
  }

  return {
    channel: 'no_source',
    channelLabel: CHANNEL_LABELS.no_source,
    label: CHANNEL_LABELS.no_source,
  };
}

/** Re-label session entry fields stored with the old direct / 直接到訪 logic. */
export function resolveStoredEntryDisplay(
  entryChannel: string | null | undefined,
  entrySourceLabel: string | null | undefined,
): ResolvedVisitSource {
  const channel = normalizeVisitorChannel(entryChannel);
  const label = entrySourceLabel?.trim() || CHANNEL_LABELS.no_source;

  if (entryChannel === 'direct' || LEGACY_DIRECT_LABELS.has(label)) {
    return {
      channel: 'no_source',
      channelLabel: CHANNEL_LABELS.no_source,
      label: CHANNEL_LABELS.no_source,
    };
  }

  if (channel === 'internal') {
    return {
      channel: 'internal',
      channelLabel: CHANNEL_LABELS.internal,
      label: CHANNEL_LABELS.internal,
    };
  }

  if (channel === 'no_source') {
    return {
      channel: 'no_source',
      channelLabel: CHANNEL_LABELS.no_source,
      label: CHANNEL_LABELS.no_source,
    };
  }

  return {
    channel,
    channelLabel: CHANNEL_LABELS[channel],
    label: LEGACY_DIRECT_LABELS.has(label) ? CHANNEL_LABELS.no_source : label,
  };
}

export const CONTINUED_VISIT_SOURCE_LABEL = '沿用今次到訪入口';

/** Ingest-time `direct` / 直接到訪 rows — cannot infer 站內跳轉 vs 冇來源 on continued pages. */
export const LEGACY_ENTRY_AMBIGUOUS_LABEL = '舊記錄（無法區分站內／冇來源）';

export function isLegacyAmbiguousEntry(
  entryChannel: string | null | undefined,
  entrySourceLabel: string | null | undefined,
): boolean {
  if (entryChannel === 'direct') return true;
  const label = entrySourceLabel?.trim();
  return Boolean(label && LEGACY_DIRECT_LABELS.has(label));
}