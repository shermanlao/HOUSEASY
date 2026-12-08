interface GoogleMapsQueryInput {
  address?: string | null;
  district?: string | null;
  estate?: string | null;
  headline?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

function isWeakLabel(value?: string | null) {
  if (!value) return true;
  const trimmed = value.trim();
  return !trimmed || /^\d+$/.test(trimmed) || trimmed === "未知屋苑";
}

export function buildGoogleMapsQuery(input: GoogleMapsQueryInput): string | null {
  if (input.latitude && input.longitude) {
    return `${input.latitude},${input.longitude}`;
  }

  const addressParts = [
    !isWeakLabel(input.district) ? input.district : null,
    !isWeakLabel(input.estate) ? input.estate : null,
    !isWeakLabel(input.headline) ? input.headline : null,
    input.address,
  ]
    .filter(Boolean)
    .map((part) => part!.trim());

  if (addressParts.length) {
    return `${addressParts.join(" ")} 香港`;
  }

  return null;
}

export function getGoogleMapsEmbedUrl(input: GoogleMapsQueryInput): string | null {
  const query = buildGoogleMapsQuery(input);
  if (!query) return null;
  return `https://maps.google.com/maps?q=${encodeURIComponent(query)}&hl=zh-HK&z=16&ie=UTF8&iwloc=B&output=embed`;
}

export function getGoogleMapsLinkUrl(input: GoogleMapsQueryInput): string | null {
  const query = buildGoogleMapsQuery(input);
  if (!query) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
