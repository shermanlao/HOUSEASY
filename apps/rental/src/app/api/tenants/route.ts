import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { canAccessRoom } from '@/lib/access';
import { ACTIVE_TENANT_ERROR, createActiveTenant, deleteInactiveTenant, setTenantActive } from '@/lib/tenant';
import {
  normalizeTenantNames,
  parseTenantExtendedFields,
  validateTenantFormFields,
} from '@/lib/tenant-form';

export async function POST(request: NextRequest) {
  try {
    const session = await requireAuth();
    const formData = await request.formData();
    const roomId = formData.get('roomId');
    const { nameChinese, nameEnglish } = normalizeTenantNames(
      formData.get('nameChinese'),
      formData.get('nameEnglish')
    );
    const phone = formData.get('phone');
    const passportOrHkid = (formData.get('passportOrHkid') as string) || undefined;
    const validationError = validateTenantFormFields({
      roomId,
      nameChinese,
      nameEnglish,
      phone,
    });
    if (validationError) {
      return Response.json({ error: validationError }, { status: 400 });
    }

    const roomIdStr = roomId as string;
    const phoneStr = (phone as string).trim();

    if (!(await canAccessRoom(roomIdStr, session))) {
      return Response.json({ error: '權限不足' }, { status: 403 });
    }

    const extended = parseTenantExtendedFields(formData);

    try {
      await createActiveTenant({
        roomId: roomIdStr,
        nameChinese,
        nameEnglish,
        phone: phoneStr,
        passportOrHkid,
        isWholeUnit: extended.isWholeUnit,
        startDate: extended.startDate,
        monthlyRent: extended.monthlyRent,
      });
    } catch (err) {
      if (err instanceof Error && err.message === ACTIVE_TENANT_ERROR) {
        return Response.json({ error: ACTIVE_TENANT_ERROR }, { status: 400 });
      }
      throw err;
    }
    return Response.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return Response.json({ error: '請先登入' }, { status: 401 });
    }
    console.error(err);
    return Response.json({ error: '新增失敗' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await requireAuth();
    const formData = await request.formData();
    const id = formData.get('id') as string;

    if (formData.get('intent') === 'active') {
      if (!id) return Response.json({ error: '租客不存在' }, { status: 400 });
      const tenant = await prisma.tenant.findUnique({ where: { id }, include: { room: true } });
      if (!tenant) return Response.json({ error: '租客不存在' }, { status: 404 });
      if (!(await canAccessRoom(tenant.roomId, session))) {
        return Response.json({ error: '權限不足' }, { status: 403 });
      }
      const result = await setTenantActive(id, formData.get('isActive') === 'true');
      if (result.error) return Response.json({ error: result.error }, { status: 400 });
      return Response.json({
        success: true,
        propertyId: tenant.room.propertyId,
        roomId: tenant.roomId,
      });
    }

    const { nameChinese, nameEnglish } = normalizeTenantNames(
      formData.get('nameChinese'),
      formData.get('nameEnglish')
    );
    const phone = formData.get('phone');
    const passportOrHkid = (formData.get('passportOrHkid') as string) || null;

    const validationError = validateTenantFormFields({
      roomId: 'x',
      nameChinese,
      nameEnglish,
      phone,
      requireRoom: false,
    });
    if (!id || validationError) {
      return Response.json({ error: validationError ?? '租客不存在' }, { status: 400 });
    }
    const phoneStr = (phone as string).trim();

    const tenant = await prisma.tenant.findUnique({
      where: { id },
      include: { room: true },
    });
    if (!tenant) return Response.json({ error: '租客不存在' }, { status: 404 });
    if (!(await canAccessRoom(tenant.roomId, session))) {
      return Response.json({ error: '權限不足' }, { status: 403 });
    }

    await prisma.tenant.update({
      where: { id },
      data: { nameChinese, nameEnglish, phone: phoneStr, passportOrHkid },
    });
    return Response.json({
      success: true,
      propertyId: tenant.room.propertyId,
      roomId: tenant.roomId,
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return Response.json({ error: '請先登入' }, { status: 401 });
    }
    console.error(err);
    return Response.json({ error: '更新失敗' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await requireAuth();
    const body = await request.json();
    const id = typeof body?.id === 'string' ? body.id : '';
    if (!id) return Response.json({ error: '租客不存在' }, { status: 400 });

    const tenant = await prisma.tenant.findUnique({ where: { id } });
    if (!tenant) return Response.json({ error: '租客不存在' }, { status: 404 });
    if (!(await canAccessRoom(tenant.roomId, session))) {
      return Response.json({ error: '權限不足' }, { status: 403 });
    }

    const result = await deleteInactiveTenant(id);
    if ('error' in result) return Response.json({ error: result.error }, { status: 400 });
    return Response.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return Response.json({ error: '請先登入' }, { status: 401 });
    }
    console.error(err);
    return Response.json({ error: '刪除失敗' }, { status: 500 });
  }
}
