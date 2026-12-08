/** Owner User fields used to prefill lease landlord JSON */

export type LandlordProfile = {
  nameChinese: string;
  nameEnglish: string;
  address: string;
  hkid: string;
  phone: string;
};

export function landlordProfileFromUser(user: {
  nameChinese?: string | null;
  nameEnglish?: string | null;
  name?: string | null;
  landlordAddress?: string | null;
  hkid?: string | null;
  contact?: string | null;
}): LandlordProfile {
  const nameChinese = user.nameChinese?.trim() ?? '';
  const nameEnglish = user.nameEnglish?.trim() ?? user.name?.trim() ?? '';
  return {
    nameChinese,
    nameEnglish,
    address: user.landlordAddress?.trim() ?? '',
    hkid: user.hkid?.trim() ?? '',
    phone: user.contact?.trim() ?? '',
  };
}

export function landlordProfileToLeaseJson(profile: LandlordProfile) {
  return {
    nameChinese: profile.nameChinese,
    nameEnglish: profile.nameEnglish,
    ...(profile.address ? { address: profile.address } : {}),
    ...(profile.hkid ? { hkid: profile.hkid } : {}),
    ...(profile.phone ? { phone: profile.phone } : {}),
  };
}