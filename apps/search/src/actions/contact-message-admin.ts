"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAdminSession } from "@/lib/session";

export async function markContactMessageRead(messageId: string) {
  let session;
  try {
    session = await requireAdminSession();
  } catch {
    return { ok: false as const, error: "需要管理員登入" };
  }

  const row = await prisma.contactMessage.findUnique({ where: { id: messageId } });
  if (!row) return { ok: false as const, error: "找不到留言" };
  if (row.readAt) return { ok: true as const };

  await prisma.contactMessage.update({
    where: { id: messageId },
    data: { readAt: new Date(), readBy: session.name },
  });

  revalidatePath("/admin/contact-messages");
  return { ok: true as const };
}