"use client";

import { useMemo, useState } from "react";
import { formatSqft } from "@/lib/constants";
import { resolveListingEstateAge, resolveListingFields } from "@/lib/listing-display";

interface ListingSpecsPanelProps {
  listing: {
    type: string;
    price: number | null;
    saleableArea?: number | null;
    grossArea?: number | null;
    rooms?: number | null;
    bathrooms?: number | null;
    orientation?: string | null;
    floorLevel?: string | null;
    estateAge?: number | null;
    address?: string | null;
    title?: string;
    description?: string | null;
  };
}

function calculateMortgage(priceWan: number, ratio = 60, rate = 3, years = 25) {
  const principal = priceWan * 10000 * (ratio / 100);
  const monthlyRate = rate / 100 / 12;
  const months = years * 12;
  const payment =
    (principal * monthlyRate * Math.pow(1 + monthlyRate, months)) /
    (Math.pow(1 + monthlyRate, months) - 1);
  return Math.round(payment);
}

export function ListingSpecsPanel({ listing }: ListingSpecsPanelProps) {
  const [showMortgage, setShowMortgage] = useState(false);
  const fields = resolveListingFields({
    title: listing.title ?? "",
    description: listing.description,
    saleableArea: listing.saleableArea,
    grossArea: listing.grossArea,
    rooms: listing.rooms,
  });
  const displayAge = resolveListingEstateAge({
    estateAge: listing.estateAge,
    title: listing.title ?? "",
    description: listing.description,
  });

  const specs = [
    fields.saleableArea
      ? {
          label: "實用面積",
          value: `${formatSqft(fields.saleableArea)}${fields.areasContradictory ? "（與建築面積矛盾）" : ""}`,
        }
      : null,
    fields.grossArea
      ? { label: "建築面積", value: formatSqft(fields.grossArea) }
      : null,
    listing.rooms ? { label: "房間", value: `${listing.rooms} 房` } : null,
    listing.bathrooms ? { label: "浴室", value: `${listing.bathrooms} 浴室` } : null,
    listing.orientation ? { label: "座向", value: listing.orientation } : null,
    listing.floorLevel ? { label: "樓層", value: listing.floorLevel } : null,
    displayAge ? { label: "樓齡", value: `${displayAge} 年` } : null,
    listing.address ? { label: "地址", value: listing.address } : null,
  ].filter(Boolean) as { label: string; value: string }[];

  const monthlyPayment = useMemo(() => {
    if (!listing.price || listing.price <= 0 || listing.type !== "sale") return null;
    const priceWan = listing.price / 10000;
    return calculateMortgage(priceWan);
  }, [listing.price, listing.type]);

  if (!specs.length && !monthlyPayment) return null;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      {specs.length > 0 && (
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {specs.map((spec) => (
            <div key={spec.label}>
              <dt className="text-sm text-slate-500">{spec.label}</dt>
              <dd className="font-medium text-slate-900">{spec.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {monthlyPayment && (
        <div className={specs.length ? "mt-4 border-t border-slate-100 pt-4" : ""}>
          <button
            type="button"
            onClick={() => setShowMortgage((value) => !value)}
            className="text-sm font-medium text-slate-700"
          >
            按揭估算 {showMortgage ? "▾" : "▸"}
          </button>
          {showMortgage && (
            <p className="mt-2 text-sm text-slate-600">
              參考每月供款約{" "}
              <span className="font-semibold text-slate-900">
                ${monthlyPayment.toLocaleString()}
              </span>
              （按揭 60%、利率 3%、年期 25 年）
            </p>
          )}
        </div>
      )}
    </section>
  );
}
