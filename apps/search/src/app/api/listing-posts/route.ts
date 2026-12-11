import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  getPostingDistrictOptions,
  isAllowedPostingDistrict,
} from "@/lib/hk-regions";
import { getDistinctDistricts } from "@/lib/queries";
import {
  findPossibleDuplicates,
  normalizePhone,
} from "@/lib/listing-post-duplicate";
import {
  parseRentPriceFromMonthlyInput,
  parseSalePriceFromWanInput,
} from "@/lib/listing-post-pricing";

const TERMS_VERSION = "terms";
const MAX_PENDING_POSTS_PER_PHONE = 5;

function parseOptionalInt(raw: unknown): number | null {
  if (raw == null || raw === "") return null;
  const n = Number(String(raw).replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function parseImageUrlLines(raw: string): string {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith("http://") || l.startsWith("https://"));
  return JSON.stringify(lines.slice(0, 12));
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ success: false, error: "無效的請求" }, { status: 400 });
  }

  const type = String(body.type ?? "").trim();
  if (type !== "sale" && type !== "rent") {
    return NextResponse.json({ success: false, error: "請選擇放售或放租" }, { status: 400 });
  }

  const title = String(body.title ?? "").trim();
  const district = String(body.district ?? "").trim();
  const estate = String(body.estate ?? "").trim();
  const contactName = String(body.contactName ?? "").trim();
  const contactPhone = String(body.contactPhone ?? "").trim();
  const agreeTerms = body.agreeTerms === true;

  if (!title || title.length < 4) {
    return NextResponse.json({ success: false, error: "請填寫標題（至少 4 字）" }, { status: 400 });
  }
  const districtOptions = getPostingDistrictOptions(await getDistinctDistricts());
  if (!district || !isAllowedPostingDistrict(district, districtOptions)) {
    return NextResponse.json({ success: false, error: "請選擇有效的地區" }, { status: 400 });
  }
  if (!estate || estate.length < 2) {
    return NextResponse.json({ success: false, error: "請填寫屋苑或物業名稱" }, { status: 400 });
  }
  if (!contactName) {
    return NextResponse.json({ success: false, error: "請填寫聯絡人姓名" }, { status: 400 });
  }
  if (!contactPhone || contactPhone.replace(/\D/g, "").length < 8) {
    return NextResponse.json({ success: false, error: "請填寫有效的聯絡電話" }, { status: 400 });
  }
  if (!agreeTerms) {
    return NextResponse.json(
      { success: false, error: "請先閱讀並同意使用條款及免責聲明" },
      { status: 400 }
    );
  }

  const priceRaw = String(body.price ?? "").trim();
  const priced =
    type === "sale"
      ? parseSalePriceFromWanInput(priceRaw)
      : parseRentPriceFromMonthlyInput(priceRaw);
  if (priced.error) {
    return NextResponse.json({ success: false, error: priced.error }, { status: 400 });
  }

  const phoneNorm = normalizePhone(contactPhone);
  const pendingForPhone = (
    await prisma.listingPost.findMany({
      where: { status: "pending" },
      select: { contactPhone: true },
    })
  ).filter((row) => normalizePhone(row.contactPhone) === phoneNorm).length;
  if (pendingForPhone >= MAX_PENDING_POSTS_PER_PHONE) {
    return NextResponse.json(
      {
        success: false,
        error: `此電話已有 ${MAX_PENDING_POSTS_PER_PHONE} 個待審放盤，請待審核完成後再提交`,
      },
      { status: 429 }
    );
  }

  const duplicate = await findPossibleDuplicates({
    type,
    district,
    estate,
    price: priced.price,
    contactPhone,
  });

  const post = await prisma.listingPost.create({
    data: {
      status: "pending",
      type,
      title,
      price: priced.price,
      priceDisplay: priced.priceDisplay,
      district,
      estate,
      saleableArea: parseOptionalInt(body.saleableArea),
      grossArea: parseOptionalInt(body.grossArea),
      rooms: parseOptionalInt(body.rooms),
      bathrooms: parseOptionalInt(body.bathrooms),
      description: String(body.description ?? "").trim() || null,
      imageUrls: parseImageUrlLines(String(body.imageUrls ?? "")),
      contactName,
      contactPhone,
      contactEmail: String(body.contactEmail ?? "").trim() || null,
      contactWhatsapp: String(body.contactWhatsapp ?? "").trim() || null,
      agreeTermsAt: new Date(),
      termsVersion: TERMS_VERSION,
      listingTier: "free",
      freeQuotaApplied: true,
      paymentStatus: "not_required",
      expiresAt: null,
      duplicateHint: duplicate.hint,
    },
  });

  return NextResponse.json({
    success: true,
    postId: post.id,
    message:
      "申請已送出。目前免費放盤須經人工審核後才會公開顯示；我們未連接短訊驗證，亦不會即時刊登。",
    duplicateHint: duplicate.hint,
  });
}