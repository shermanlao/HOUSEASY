import { clearSession } from '@/lib/auth';
import { withBasePath } from '@/lib/base-path';
import { absolutePublicUrl } from '@/lib/site-redirect';
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  await clearSession();
  return NextResponse.redirect(absolutePublicUrl(request, withBasePath('/login')));
}
