import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { normalizeTenantNames, validateTenantFormFields } from '@/lib/tenant-form';

function num(n: unknown): number {
  if (typeof n === 'number') return n;
  if (typeof n === 'object' && n !== null && 'toString' in n) {
    return parseFloat((n as { toString: () => string }).toString()) || 0;
  }
  return 0;
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await params;
    const tenant = await prisma.tenant.findUnique({
      where: { id },
      include: {
        room: { select: { id: true, monthlyRent: true, property: { select: { id: true } } } },
      },
    });
    if (!tenant) {
      return Response.json({ error: '租客不存在' }, { status: 404 });
    }
    if (session.role !== 'ADMIN') {
      if (!tenant.room) {
        return Response.json({ error: '權限不足' }, { status: 403 });
      }
      const owned = await prisma.propertyOwner.findFirst({
        where: { propertyId: tenant.room.property.id, userId: session.id },
      });
      if (!owned) {
        return Response.json({ error: '權限不足' }, { status: 403 });
      }
    }
    const roomRent = tenant.room ? num(tenant.room.monthlyRent) : 0;
    const tenantRent = tenant.monthlyRent != null ? num(tenant.monthlyRent) : null;
    const serialized = {
      ...tenant,
      monthlyRent: tenantRent ?? roomRent,
      startDate: tenant.startDate?.toISOString() ?? null,
      room: tenant.room
        ? {
            id: tenant.room.id,
            monthlyRent: roomRent,
            property: tenant.room.property,
          }
        : null,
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
    const { nameChinese, nameEnglish } = normalizeTenantNames(
      formData.get('nameChinese'),
      formData.get('nameEnglish')
    );
    const phone = formData.get('phone');
    const passportOrHkid = (formData.get('passportOrHkid') as string) || undefined;
    const isWholeUnit = formData.get('isWholeUnit') === '1';
    const startDateStr = formData.get('startDate') as string | null;
    const monthlyRentStr = formData.get('monthlyRent') as string | null;

    const validationError = validateTenantFormFields({
      roomId: 'x',
      nameChinese,
      nameEnglish,
      phone,
      requireRoom: false,
    });
    if (validationError) {
      return Response.json({ error: validationError }, { status: 400 });
    }
    const phoneStr = (phone as string).trim();

    const tenant = await prisma.tenant.findUnique({
      where: { id },
      include: { room: { include: { property: { select: { id: true } } } } },
    });
    if (!tenant) {
      return Response.json({ error: '租客不存在' }, { status: 404 });
    }

    const owned =
      tenant.room &&
      (await prisma.propertyOwner.findFirst({
        where: { propertyId: tenant.room.property.id, userId: session.id },
      }));
    if (tenant.room && !owned && session.role !== 'ADMIN') {
      return Response.json({ error: '權限不足' }, { status: 403 });
    }
    if (!tenant.room && session.role !== 'ADMIN') {
      return Response.json({ error: '權限不足' }, { status: 403 });
    }

    const updateData: Record<string, unknown> = {
      nameChinese,
      nameEnglish,
      phone: phoneStr,
      passportOrHkid,
      isWholeUnit,
    };
    if (startDateStr && !isNaN(new Date(startDateStr).getTime())) {
      updateData.startDate = new Date(startDateStr);
    }
    if (monthlyRentStr !== null) {
      const monthlyRent = monthlyRentStr ? parseFloat(monthlyRentStr) : NaN;
      updateData.monthlyRent =
        monthlyRentStr === '' || isNaN(monthlyRent) ? null : monthlyRent;
    }

    await prisma.tenant.update({
      where: { id },
      data: updateData,
    });
    return Response.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return Response.json({ error: '請先登入' }, { status: 401 });
    }
    console.error(err);
    return Response.json({ error: '更新失敗' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await params;

    const tenant = await prisma.tenant.findUnique({
      where: { id },
      include: { room: { include: { property: { select: { id: true } } } } },
    });
    if (!tenant) {
      return Response.json({ error: '租客不存在' }, { status: 404 });
    }

    const owned =
      tenant.room &&
      (await prisma.propertyOwner.findFirst({
        where: { propertyId: tenant.room.property.id, userId: session.id },
      }));
    if (tenant.room && !owned && session.role !== 'ADMIN') {
      return Response.json({ error: '權限不足' }, { status: 403 });
    }
    if (!tenant.room && session.role !== 'ADMIN') {
      return Response.json({ error: '權限不足' }, { status: 403 });
    }

    const statementCount = await prisma.statement.count({ where: { tenantId: id } });
    if (statementCount > 0) {
      return Response.json(
        { error: '此租客尚有關聯租單，無法刪除。請先移除或轉移租單。' },
        { status: 400 }
      );
    }

    await prisma.tenant.delete({ where: { id } });
    return Response.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return Response.json({ error: '請先登入' }, { status: 401 });
    }
    console.error(err);
    return Response.json({ error: '刪除失敗' }, { status: 500 });
  }
}
