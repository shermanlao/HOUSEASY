import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';

/** Lightweight session for client-side nav (admin links). */
export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ role: null, name: null }, { status: 200 });
  }
  return NextResponse.json({
    role: session.role,
    name: session.name,
  });
}