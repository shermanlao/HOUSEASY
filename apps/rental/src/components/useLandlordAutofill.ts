'use client';

import { useEffect } from 'react';
import { withBasePath } from '@/lib/base-path';
import type { LandlordProfile } from '@/lib/landlord-profile';

export type LeaseLandlordFormState = {
  nameChinese: string;
  nameEnglish: string;
  address?: string;
  hkid?: string;
  phone?: string;
};

export function profileToFormState(profile: LandlordProfile): LeaseLandlordFormState {
  return {
    nameChinese: profile.nameChinese,
    nameEnglish: profile.nameEnglish,
    address: profile.address,
    hkid: profile.hkid,
    phone: profile.phone,
  };
}

/** Refill landlord fields when property changes (add form, or edit after switching property). */
export function useLandlordAutofill(
  propertyId: string,
  enabled: boolean,
  onApply: (data: LeaseLandlordFormState) => void
) {
  useEffect(() => {
    if (!enabled || !propertyId) return;
    let cancelled = false;
    fetch(withBasePath(`/api/properties/${propertyId}/landlord-defaults`))
      .then((res) => (res.ok ? res.json() : null))
      .then((data: LandlordProfile | null) => {
        if (!cancelled && data) onApply(profileToFormState(data));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [propertyId, enabled, onApply]);
}