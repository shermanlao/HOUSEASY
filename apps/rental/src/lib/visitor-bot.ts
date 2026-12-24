export type BotKind = 'ai_crawler' | 'scraper';

const AI_CRAWLER_UA =
  /gptbot|chatgpt-user|oai-searchbot|claudebot|anthropic-ai|google-extended|bytespider|cohere-ai|perplexitybot|amazonbot|applebot-extended|meta-externalagent/i;

const SCRAPER_UA =
  /bot|crawler|spider|slurp|facebookexternalhit|headless|lighthouse|pagespeed|bingpreview|googlebot|bingbot|yandex|baiduspider|duckduckbot|semrush|ahrefs|petalbot|scrapy|curl\/|wget\/|python-requests|python-urllib|java\/|go-http-client|bun\/|playwright/i;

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
  if (userAgent.trim() === 'Mozilla/5.0') return 'scraper';
  if (/houseasy[- ]?(checker|tester|internal|monitor)/i.test(userAgent)) return 'scraper';
  if (AI_CRAWLER_UA.test(userAgent)) return 'ai_crawler';
  if (SCRAPER_UA.test(userAgent)) return 'scraper';
  return null;
}

export function botKindLabel(kind: BotKind | null | undefined, legacyIsBot?: boolean): string {
  if (kind === 'ai_crawler') return 'AI crawler';
  if (kind === 'scraper') return 'scraper';
  if (legacyIsBot) return 'scraper';
  return '真人';
}