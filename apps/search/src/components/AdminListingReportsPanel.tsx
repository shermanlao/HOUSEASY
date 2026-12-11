import Link from "next/link";

export type AdminListingReportRow = {
  id: string;
  reason: string;
  reporterContact: string | null;
  createdAt: string;
  propertyListingId: string | null;
  listingTitle: string | null;
  listingDistrict: string | null;
  postId: string | null;
  postTitle: string | null;
};

export function AdminListingReportsPanel({ reports }: { reports: AdminListingReportRow[] }) {
  if (reports.length === 0) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-slate-900">近期舉報</h2>
        <p className="mt-2 text-sm text-slate-600">暫無舉報記錄。</p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-semibold text-slate-900">近期舉報</h2>
      <p className="mt-1 text-sm text-slate-600">用戶於樓盤詳情頁提交的舉報（最新 {reports.length} 筆）。</p>
      <ul className="mt-4 divide-y divide-slate-100">
        {reports.map((report) => (
          <li key={report.id} className="py-4 first:pt-2">
            <p className="text-sm text-slate-800">{report.reason}</p>
            <p className="mt-2 text-xs text-slate-500">
              {new Date(report.createdAt).toLocaleString("zh-HK")}
              {report.reporterContact ? ` · 聯絡：${report.reporterContact}` : null}
            </p>
            {report.propertyListingId && (
              <p className="mt-1 text-sm text-slate-700">
                樓盤：
                <Link
                  href={`/listings/${report.propertyListingId}`}
                  className="text-blue-600 hover:underline"
                >
                  {report.listingTitle ??
                    `${report.listingDistrict ?? ""} ${report.postTitle ?? report.propertyListingId}`}
                </Link>
              </p>
            )}
            {report.postId && (
              <p className="mt-0.5 text-xs text-slate-500">
                關聯放盤申請：{report.postTitle ?? report.postId}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}