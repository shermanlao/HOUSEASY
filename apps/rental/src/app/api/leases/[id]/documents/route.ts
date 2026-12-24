import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { canAccessProperty } from '@/lib/access';
import { prisma } from '@/lib/db';
import { saveLeaseDocument } from '@/lib/lease-uploads';
import { getLeaseDocuments } from '@/actions/lease';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth();
    const { id } = await params;
    const documents = await getLeaseDocuments(id);
    if (documents === null) {
      return NextResponse.json({ error: '租約不存在或權限不足' }, { status: 404 });
    }
    return NextResponse.json({ documents });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return NextResponse.json({ error: '請先登入' }, { status: 401 });
    }
    console.error(err);
    return NextResponse.json({ error: '載入失敗' }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id: leaseId } = await params;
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

    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: '請選擇文件' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const mimeType = file.type || 'application/octet-stream';
    const saved = saveLeaseDocument({ leaseId, buffer, mimeType });
    if ('error' in saved) {
      return NextResponse.json({ error: saved.error }, { status: 400 });
    }

    const doc = await prisma.leaseDocument.create({
      data: {
        leaseId,
        storageKey: saved.storageKey,
        originalName: file.name || 'file',
        mimeType,
        sizeBytes: buffer.length,
        uploadedById: session.id,
      },
    });

    return NextResponse.json({ document: doc });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return NextResponse.json({ error: '請先登入' }, { status: 401 });
    }
    console.error(err);
    return NextResponse.json({ error: '上傳失敗' }, { status: 500 });
  }
}