import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await params;

    const receipt = await prisma.receipt.findUnique({
      where: { id },
      include: {
        statement: {
          include: {
            room: { include: { property: { select: { id: true } } } },
          },
        },
      },
    });
    if (!receipt) {
      return Response.json({ error: '收據不存在' }, { status: 404 });
    }

    const owned = await prisma.propertyOwner.findFirst({
      where: {
        propertyId: receipt.statement.room.propertyId,
        userId: session.id,
      },
    });
    if (!owned && session.role !== 'ADMIN') {
      return Response.json({ error: '權限不足' }, { status: 403 });
    }

    await prisma.receipt.delete({ where: { id } });
    return Response.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return Response.json({ error: '請先登入' }, { status: 401 });
    }
    console.error(err);
    return Response.json({ error: '刪除失敗' }, { status: 500 });
  }
}
