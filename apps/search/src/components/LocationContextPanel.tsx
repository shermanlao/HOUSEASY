import type { ListingMetadata } from "@/lib/listing-metadata";
import { nearbyPoisForDisplay, sortPoiCategories } from "@/lib/nearby-poi";
import {
  getGoogleMapsEmbedUrl,
  getGoogleMapsLinkUrl,
} from "@/lib/google-maps";
import { CollapsibleSection } from "./CollapsibleSection";

interface LocationContextPanelProps {
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  district?: string | null;
  estate?: string | null;
  headline?: string | null;
  metadata: ListingMetadata;
}

export function LocationContextPanel({
  latitude,
  longitude,
  address,
  district,
  estate,
  headline,
  metadata,
}: LocationContextPanelProps) {
  const pois = nearbyPoisForDisplay(metadata.nearbyPois ?? []);
  const mapInput = { address, district, estate, headline, latitude, longitude };
  const embedUrl = getGoogleMapsEmbedUrl(mapInput);
  const mapsLink = getGoogleMapsLinkUrl(mapInput);

  const grouped = pois.reduce<Record<string, typeof pois>>((acc, poi) => {
    if (!acc[poi.category]) acc[poi.category] = [];
    acc[poi.category].push(poi);
    return acc;
  }, {});

  if (!embedUrl && !address && Object.keys(grouped).length === 0) {
    return null;
  }

  return (
    <CollapsibleSection title="位置及配套" defaultOpen={Boolean(embedUrl)}>
      <div className="space-y-4">
        {address && <p className="text-sm text-slate-700">{address}</p>}

        {embedUrl && (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
            <iframe
              title="Google 地圖"
              src={embedUrl}
              className="h-80 w-full border-0"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </div>
        )}

        {mapsLink && (
          <a
            href={mapsLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex text-sm text-blue-600 hover:underline"
          >
            在 Google 地圖開啟 ↗
          </a>
        )}

        {Object.keys(grouped).length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            {sortPoiCategories(Object.keys(grouped)).map((category) => {
              const items = grouped[category]!;
              return (
              <div key={category}>
                <p className="text-sm font-medium text-slate-700">{category}</p>
                <ul className="mt-2 space-y-1 text-sm text-slate-600">
                  {items.map((item) => (
                    <li key={`${category}-${item.name}`}>
                      {item.name}
                      {item.walkTime ? ` · 步行 ${item.walkTime}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
              );
            })}
          </div>
        )}
      </div>
    </CollapsibleSection>
  );
}
