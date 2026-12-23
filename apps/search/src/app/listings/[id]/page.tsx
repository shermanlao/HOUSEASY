import Link from "next/link";
import { notFound } from "next/navigation";
import { DataSourceBadge } from "@/components/DataSourceBadge";
import { ListingActions } from "@/components/ListingActions";
import { ListingContactPanel } from "@/components/ListingContactPanel";
import { ListingSpecsPanel } from "@/components/ListingSpecsPanel";
import { ListingSummary } from "@/components/ListingSummary";
import { LocationContextPanel } from "@/components/LocationContextPanel";
import { MarketContextPanel } from "@/components/MarketContextPanel";
import { ListingViewedMarker } from "@/components/ListingViewedMarker";
import { ReportListingButton } from "@/components/ReportListingButton";
import { USER_LISTING_SOURCE_ID } from "@/lib/constants";
import { getListingHeadline, getListingSections } from "@/lib/listing-display";
import {
  getEstateTransactions,
  getListingById,
  getRelatedListings,
} from "@/lib/queries";

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function ListingDetailPage({
  params,
  searchParams,
}: PageProps) {
  const { id } = await params;
  const query = await searchParams;
  const returnQuery = typeof query.return === "string" ? query.return : undefined;
  let backHref = "/listings";
  if (returnQuery) {
    try {
      backHref = `/listings?${decodeURIComponent(returnQuery)}`;
    } catch {
      backHref = "/listings";
    }
  }
  const listing = await getListingById(id);
  if (!listing) notFound();

  const sections = getListingSections(listing);
  const headline = getListingHeadline(listing.estate, listing.title);
  const [relatedListings, transactions] = await Promise.all([
    getRelatedListings(listing.estate, listing.id),
    getEstateTransactions(listing.estate),
  ]);

  const showLocation =
    sections.hasLocation ||
    Boolean(listing.latitude && listing.longitude) ||
    Boolean(listing.metadata.nearbyPois?.length);
  const showMarket =
    sections.hasMarket || relatedListings.length > 0 || transactions.length > 0;

  return (
    <div className="space-y-4">
      <ListingViewedMarker
        id={listing.id}
        type={listing.type}
        estate={listing.estate}
        saleableArea={listing.saleableArea}
        grossArea={listing.grossArea}
        propertyRefNo={
          listing.propertyRefNo ?? listing.metadata.propertyRefNo ?? null
        }
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link href={backHref} className="text-sm text-blue-600 hover:underline">
          ← 返回列表
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <ListingActions
            listingId={listing.id}
            detailUrl={listing.detailUrl}
            shareTitle={headline}
            sourceId={listing.sourceId}
          />
          <ReportListingButton listingId={listing.id} />
        </div>
      </div>

      <ListingSummary listing={listing} />

      {sections.hasSpecs && (
        <ListingSpecsPanel
          listing={{
            type: listing.type,
            price: listing.price,
            title: listing.title,
            description: listing.description,
            saleableArea: sections.fields.saleableArea,
            grossArea: sections.fields.grossArea,
            rooms: sections.fields.rooms,
            bathrooms: listing.bathrooms,
            orientation: listing.orientation,
            floorLevel: listing.floorLevel,
            estateAge: listing.estateAge,
            address: listing.address,
          }}
        />
      )}

      {sections.hasContact && (
        <ListingContactPanel
          metadata={listing.metadata}
          sourceDetailUrl={listing.detailUrl}
        />
      )}

      {showLocation && (
        <LocationContextPanel
          latitude={listing.latitude}
          longitude={listing.longitude}
          address={listing.address}
          district={listing.district}
          estate={listing.estate}
          headline={headline}
          metadata={listing.metadata}
        />
      )}

      {showMarket && (
        <MarketContextPanel
          estate={listing.estate}
          metadata={listing.metadata}
          relatedListings={relatedListings}
          transactions={transactions.map((tx) => ({
            id: tx.id,
            estate: tx.estate,
            transactionDate: tx.transactionDate,
            price: tx.price,
            saleableArea: tx.saleableArea,
            pricePerSqft: tx.pricePerSqft,
          }))}
        />
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <DataSourceBadge
          sourceId={listing.sourceId}
          detailUrl={listing.detailUrl}
          fetchedAt={listing.fetchedAt}
        />
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          {listing.sourceId === USER_LISTING_SOURCE_ID ?
            "此樓盤由用戶於 Houseasy 免費刊登，經人工審核後顯示。內容由刊登者提供，僅供參考；請自行核實及謹慎交易。Houseasy 並非地產代理。"
          : "本頁資料及相片來自上述原站，僅供參考。價錢、面積、放售／放租狀態及代理資料可能已更改，請以原站刊登內容為準。相片版權屬原權利人所有。"}
        </p>
      </div>
    </div>
  );
}
