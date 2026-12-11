import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminListingPostsPanel } from "@/components/AdminListingPostsPanel";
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
      <AdminListingPostsPanel posts={posts} />
    </div>
  );
}