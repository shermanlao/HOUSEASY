export type BotKind = 'ai_crawler' | 'scraper';

const AI_CRAWLER_UA =
  /gptbot|chatgpt-user|oai-searchbot|claudebot|anthropic-ai|google-extended|bytespider|cohere-ai|perplexitybot|amazonbot|applebot-extended|meta-externalagent/i;

const SCRAPER_UA =
  /bot|crawler|spider|slurp|facebookexternalhit|headless|lighthouse|pagespeed|bingpreview|googlebot|googleother|bingbot|yandex|baiduspider|duckduckbot|semrush|ahrefs|petalbot|scrapy|curl\/|wget\/|python-requests|java\/|go-http-client/i;

/** In-app messengers opening the page in a WebView — treat as human visitors. */
function isMessengerInAppBrowser(userAgent: string): boolean {
  const ua = userAgent.toLowerCase();
  const hasMobileShell =
    /iphone|ipad|android|mobile/.test(ua) && /(chrome|safari|firefox|version\/)/.test(ua);
  if (/whatsapp/.test(ua) && hasMobileShell) return true;
  if (/telegram/.test(ua) && hasMobileShell) return true;
  return false;
}

export function classifyVisitorBot(userAgent: string | null | undefined): BotKind | null {
  if (!userAgent) return null;
  if (isMessengerInAppBrowser(userAgent)) return null;
  if (AI_CRAWLER_UA.test(userAgent)) return 'ai_crawler';
  if (SCRAPER_UA.test(userAgent)) return 'scraper';
  return null;
}

/** Stored row may pre-date UA rule updates — always prefer current UA classification. */
export function effectiveBotKind(
  userAgent: string | null | undefined,
  storedKind: string | null | undefined,
  legacyIsBot?: boolean,
): BotKind | null {
  const fromUa = classifyVisitorBot(userAgent);
  if (fromUa !== null) return fromUa;
  if (storedKind === 'ai_crawler' || storedKind === 'scraper') return storedKind;
  if (legacyIsBot) return 'scraper';
  return null;
}

export function botKindLabel(
  kind: BotKind | null | undefined,
  legacyIsBot?: boolean,
  userAgent?: string | null,
): string {
  const effective = effectiveBotKind(userAgent, kind, legacyIsBot);
  if (effective === 'ai_crawler') return 'AI 爬蟲';
  if (effective === 'scraper') return '爬蟲';
  return '真人';
}