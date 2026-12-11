import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ success: false, error: "無效的請求" }, { status: 400 });
  }

  const propertyListingId = String(body.propertyListingId ?? "").trim() || null;
  const reason = String(body.reason ?? "").trim();
  const reporterContact = String(body.reporterContact ?? "").trim() || null;

  if (!propertyListingId) {
    return NextResponse.json({ success: false, error: "缺少樓盤編號" }, { status: 400 });
  }
  if (!reason || reason.length < 4) {
    return NextResponse.json({ success: false, error: "請說明舉報原因（至少 4 字）" }, { status: 400 });
  }

  const listing = await prisma.propertyListing.findUnique({
    where: { id: propertyListingId },
    select: { id: true },
  });
  if (!listing) {
    return NextResponse.json({ success: false, error: "找不到樓盤" }, { status: 404 });
  }

  const post = await prisma.listingPost.findFirst({
    where: { publishedListingId: propertyListingId },
    select: { id: true },
  });

  await prisma.listingReport.create({
    data: {
      propertyListingId,
      listingPostId: post?.id ?? null,
      reason,
      reporterContact,
    },
  });

  return NextResponse.json({
    success: true,
    message: "已收到舉報，我們會作跟進處理。",
  });
}