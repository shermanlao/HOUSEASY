import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { canAccessProperty } from '@/lib/access';
import { prisma } from '@/lib/db';
import { saveLeaseUpload } from '@/lib/lease-uploads';

export async function POST(request: NextRequest) {
  try {
    const session = await requireAuth();
    const formData = await request.formData();
    const file = formData.get('file');
    const leaseId = (formData.get('leaseId') as string | null)?.trim() || null;

    if (!(file instanceof File)) {
      return NextResponse.json({ error: '請選擇圖片' }, { status: 400 });
    }

    if (leaseId) {
      const lease = await prisma.lease.findUnique({
        where: { id: leaseId },
        select: { room: { select: { propertyId: true } } },
      });
      if (!lease) {
        return NextResponse.json({ error: '租約不存在' }, { status: 404 });
      }
      const ok = await canAccessProperty(lease.room.propertyId, session);
      if (!ok) {
        return NextResponse.json({ error: '權限不足' }, { status: 403 });
      }
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const saved = saveLeaseUpload({
      userId: session.id,
      leaseId,
      buffer,
      mimeType: file.type || 'image/jpeg',
    });
    if ('error' in saved) {
      return NextResponse.json({ error: saved.error }, { status: 400 });
    }
    return NextResponse.json({ storageKey: saved.storageKey });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return NextResponse.json({ error: '請先登入' }, { status: 401 });
    }
    console.error(err);
    return NextResponse.json({ error: '上傳失敗' }, { status: 500 });
  }
}