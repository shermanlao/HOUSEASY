import { NextResponse, type NextRequest } from 'next/server';
import { BASE_PATH } from '@/lib/base-path';
import {
  getClientIp,
  rentalPublicSitePath,
  sanitizePublicPath,
  shouldSkipVisitorLog,
} from '@/lib/visitor-request';
import { visitorIngestToken } from '@/lib/visitor-ingest-auth';

/** Fire-and-forget visit log; middleware stays edge-safe (no Prisma). */
function queueRentalVisitLog(request: NextRequest, sitePath: string) {
  const token = visitorIngestToken();
  if (!token) return;

  const ingestUrl = new URL(`${BASE_PATH}/api/visitor-ingest`, request.nextUrl.origin);
  const referrer = request.headers.get('referer');
  const userAgent = request.headers.get('user-agent');
  const ip = getClientIp(request);

  const houseasyInternalVisit = request.headers.get('x-houseasy-internal-visit') === '1';

  const body = JSON.stringify({
    app: 'rental',
    path: sitePath,
    search: request.nextUrl.search || undefined,
    referrer,
    userAgent,
    ip,
    ...(houseasyInternalVisit ? { houseasyInternalVisit: true } : {}),
  });

  void fetch(ingestUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-visitor-ingest-token': token,
    },
    body,
  }).catch(() => {});
}

function forwardWithPathname(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-rental-pathname', request.nextUrl.pathname);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export function middleware(request: NextRequest) {
  if (request.method !== 'GET') {
    return forwardWithPathname(request);
  }

  const sitePath = sanitizePublicPath(rentalPublicSitePath(request.nextUrl.pathname));
  if (!sitePath || shouldSkipVisitorLog(sitePath)) {
    return forwardWithPathname(request);
  }

  queueRentalVisitLog(request, sitePath);
  return forwardWithPathname(request);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};