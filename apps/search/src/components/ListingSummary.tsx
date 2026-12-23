import { ListingImageGallery } from "@/components/ListingImageGallery";
import { formatListingPrice } from "@/lib/listing-price-display";
import { resolvePricePerSaleableSqft } from "@/lib/listing-psf";
import {
  getListingHeadline,
  getListingSubtitle,
} from "@/lib/listing-display";

interface ListingSummaryProps {
  listing: {
    type: string;
    district: string;
    estate: string;
    title: string;
    price: number | null;
    priceDisplay: string;
    externalId: string;
    pricePerSaleableSqft?: number | null;
    saleableArea?: number | null;
    grossArea?: number | null;
    sourceUpdatedAt?: Date | string | null;
    postedAt?: Date | string | null;
    viewCount?: number | null;
    description?: string | null;
    imageUrls: string[];
    tags: string[];
    sourceId?: string;
  };
}

function formatShortDate(value?: Date | string | null) {
  if (!value) return null;
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("zh-HK");
}

export function ListingSummary({ listing }: ListingSummaryProps) {
  const headline = getListingHeadline(listing.estate, listing.title);
  const subtitle = getListingSubtitle(listing.estate, listing.title);
  const visibleTags = listing.tags.slice(0, 3);
  const hiddenTagCount = Math.max(listing.tags.length - visibleTags.length, 0);
  const updated = formatShortDate(listing.sourceUpdatedAt ?? listing.postedAt);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6">
      <div
        className={
          listing.imageUrls.length > 0
            ? "grid gap-6 lg:grid-cols-2"
            : "space-y-4"
        }
      >
        {listing.imageUrls.length > 0 && (
          <ListingImageGallery
            images={listing.imageUrls}
            alt={headline}
            sourceId={listing.sourceId}
          />
        )}

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-3 py-1 text-sm font-semibold ${
                listing.type === "sale"
                  ? "bg-blue-100 text-blue-800"
                  : "bg-emerald-100 text-emerald-800"
              }`}
            >
              {listing.type === "sale" ? "售盤" : "租盤"}
            </span>
            <span className="text-sm text-slate-500">{listing.district}</span>
            {visibleTags.map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600"
              >
                {tag}
              </span>
            ))}
            {hiddenTagCount > 0 && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600">
                +{hiddenTagCount}
              </span>
            )}
          </div>

          <div>
            <h1 className="text-3xl font-bold text-slate-900">{headline}</h1>
            {subtitle && subtitle !== headline && (
              <p className="mt-2 text-lg text-slate-600">{subtitle}</p>
            )}
          </div>

          <div>
            <p className="text-3xl font-bold text-slate-900">
              {formatListingPrice(listing.type, listing.price, listing.priceDisplay)}
            </p>
            {(() => {
              const psf = resolvePricePerSaleableSqft(listing);
              return psf ? (
              <p className="mt-1 text-sm text-slate-500">
                實用呎價 @{psf.toLocaleString()} 元
              </p>
              ) : null;
            })()}
          </div>

          <p className="text-sm text-slate-500">
            #{listing.externalId}
            {updated ? ` · 更新 ${updated}` : ""}
            {listing.viewCount ? ` · 瀏覽 ${listing.viewCount}` : ""}
          </p>

          {listing.description && (
            <p className="text-sm leading-6 text-slate-700">{listing.description}</p>
          )}
        </div>
      </div>
    </section>
  );
}
