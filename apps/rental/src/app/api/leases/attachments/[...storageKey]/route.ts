import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { readLeaseUpload, mimeFromStorageKey } from '@/lib/lease-uploads';

async function userMayReadStorageKey(
  userId: string,
  role: string,
  storageKey: string
): Promise<boolean> {
  if (role === 'ADMIN') return true;
  const pendingPrefix = `pending/${userId.replace(/[^a-zA-Z0-9._-]/g, '_')}/`;
  if (storageKey.startsWith(pendingPrefix)) return true;
  const m = storageKey.match(/^leases\/([^/]+)\//);
  if (!m) return false;
  const leaseId = m[1];
  const lease = await prisma.lease.findUnique({
    where: { id: leaseId },
    include: { room: { select: { property: { select: { owners: { select: { userId: true } } } } } } },
  });
  if (!lease) return false;
  return lease.room.property.owners.some((o) => o.userId === userId);
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ storageKey: string[] }> }
) {
  try {
    const session = await requireAuth();
    const { storageKey: parts } = await params;
    const storageKey = parts.map(decodeURIComponent).join('/');
    const allowed = await userMayReadStorageKey(session.id, session.role, storageKey);
    if (!allowed) {
      return new NextResponse('Forbidden', { status: 403 });
    }
    const data = readLeaseUpload(storageKey);
    if (!data) {
      return new NextResponse('Not Found', { status: 404 });
    }
    return new NextResponse(Uint8Array.from(data), {
      headers: {
        'Content-Type': mimeFromStorageKey(storageKey),
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return new NextResponse('Unauthorized', { status: 401 });
    }
    console.error(err);
    return new NextResponse('Error', { status: 500 });
  }
}