import type { ListingPost } from "@prisma/client";
import { prisma } from "@/lib/db";
import { USER_LISTING_SOURCE_ID } from "@/lib/constants";
import type { ListingMetadata } from "@/lib/listing-metadata";
import { normalizeHongKongWhatsAppDigits } from "@/lib/whatsapp-contact";
import { getRegionForDistrict } from "@/lib/hk-regions";
import { invalidatePublicListingCollapseCache } from "@/lib/listing-collapse-cache";
import { invalidateEstateDistrictIndexCache } from "@/lib/listing-estate-index-cache";

function listingDetailPath(listingId: string): string {
  return `/listings/${listingId}`;
}

function buildMetadata(post: ListingPost): ListingMetadata {
  const whatsappText =
    post.contactWhatsapp?.trim() ||
    (post.description
      ? `您好，我在 Houseasy 看到您的放盤「${post.title}」，想再了解詳情。`
      : undefined);

  const region = getRegionForDistrict(post.district);
  return {
    region,
    agentContact: {
      name: post.contactName,
      phone: post.contactPhone,
      whatsappPhone:
        normalizeHongKongWhatsAppDigits(post.contactPhone) ?? undefined,
      whatsappText,
    },
    agentCompany: {
      name: "Houseasy 用戶刊登",
    },
  };
}

export async function publishListingPost(
  post: ListingPost,
  reviewerName: string
): Promise<string> {
  const now = new Date();
  const metadata = buildMetadata(post);
  const imageUrls = post.imageUrls?.trim() || "[]";
  const tags = JSON.stringify(["用戶刊登", "免費放盤"]);
  const listingId = post.publishedListingId ?? undefined;

  const data = {
    externalId: post.id,
    sourceId: USER_LISTING_SOURCE_ID,
    type: post.type,
    title: post.title.trim(),
    price: post.price,
    priceDisplay: post.priceDisplay,
    district: post.district.trim(),
    estate: post.estate.trim(),
    grossArea: post.grossArea,
    saleableArea: post.saleableArea,
    rooms: post.rooms,
    bathrooms: post.bathrooms,
    imageUrls,
    detailUrl: listingId ? listingDetailPath(listingId) : listingDetailPath("pending"),
    description: post.description?.trim() || post.title,
    tags,
    metadata: JSON.stringify(metadata),
    postedAt: now,
    sourceUpdatedAt: now,
    updatedAt: now,
    fetchedAt: now,
  };

  let publishedId: string;

  if (listingId) {
    await prisma.propertyListing.update({
      where: { id: listingId },
      data: {
        ...data,
        detailUrl: listingDetailPath(listingId),
      },
    });
    publishedId = listingId;
  } else {
    const created = await prisma.propertyListing.create({
      data: {
        ...data,
        detailUrl: "/listings/pending",
      },
    });
    publishedId = created.id;
    await prisma.propertyListing.update({
      where: { id: publishedId },
      data: { detailUrl: listingDetailPath(publishedId) },
    });
  }

  await prisma.listingPost.update({
    where: { id: post.id },
    data: {
      status: "approved",
      publishedListingId: publishedId,
      reviewedAt: now,
      reviewedBy: reviewerName,
      moderationNote: post.moderationNote,
    },
  });

  invalidatePublicListingCollapseCache();
  invalidateEstateDistrictIndexCache();
  return publishedId;
}

export async function unpublishListingPost(postId: string): Promise<void> {
  const post = await prisma.listingPost.findUnique({ where: { id: postId } });
  if (!post?.publishedListingId) return;
  await prisma.propertyListing.delete({ where: { id: post.publishedListingId } });
  await prisma.listingPost.update({
    where: { id: postId },
    data: { publishedListingId: null, status: "rejected" },
  });
  invalidatePublicListingCollapseCache();
  invalidateEstateDistrictIndexCache();
}