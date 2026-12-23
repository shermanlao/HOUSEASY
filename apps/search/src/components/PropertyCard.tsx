import Link from "next/link";
import { ListingPhoto } from "@/components/ListingPhoto";
import { DataSourceBadge } from "./DataSourceBadge";
import { formatSqft } from "@/lib/constants";
import { getRegionForDistrict } from "@/lib/hk-regions";
import { buildListingFilterHref } from "@/lib/listing-filters-shared";
import {
  getListingHeadline,
  resolveListingEstateAge,
  resolveListingFields,
} from "@/lib/listing-display";
import { formatListingPrice } from "@/lib/listing-price-display";
import type { ListingMetadata } from "@/lib/listing-metadata";
import type { ReactNode } from "react";

interface PropertyCardProps {
  id: string;
  title: string;
  type: string;
  price: number | null;
  priceDisplay: string;
  district: string;
  estate: string;
  saleableArea: number | null;
  grossArea?: number | null;
  estateAge?: number | null;
  metadata?: ListingMetadata;
  imageUrls?: string[];
  tags?: string[];
  detailUrl: string;
  sourceId: string;
  fetchedAt: Date | string;
  listingsReturnQuery?: string;
  duplicateGroupSize?: number;
}

const filterLinkClass =
  "transition hover:underline focus-visible:underline focus-visible:outline-none";

function FilterLink({
  href,
  className = "",
  children,
  title: linkTitle,
}: {
  href: string;
  className?: string;
  children: ReactNode;
  title?: string;
}) {
  return (
    <Link
      href={href}
      className={`${filterLinkClass} ${className}`.trim()}
      title={linkTitle}
    >
      {children}
    </Link>
  );
}

