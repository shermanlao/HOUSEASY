import Link from "next/link";
import { ContactUsFooterLink } from "@/components/ContactUsFooterLink";
import { DATA_SOURCES } from "@/lib/constants";

interface DataSourceBadgeProps {
  sourceId: string;
  detailUrl?: string;
  fetchedAt?: Date | string;
}

export function DataSourceBadge({
  sourceId,
  detailUrl,
  fetchedAt,
}: DataSourceBadgeProps) {
  const source =
    DATA_SOURCES[sourceId as keyof typeof DATA_SOURCES] ?? {
      attributionText: `資料來源：${sourceId}`,
      url: "#",
    };

  const isExternalDetail =
    detailUrl && /^https?:\/\//i.test(detailUrl);

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
      {isExternalDetail ? (
        <a
          href={detailUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-200"
        >
          {source.attributionText} ↗
        </a>
      ) : (
        <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
          {source.attributionText}
        </span>
      )}
      {fetchedAt && (
        <span>
          最後更新：
          {new Date(fetchedAt).toLocaleString("zh-HK", {
            dateStyle: "short",
            timeStyle: "short",
          })}
        </span>
      )}
    </div>
  );
}

export function SiteFooterAttribution() {
  return (
    <footer className="mt-auto border-t border-slate-200 bg-white px-4 py-6 text-sm text-slate-600">
      <p className="mx-auto max-w-6xl leading-relaxed">
        Houseasy 是物業資訊搜尋平台，樓盤資料整理自 28Hse、Squarefoot
        等第三方網站，並附原站連結；樓市統計整理自中原地產 Open Data
        及政府統計處。所有資料僅供參考，可能有延誤或誤差，請以原站刊登內容及有關方面最新公布為準。Houseasy
        並非地產代理，不提供地產代理服務，亦不代表或獲任何資料來源網站授權或認可。
      </p>
      <div className="mx-auto mt-3 flex max-w-6xl flex-wrap items-center gap-4">
        <Link href="/terms" className="text-blue-600 hover:underline">
          使用條款及免責聲明
        </Link>
        <ContactUsFooterLink />
        {Object.values(DATA_SOURCES).map((source) => (
          <Link
            key={source.id}
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 hover:underline"
          >
            {source.nameZh}
          </Link>
        ))}
      </div>
    </footer>
  );
}
