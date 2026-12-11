import { prisma } from "@/lib/db";
import { USER_LISTING_SOURCE_ID } from "@/lib/constants";

export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function normalizeEstateKey(estate: string, district: string): string {
  return `${district.trim()}|${estate.trim().toLowerCase()}`;
}

export interface DuplicateCheckInput {
  type: string;
  district: string;
  estate: string;
  price: number | null;
  contactPhone: string;
}

export async function findPossibleDuplicates(
  input: DuplicateCheckInput
): Promise<{ hint: string | null }> {
  const phoneNorm = normalizePhone(input.contactPhone);
  const estateKey = normalizeEstateKey(input.estate, input.district);

  const pendingOrApproved = await prisma.listingPost.findMany({
    where: {
      status: { in: ["pending", "approved"] },
      type: input.type,
      district: input.district,
      estate: input.estate,
    },
    select: {
      id: true,
      status: true,
      contactPhone: true,
      price: true,
      createdAt: true,
    },
    take: 5,
    orderBy: { createdAt: "desc" },
  });

  for (const row of pendingOrApproved) {
    if (normalizePhone(row.contactPhone) === phoneNorm) {
      return {
        hint: "同一聯絡電話已有待審或已刊登的相似放盤申請",
      };
    }
    if (
      input.price != null &&
      row.price != null &&
      row.price === input.price &&
      normalizeEstateKey(input.estate, input.district) === estateKey
    ) {
      return {
        hint: "相同屋苑、地區及價格已有待審或已刊登的放盤申請",
      };
    }
  }

  if (input.price != null) {
    const existingListing = await prisma.propertyListing.findFirst({
      where: {
        sourceId: USER_LISTING_SOURCE_ID,
        type: input.type,
        district: input.district,
        estate: input.estate,
        price: input.price,
      },
      select: { id: true },
    });
    if (existingListing) {
      return { hint: "網站上已有相同屋苑及價格的用戶刊登樓盤" };
    }
  }

  return { hint: null };
}