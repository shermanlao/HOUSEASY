'use server';

import { prisma } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { decodeSignaturePng } from '@/lib/signature-png';
import * as bcrypt from 'bcryptjs';

export async function createUser(data: {
  email: string;
  name: string;
  role: string;
  password: string;
  signaturePng?: string;
  nameChinese?: string;
  nameEnglish?: string;
  contact?: string;
  landlordAddress?: string;
  hkid?: string;
}) {
  await requireAdmin();
  const {
    email,
    name,
    role,
    password,
    signaturePng,
    nameChinese,
    nameEnglish,
    contact,
    landlordAddress,
    hkid,
  } = data;

  if (!email || !name || !role || !password) {
    return { error: '請填寫所有必填欄位' };
  }
  if (role !== 'ADMIN' && role !== 'OWNER') {
    return { error: '角色無效' };
  }
  if (password.length < 6) {
    return { error: '密碼至少 6 位' };
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return { error: '此電郵已存在' };
  }

  const createData: {
    email: string;
    name: string;
    role: string;
    passwordHash: string;
    nameChinese?: string | null;
    nameEnglish?: string | null;
    contact?: string | null;
    landlordAddress?: string | null;
    hkid?: string | null;
    signaturePng?: Buffer;
  } = {
    email,
    name,
    role,
    passwordHash: await bcrypt.hash(password, 10),
    nameChinese: nameChinese?.trim() || null,
    nameEnglish: nameEnglish?.trim() || null,
    contact: contact?.trim() || null,
    landlordAddress: landlordAddress?.trim() || null,
    hkid: hkid?.trim() || null,
  };

  if (signaturePng) {
    const parsed = decodeSignaturePng(signaturePng);
    if ('error' in parsed) {
      return { error: parsed.error };
    }
    createData.signaturePng = parsed.bytes;
  }

  await prisma.user.create({ data: createData });
  return { success: true };
}

export async function getUsers() {
  await requireAdmin();
  const users = await prisma.user.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      email: true,
      name: true,
      nameChinese: true,
      nameEnglish: true,
      contact: true,
      landlordAddress: true,
      hkid: true,
      role: true,
      createdAt: true,
    },
  });
  const signed = await prisma.user.findMany({
    where: { signaturePng: { not: null } },
    select: { id: true },
  });
  const signedIds = new Set(signed.map((u) => u.id));
  return users.map((u) => ({ ...u, hasSignature: signedIds.has(u.id) }));
}

export async function getUserSignaturePng(id: string) {
  await requireAdmin();
  if (!id) return null;
  const user = await prisma.user.findUnique({
    where: { id },
    select: { signaturePng: true },
  });
  return user?.signaturePng ?? null;
}

export async function updateUser(data: {
  id: string;
  email: string;
  name: string;
  role: string;
  password?: string;
  signaturePng?: string;
  clearSignature?: boolean;
  nameChinese?: string;
  nameEnglish?: string;
  contact?: string;
  landlordAddress?: string;
  hkid?: string;
}) {
  await requireAdmin();
  const {
    id,
    email,
    name,
    role,
    password,
    signaturePng,
    clearSignature,
    nameChinese,
    nameEnglish,
    contact,
    landlordAddress,
    hkid,
  } = data;

  if (!id || !email || !name || !role) {
    return { error: '請填寫所有必填欄位' };
  }
  if (role !== 'ADMIN' && role !== 'OWNER') {
    return { error: '角色無效' };
  }
  if (password && password.length < 6) {
    return { error: '密碼至少 6 位' };
  }

  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) {
    return { error: '用戶不存在' };
  }

  const emailTaken = await prisma.user.findFirst({
    where: { email, NOT: { id } },
  });
  if (emailTaken) {
    return { error: '此電郵已被其他用戶使用' };
  }

  const updateData: {
    email: string;
    name: string;
    role: string;
    passwordHash?: string;
    signaturePng?: Buffer | null;
    nameChinese?: string | null;
    nameEnglish?: string | null;
    contact?: string | null;
    landlordAddress?: string | null;
    hkid?: string | null;
  } = {
    email,
    name,
    role,
    nameChinese: nameChinese?.trim() || null,
    nameEnglish: nameEnglish?.trim() || null,
    contact: contact?.trim() || null,
    landlordAddress: landlordAddress?.trim() || null,
    hkid: hkid?.trim() || null,
  };

  if (password) {
    updateData.passwordHash = await bcrypt.hash(password, 10);
  }

  if (clearSignature) {
    updateData.signaturePng = null;
  } else if (signaturePng) {
    const parsed = decodeSignaturePng(signaturePng);
    if ('error' in parsed) {
      return { error: parsed.error };
    }
    updateData.signaturePng = parsed.bytes;
  }

  await prisma.user.update({ where: { id }, data: updateData });
  return { success: true };
}

export async function deleteUser(id: string) {
  const session = await requireAdmin();
  if (!id) {
    return { error: '用戶不存在' };
  }
  if (id === session.id) {
    return { error: '不能刪除目前登入的帳號' };
  }

  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) {
    return { error: '用戶不存在' };
  }

  if (existing.role === 'ADMIN') {
    const adminCount = await prisma.user.count({ where: { role: 'ADMIN' } });
    if (adminCount <= 1) {
      return { error: '不能刪除最後一位管理員' };
    }
  }

  await prisma.user.delete({ where: { id } });
  return { success: true };
}
