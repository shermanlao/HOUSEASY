'use server';

import { prisma } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { accessiblePropertyIds, canAccessProperty, canAccessRoom } from '@/lib/access';
import { ACTIVE_TENANT_ERROR, createActiveTenant } from '@/lib/tenant';
import {
  normalizeTenantNames,
  parseTenantExtendedFields,
  validateTenantFormFields,
} from '@/lib/tenant-form';

export async function getTenantsForUser(propertyId?: string) {
  const session = await requireAuth();
  const propertyIds = await accessiblePropertyIds(session);
  if (propertyId && !(await canAccessProperty(propertyId, session))) return [];

  return prisma.tenant.findMany({
    where: {
      room: {
        ...(propertyId
          ? { propertyId }
          : propertyIds === null
            ? {}
            : { propertyId: { in: propertyIds } }),
      },
    },
    include: {
      room: {
        include: {
          property: { select: { id: true, name: true, addressChinese: true } },
        },
      },
    },
    orderBy: { nameChinese: 'asc' },
  });
}

/** Tenants assignable to a room in the given property (includes tenants on other rooms in same property). */
export async function getTenantsForRoomReassign(propertyId: string) {
  const session = await requireAuth();
  if (!(await canAccessProperty(propertyId, session))) return [];

  const propertyIds = await accessiblePropertyIds(session);
  const roomFilter =
    session.role === 'ADMIN'
      ? { propertyId }
      : propertyIds && propertyIds.includes(propertyId)
        ? { propertyId }
        : { propertyId: 'impossible' };

  return prisma.tenant.findMany({
    where: { room: roomFilter },
    include: {
      room: {
        include: {
          property: { select: { id: true, name: true, addressChinese: true } },
        },
      },
    },
    orderBy: { nameChinese: 'asc' },
  });
}

export async function createTenant(formData: FormData) {
  const session = await requireAuth();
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
  if (validationError) return { error: validationError };

  const roomIdStr = roomId as string;
  const phoneStr = (phone as string).trim();

  if (!(await canAccessRoom(roomIdStr, session))) {
    return { error: '權限不足' };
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
      return { error: ACTIVE_TENANT_ERROR };
    }
    throw err;
  }
  return { success: true };
}

export async function getTenant(id: string) {
  const session = await requireAuth();
  const tenant = await prisma.tenant.findUnique({
    where: { id },
    include: { room: { include: { property: true } } },
  });
  if (!tenant) return null;
  if (!(await canAccessRoom(tenant.roomId, session))) return null;
  return tenant;
}

export async function updateTenant(
  id: string,
  data: {
    nameChinese: string;
    nameEnglish: string;
    phone: string;
    passportOrHkid?: string;
  }
) {
  const session = await requireAuth();
  const tenant = await prisma.tenant.findUnique({ where: { id } });
  if (!tenant) return { error: '租客不存在' };
  if (!(await canAccessRoom(tenant.roomId, session))) return { error: '權限不足' };
  const nameChinese = data.nameChinese.trim();
  const nameEnglish = data.nameEnglish.trim();
  const phone = data.phone.trim();
  const validationError = validateTenantFormFields({
    roomId: 'x',
    nameChinese,
    nameEnglish,
    phone,
    requireRoom: false,
  });
  if (validationError) return { error: validationError };

  await prisma.tenant.update({
    where: { id },
    data: {
      nameChinese,
      nameEnglish,
      phone,
      passportOrHkid: data.passportOrHkid || null,
    },
  });
  return { success: true };
}
