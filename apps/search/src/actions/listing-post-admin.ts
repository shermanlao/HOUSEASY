"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { publishListingPost, unpublishListingPost } from "@/lib/listing-post-publish";
import { requireAdminSession } from "@/lib/session";

export async function approveListingPost(postId: string, note?: string) {
  let session;
  try {
    session = await requireAdminSession();
  } catch {
    return { ok: false as const, error: "需要管理員登入" };
  }

  const post = await prisma.listingPost.findUnique({ where: { id: postId } });
  if (!post) return { ok: false as const, error: "找不到申請" };
  if (post.status !== "pending") {
    return { ok: false as const, error: "此申請已處理" };
  }

  const withNote =
    note?.trim() ?
      { ...post, moderationNote: note.trim() }
    : post;

  const listingId = await publishListingPost(withNote, session.name);

  revalidatePath("/admin/listing-posts");
  revalidatePath("/listings");
  revalidatePath(`/listings/${listingId}`);

  return { ok: true as const, listingId };
}

export async function rejectListingPost(postId: string, note?: string) {
  let session;
  try {
    session = await requireAdminSession();
  } catch {
    return { ok: false as const, error: "需要管理員登入" };
  }

  const post = await prisma.listingPost.findUnique({ where: { id: postId } });
  if (!post) return { ok: false as const, error: "找不到申請" };
  if (post.status !== "pending") {
    return { ok: false as const, error: "此申請已處理" };
  }

  await prisma.listingPost.update({
    where: { id: postId },
    data: {
      status: "rejected",
      moderationNote: note?.trim() || null,
      reviewedAt: new Date(),
      reviewedBy: session.name,
    },
  });

  revalidatePath("/admin/listing-posts");
  return { ok: true as const };
}

export async function removePublishedListingPost(postId: string, note?: string) {
  let session;
  try {
    session = await requireAdminSession();
  } catch {
    return { ok: false as const, error: "需要管理員登入" };
  }

  const post = await prisma.listingPost.findUnique({ where: { id: postId } });
  if (!post?.publishedListingId) {
    return { ok: false as const, error: "此申請未刊登" };
  }

  await unpublishListingPost(postId);
  await prisma.listingPost.update({
    where: { id: postId },
    data: {
      moderationNote: note?.trim() || post.moderationNote,
      reviewedAt: new Date(),
      reviewedBy: session.name,
    },
  });

  revalidatePath("/admin/listing-posts");
  revalidatePath("/listings");
  return { ok: true as const };
}