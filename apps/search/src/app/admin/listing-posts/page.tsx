import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminListingPostsPanel } from "@/components/AdminListingPostsPanel";
import {
  AdminListingReportsPanel,
  type AdminListingReportRow,
} from "@/components/AdminListingReportsPanel";
import { prisma } from "@/lib/db";
import { isAdminSession, readSiteSession } from "@/lib/session";

export default async function AdminListingPostsPage() {
  const session = await readSiteSession();
  if (!isAdminSession(session)) {
    redirect("/rental/login?next=/admin/listing-posts");
  }

  const rows = await prisma.listingPost.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const statusRank: Record<string, number> = {
    pending: 0,
    approved: 1,
    rejected: 2,
  };
  rows.sort(
    (a, b) =>
      (statusRank[a.status] ?? 9) - (statusRank[b.status] ?? 9) ||
      b.createdAt.getTime() - a.createdAt.getTime()
  );

  const reportRows = await prisma.listingReport.findMany({
    orderBy: { createdAt: "desc" },
    take: 40,
    include: {
      post: { select: { id: true, title: true } },
    },
  });

  const listingIds = reportRows
    .map((r) => r.propertyListingId)
    .filter((id): id is string => Boolean(id));
  const listings =
    listingIds.length > 0
      ? await prisma.propertyListing.findMany({
          where: { id: { in: listingIds } },
          select: { id: true, title: true, district: true, estate: true },
        })
      : [];
  const listingById = new Map(listings.map((l) => [l.id, l]));

  const reports: AdminListingReportRow[] = reportRows.map((r) => {
    const listing = r.propertyListingId
      ? listingById.get(r.propertyListingId)
      : undefined;
    return {
      id: r.id,
      reason: r.reason,
      reporterContact: r.reporterContact,
      createdAt: r.createdAt.toISOString(),
      propertyListingId: r.propertyListingId,
      listingTitle: listing?.title ?? null,
      listingDistrict: listing?.district ?? null,
      postId: r.post?.id ?? r.listingPostId,
      postTitle: r.post?.title ?? null,
    };
  });

  const posts = rows.map((row) => ({
    id: row.id,
    status: row.status,
    type: row.type,
    title: row.title,
    priceDisplay: row.priceDisplay,
    district: row.district,
    estate: row.estate,
    contactName: row.contactName,
    contactPhone: row.contactPhone,
    duplicateHint: row.duplicateHint,
    publishedListingId: row.publishedListingId,
    moderationNote: row.moderationNote,
    createdAt: row.createdAt.toISOString(),
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    reviewedBy: row.reviewedBy,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">放盤審核</h1>
          <p className="mt-1 text-sm text-slate-600">
            以 {session?.name} 身份審核用戶免費放盤申請（待審、已刊、已拒）。
          </p>
        </div>
        <Link href="/rental/admin/search" className="text-sm text-blue-600 hover:underline">
          搜尋同步管理 →
        </Link>
      </div>
      <AdminListingReportsPanel reports={reports} />
      <AdminListingPostsPanel posts={posts} />
    </div>
  );
}