import Link from "next/link";
import { formatPrice } from "@/lib/constants";
import type { ListingMetadata } from "@/lib/listing-metadata";
import { CollapsibleSection } from "./CollapsibleSection";

interface RelatedListing {
  id: string;
  title: string;
  estate: string;
  price: number | null;
  priceDisplay: string;
  rooms: number | null;
}

interface EstateTransaction {
  id: string;
  unitLabel?: string;
  estate: string;
  transactionDate: Date | string;
  price: number;
  saleableArea: number | null;
  pricePerSqft: number | null;
}

interface MarketContextPanelProps {
  estate: string;
  metadata: ListingMetadata;
  relatedListings: RelatedListing[];
  transactions: EstateTransaction[];
}

export function MarketContextPanel({
  estate,
  metadata,
  relatedListings,
  transactions,
}: MarketContextPanelProps) {
  const profile = metadata.estateProfile;
  const schoolNets = metadata.schoolNets ?? [];

  return (
    <CollapsibleSection title="屋苑及市場參考">
      <div className="space-y-6">
        {profile && (
          <div>
            <h3 className="text-sm font-medium text-slate-700">屋苑資料</h3>
            <dl className="mt-2 grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
              {profile.completionYear && (
                <div>
                  <dt className="text-slate-500">入伙日期</dt>
                  <dd>{profile.completionYear}</dd>
                </div>
              )}
              {profile.unitCount && (
                <div>
                  <dt className="text-slate-500">單位數目</dt>
                  <dd>{profile.unitCount}</dd>
                </div>
              )}
              {profile.carparkCount && (
                <div>
                  <dt className="text-slate-500">車位</dt>
                  <dd>{profile.carparkCount}</dd>
                </div>
              )}
              {profile.developer && (
                <div>
                  <dt className="text-slate-500">發展商</dt>
                  <dd>{profile.developer}</dd>
                </div>
              )}
            </dl>
            {profile.summary && (
              <p className="mt-3 text-sm leading-6 text-slate-600">
                {profile.summary}
              </p>
            )}
          </div>
        )}

        {schoolNets.length > 0 && (
          <div>
            <h3 className="text-sm font-medium text-slate-700">校網</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {schoolNets.map((net) =>
                net.url ? (
                  <a
                    key={net.label}
                    href={net.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700 hover:bg-slate-200"
                  >
                    {net.label}
                  </a>
                ) : (
                  <span
                    key={net.label}
                    className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700"
                  >
                    {net.label}
                  </span>
                )
              )}
            </div>
          </div>
        )}

        {relatedListings.length > 0 && (
          <div>
            <h3 className="text-sm font-medium text-slate-700">同屋苑其他放盤</h3>
            <ul className="mt-2 space-y-2">
              {relatedListings.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/listings/${item.id}`}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50"
                  >
                    <span className="text-slate-700">
                      {item.estate}
                      {item.rooms ? ` · ${item.rooms} 房` : ""}
                    </span>
                    <span className="font-medium text-slate-900">
                      {item.priceDisplay || formatPrice(item.price)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        {transactions.length > 0 && (
          <div>
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-medium text-slate-700">近期成交參考</h3>
              <Link
                href={`/market-data?estate=${encodeURIComponent(estate)}`}
                className="text-xs text-blue-600 hover:underline"
              >
                查看更多
              </Link>
            </div>
            <ul className="mt-2 space-y-2">
              {transactions.map((tx) => (
                <li
                  key={tx.id}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-700">{tx.estate}</span>
                    <span className="font-medium text-slate-900">
                      {formatPrice(tx.price)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {new Date(tx.transactionDate).toLocaleDateString("zh-HK")}
                    {tx.saleableArea ? ` · 實${tx.saleableArea}呎` : ""}
                    {tx.pricePerSqft ? ` · @${tx.pricePerSqft.toLocaleString()}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </CollapsibleSection>
  );
}
