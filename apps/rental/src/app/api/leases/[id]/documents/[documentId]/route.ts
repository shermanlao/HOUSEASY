import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { canAccessProperty } from '@/lib/access';
import { prisma } from '@/lib/db';
import { deleteLeaseUpload } from '@/lib/lease-uploads';

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; documentId: string }> }
) {
  try {
    const session = await requireAuth();
    const { id: leaseId, documentId } = await params;

    const doc = await prisma.leaseDocument.findFirst({
      where: { id: documentId, leaseId },
      include: { lease: { select: { room: { select: { propertyId: true } } } } },
    });
    if (!doc) {
      return NextResponse.json({ error: '文件不存在' }, { status: 404 });
    }
    const ok = await canAccessProperty(doc.lease.room.propertyId, session);
    if (!ok) {
      return NextResponse.json({ error: '權限不足' }, { status: 403 });
    }

    deleteLeaseUpload(doc.storageKey);
    await prisma.leaseDocument.delete({ where: { id: documentId } });
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return NextResponse.json({ error: '請先登入' }, { status: 401 });
    }
    console.error(err);
    return NextResponse.json({ error: '刪除失敗' }, { status: 500 });
  }
}