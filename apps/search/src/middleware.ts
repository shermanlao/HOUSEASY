import { NextResponse, type NextRequest } from 'next/server';
import {
  queueSearchVisitLog,
  shouldSkipVisitorLog,
  shouldSkipVisitorNavigation,
} from '@/lib/visitor-log';

export function middleware(request: NextRequest) {
  if (request.method !== 'GET') {
    return NextResponse.next();
  }

  if (shouldSkipVisitorNavigation(request)) {
    return NextResponse.next();
  }

  if (shouldSkipVisitorLog(request.nextUrl.pathname)) {
    return NextResponse.next();
  }

  queueSearchVisitLog(request);
  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};