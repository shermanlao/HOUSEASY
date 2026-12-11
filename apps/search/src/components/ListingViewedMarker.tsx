"use client";

import { useEffect } from "react";
import { markListingViewed, type ListingViewedPayload } from "@/lib/listing-viewed-storage";

export function ListingViewedMarker({
  id,
  type,
  estate,
  saleableArea,
  grossArea,
  propertyRefNo,
}: ListingViewedPayload) {
  useEffect(() => {
    markListingViewed({
      id,
      type,
      estate,
      saleableArea,
      grossArea,
      propertyRefNo,
    });
  }, [id, type, estate, saleableArea, grossArea, propertyRefNo]);

  return null;
}