/** Split text and wrap known filter labels as links (longest match first). */
function LinkedFilterText({
  text,
  links,
  className = "",
}: {
  text: string;
  links: { label: string; href: string; title?: string }[];
  className?: string;
}) {
  const usable = links
    .filter((l) => l.label && text.includes(l.label))
    .sort((a, b) => b.label.length - a.label.length);

  if (!usable.length) {
    return <span className={className}>{text}</span>;
  }

  const pattern = new RegExp(
    `(${usable.map((l) => escapeRegExp(l.label)).join("|")})`,
    "g"
  );
  const hrefByLabel = new Map(usable.map((l) => [l.label, l]));
  const parts = text.split(pattern);

  return (
    <span className={className}>
      {parts.map((part, i) => {
        const link = hrefByLabel.get(part);
        if (!link) return <span key={i}>{part}</span>;
        return (
          <FilterLink key={i} href={link.href} title={link.title}>
            {part}
          </FilterLink>
        );
      })}
    </span>
  );
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function PropertyCard({
  id,
  title,
  type,
  price,
  priceDisplay,
  district,
  estate,
  saleableArea,
  grossArea = null,
  estateAge,
  metadata,
  imageUrls = [],
  tags = [],
  detailUrl,
  sourceId,
  fetchedAt,
  listingsReturnQuery,
  duplicateGroupSize = 1,
}: PropertyCardProps) {
  const detailHref = listingsReturnQuery
    ? `/listings/${id}?${listingsReturnQuery}`
    : `/listings/${id}`;
  const headline = getListingHeadline(estate, title);
  const fields = resolveListingFields({
    title,
    saleableArea,
    grossArea,
  });
  const displayAge = resolveListingEstateAge({
    title,
    estateAge,
    description: null,
  });
  const coverImage = imageUrls[0];
  const region = metadata?.region ?? getRegionForDistrict(district);
  const hasDistrict = Boolean(district && district !== "未知地區");
  const typeHref = buildListingFilterHref({
    type: type === "rent" ? "rent" : "sale",
  });
  const districtHref = hasDistrict
    ? buildListingFilterHref({ district })
    : null;
  const regionHref = region ? buildListingFilterHref({ region }) : null;
  const estateHref =
    headline && headline !== "未知屋苑"
      ? buildListingFilterHref({ estate: headline })
      : null;

  const titleLinks = [
    estateHref
      ? {
          label: headline,
          href: estateHref,
          title: `搜尋屋苑：${headline}`,
        }
      : null,
    districtHref
      ? {
          label: district,
          href: districtHref,
          title: `搜尋地區：${district}`,
        }
      : null,
  ].filter(Boolean) as { label: string; href: string; title?: string }[];

  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md">
      {coverImage && (
        <Link href={detailHref} className="relative block aspect-[16/10] bg-slate-100">
          <ListingPhoto
            src={coverImage}
            alt={headline}
            sourceId={sourceId}
            fill
            className="object-cover"
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          />
        </Link>
      )}
      <div className="flex flex-1 flex-col p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <FilterLink
          href={typeHref}
          title={type === "sale" ? "搜尋所有售盤" : "搜尋所有租盤"}
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            type === "sale"
              ? "bg-blue-100 text-blue-800 hover:bg-blue-200"
              : "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
          }`}
        >
          {type === "sale" ? "售盤" : "租盤"}
        </FilterLink>
      </div>

      {estateHref ? (
        <h3 className="line-clamp-2 text-lg font-semibold text-slate-900">
          <FilterLink
            href={estateHref}
            title={`搜尋屋苑：${headline}`}
            className="hover:text-slate-700"
          >
            {headline}
          </FilterLink>
        </h3>
      ) : (
        <h3 className="line-clamp-2 text-lg font-semibold text-slate-900">
          {headline}
        </h3>
      )}
      <p className="mt-1 line-clamp-2 text-sm text-slate-600">
        <LinkedFilterText text={title} links={titleLinks} />
      </p>

      <p className="mt-3 text-xl font-bold text-slate-900">
        {formatListingPrice(type, price, priceDisplay)}
      </p>
      <p className="mt-1 text-sm text-slate-500">
        實用面積：{formatSqft(fields.saleableArea)}
        {fields.areasContradictory ? (
          <span className="text-amber-700"> （面積資料矛盾）</span>
        ) : null}
      </p>

      {(hasDistrict || region || displayAge != null) && (
        <p className="mt-1 text-sm text-slate-500">
          {hasDistrict || region ? (
            <>
              地區：
              {regionHref && region ? (
                <FilterLink
                  href={regionHref}
                  title={`搜尋大區：${region}`}
                  className="text-slate-500"
                >
                  {region}
                </FilterLink>
              ) : null}
              {region && hasDistrict ? " " : null}
              {districtHref ? (
                <FilterLink
                  href={districtHref}
                  title={`搜尋地區：${district}`}
                  className="text-slate-500"
                >
                  {district}
                </FilterLink>
              ) : hasDistrict ? (
                district
              ) : null}
            </>
          ) : null}
          {(hasDistrict || region) && displayAge != null ? " · " : null}
          {displayAge != null ? `樓齡：${displayAge} 年` : null}
        </p>
      )}

      {tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {tags.slice(0, 3).map((tag) => (
            <FilterLink
              key={tag}
              href={buildListingFilterHref({ includeTags: [tag] })}
              title={`搜尋標籤：${tag}`}
              className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 hover:bg-slate-200"
            >
              {tag}
            </FilterLink>
          ))}
        </div>
      )}

      <div className="mt-4 flex flex-1 flex-col justify-end gap-3">
        <DataSourceBadge
          sourceId={sourceId}
          detailUrl={detailUrl}
          fetchedAt={fetchedAt}
        />
        {duplicateGroupSize > 1 && (
          <p className="text-xs text-amber-800">
            同一單位 {duplicateGroupSize} 個放盤
          </p>
        )}
        <Link href={detailHref} className="btn-primary w-full">
          查看詳情
        </Link>
      </div>
      </div>
    </article>
  );
}
