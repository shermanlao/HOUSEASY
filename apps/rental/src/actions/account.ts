'use server';

import { prisma } from '@/lib/db';
import { createSession, requireAuth } from '@/lib/auth';
import {
  ownerBankFieldsFromInput,
  ownerBankFieldsHaveContent,
  type OwnerBankFields,
} from '@/lib/owner-bank-fields';
import * as bcrypt from 'bcryptjs';

const paymentSelect = {
  bank: true,
  account: true,
  beneficiaryNameChinese: true,
  beneficiaryNameEnglish: true,
} as const;

export async function getOwnAccount() {
  const session = await requireAuth();
  const user = await prisma.user.findUnique({
    where: { id: session.id },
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
      payments: {
        select: paymentSelect,
        orderBy: { createdAt: 'asc' },
        take: 1,
      },
    },
  });
  if (!user || user.role !== 'OWNER') return null;
  const payment = user.payments[0] ?? null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    nameChinese: user.nameChinese,
    nameEnglish: user.nameEnglish,
    contact: user.contact,
    landlordAddress: user.landlordAddress,
    hkid: user.hkid,
    role: user.role,
    createdAt: user.createdAt,
    bank: payment?.bank ?? null,
    account: payment?.account ?? null,
    beneficiaryNameChinese: payment?.beneficiaryNameChinese ?? null,
    beneficiaryNameEnglish: payment?.beneficiaryNameEnglish ?? null,
  };
}

async function upsertOwnerBankPayment(userId: string, fields: OwnerBankFields) {
  const existing = await prisma.payment.findFirst({
    where: { userId },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  if (existing) {
    await prisma.payment.update({ where: { id: existing.id }, data: fields });
    return;
  }
  if (ownerBankFieldsHaveContent(fields)) {
    await prisma.payment.create({ data: { userId, ...fields } });
  }
}

export async function updateOwnAccount(data: {
  email: string;
  name: string;
  password?: string;
  nameChinese?: string;
  nameEnglish?: string;
  contact?: string;
  landlordAddress?: string;
  hkid?: string;
  bank?: string;
  account?: string;
  beneficiaryNameChinese?: string;
  beneficiaryNameEnglish?: string;
}) {
  const session = await requireAuth();
  if (session.role !== 'OWNER') {
    return { error: '權限不足' };
  }

  const email = data.email.trim();
  const name = data.name.trim();
  const password = data.password?.trim() || '';

  if (!email || !name) {
    return { error: '請填寫所有必填欄位' };
  }
  if (password && password.length < 6) {
    return { error: '密碼至少 6 位' };
  }

  const existing = await prisma.user.findUnique({ where: { id: session.id } });
  if (!existing || existing.role !== 'OWNER') {
    return { error: '用戶不存在' };
  }

  const emailTaken = await prisma.user.findFirst({
    where: { email, NOT: { id: session.id } },
  });
  if (emailTaken) {
    return { error: '此電郵已被其他用戶使用' };
  }

  const bankFields = ownerBankFieldsFromInput(data);

  const updated = await prisma.user.update({
    where: { id: session.id },
    data: {
      email,
      name,
      nameChinese: data.nameChinese?.trim() || null,
      nameEnglish: data.nameEnglish?.trim() || null,
      contact: data.contact?.trim() || null,
      landlordAddress: data.landlordAddress?.trim() || null,
      hkid: data.hkid?.trim() || null,
      ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}),
    },
  });
  await upsertOwnerBankPayment(session.id, bankFields);
  await createSession(updated);
  return { success: true };
}
