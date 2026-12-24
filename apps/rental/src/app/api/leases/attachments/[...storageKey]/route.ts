import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { readLeaseUpload, mimeFromStorageKey } from '@/lib/lease-uploads';
import { userMayReadLeaseStorageKey } from '@/lib/lease-attachment-access';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ storageKey: string[] }> }
) {
  try {
    const session = await requireAuth();
    const { storageKey: parts } = await params;
    const storageKey = parts.map(decodeURIComponent).join('/');
    const allowed = await userMayReadLeaseStorageKey(session.id, session.role, storageKey);
    if (!allowed) {
      return new NextResponse('Forbidden', { status: 403 });
    }
    const data = readLeaseUpload(storageKey);
    if (!data) {
      return new NextResponse('Not Found', { status: 404 });
    }
    const mime = mimeFromStorageKey(storageKey);
    const headers: Record<string, string> = {
      'Content-Type': mime,
      'Cache-Control': 'private, no-store',
    };
    if (request.nextUrl.searchParams.get('download') === '1') {
      const fileName = storageKey.split('/').pop() ?? 'download';
      headers['Content-Disposition'] = `attachment; filename="${fileName.replace(/"/g, '')}"`;
    }
    return new NextResponse(Uint8Array.from(data), { headers });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return new NextResponse('Unauthorized', { status: 401 });
    }
    console.error(err);
    return new NextResponse('Error', { status: 500 });
  }
}