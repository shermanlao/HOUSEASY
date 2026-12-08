import Link from "next/link";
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

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
      {detailUrl ? (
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
        本網站僅整合 28Hse、Squarefoot 及中原地產 Open Data
        等開放資料，資料僅供參考，以各平台官方網站為準。本網站不涵蓋中原地產主站、美聯、House730
        等需授權平台之盤源。
      </p>
      <div className="mx-auto mt-3 flex max-w-6xl flex-wrap gap-4">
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
