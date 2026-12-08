import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { updateLease } from '@/actions/lease';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await params;
    const lease = await prisma.lease.findUnique({
      where: { id },
      include: {
        tenantRef: { select: { id: true, nameChinese: true, nameEnglish: true } },
        room: {
          include: {
            property: { select: { id: true, name: true, addressChinese: true } },
          },
        },
      },
    });
    if (!lease) {
      return Response.json({ error: '租約不存在' }, { status: 404 });
    }
    const owned = await prisma.propertyOwner.findFirst({
      where: { propertyId: lease.room.property.id, userId: session.id },
    });
    if (!owned && session.role !== 'ADMIN') {
      return Response.json({ error: '權限不足' }, { status: 403 });
    }
    const serialized = {
      ...lease,
      issueDate: lease.issueDate?.toISOString().slice(0, 10) ?? null,
      signDate: lease.signDate?.toISOString().slice(0, 10) ?? null,
      startDate: lease.startDate?.toISOString().slice(0, 10) ?? null,
      endDate: lease.endDate?.toISOString().slice(0, 10) ?? null,
      reading: lease.reading != null ? JSON.stringify(lease.reading, null, 2) : '',
      equipment: lease.equipment != null ? JSON.stringify(lease.equipment, null, 2) : '',
      landlord: lease.landlord != null ? JSON.stringify(lease.landlord, null, 2) : '',
      tenant: lease.tenant != null ? JSON.stringify(lease.tenant, null, 2) : '',
    };
    return Response.json(serialized);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return Response.json({ error: '請先登入' }, { status: 401 });
    }
    return Response.json({ error: '載入失敗' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await params;
    const formData = await request.formData();
    formData.set('id', id);
    const result = await updateLease(formData);
    if ('error' in result) {
      return Response.json({ error: result.error }, { status: 400 });
    }
    return Response.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return Response.json({ error: '請先登入' }, { status: 401 });
    }
    console.error(err);
    return Response.json({ error: '更新失敗' }, { status: 500 });
  }
}
