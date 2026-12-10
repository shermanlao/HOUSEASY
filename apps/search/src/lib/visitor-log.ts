import type { NextRequest } from 'next/server';

export function getClientIp(request: NextRequest): string | null {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return null;
}

export function sanitizePublicPath(pathname: string): string | null {
  if (!pathname || pathname.includes('..')) return null;
  return pathname.length > 500 ? pathname.slice(0, 500) : pathname;
}

/** Keep in sync with apps/rental/src/lib/visitor-request.ts — search app has no shared import. */
export function shouldSkipVisitorNavigation(request: NextRequest): boolean {
  if (request.nextUrl.searchParams.has('_rsc')) return true;
  const purpose = request.headers.get('Purpose') || request.headers.get('Sec-Purpose');
  if (purpose === 'prefetch') return true;
  if (request.headers.get('Next-Router-Prefetch') === '1') return true;
  if (request.headers.get('X-Middleware-Prefetch') === '1') return true;
  if (request.headers.get('RSC') === '1') return true;
  return false;
}

export function shouldSkipVisitorLog(pathname: string): boolean {
  if (!pathname) return true;
  if (pathname.startsWith('/api/')) return true;
  if (pathname.startsWith('/_next/')) return true;
  if (pathname === '/favicon.ico') return true;
  if (/\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|woff2?|ttf|txt)$/i.test(pathname)) {
    return true;
  }
  return false;
}

export function visitorIngestToken(): string | undefined {
  return process.env.VISITOR_INGEST_TOKEN || process.env.SEARCH_ADMIN_TOKEN;
}

export function rentalVisitorIngestUrl(): string | undefined {
  return process.env.RENTAL_VISITOR_INGEST_URL;
}

export function queueSearchVisitLog(request: NextRequest) {
  const ingestUrl = rentalVisitorIngestUrl();
  const token = visitorIngestToken();
  if (!ingestUrl || !token) return;

  const path = sanitizePublicPath(request.nextUrl.pathname);
  if (!path) return;

  const body = JSON.stringify({
    app: 'search',
    path,
    search: request.nextUrl.search || undefined,
    referrer: request.headers.get('referer'),
    userAgent: request.headers.get('user-agent'),
    ip: getClientIp(request),
  });

  void fetch(ingestUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body,
  }).catch(() => {});
}