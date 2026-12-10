import type { NextRequest } from 'next/server';

export function getClientIp(request: NextRequest | Request): string | null {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return null;
}

export function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}…`;
}

export function sanitizePublicPath(pathname: string): string | null {
  if (!pathname || pathname.includes('..')) return null;
  const path = pathname.length > 500 ? pathname.slice(0, 500) : pathname;
  return path;
}

/** Skip Next.js client navigations / prefetches — not full HTML page loads. */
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
  if (pathname.includes('/api/')) return true;
  if (pathname.startsWith('/_next/')) return true;
  if (pathname === '/favicon.ico' || pathname.endsWith('/favicon.ico')) return true;
  if (/\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|woff2?|ttf|txt)$/i.test(pathname)) {
    return true;
  }
  if (pathname.startsWith('/rental/admin')) return true;
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return true;
  return false;
}

/** Next.js strips basePath in middleware — normalize to public URL path. */
export function rentalPublicSitePath(pathname: string, basePath = '/rental'): string {
  if (pathname === basePath || pathname.startsWith(`${basePath}/`)) return pathname;
  if (pathname === '/') return basePath;
  if (pathname.startsWith('/')) return `${basePath}${pathname}`;
  return `${basePath}/${pathname}`;
}