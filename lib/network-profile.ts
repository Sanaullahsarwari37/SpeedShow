import type { RawNetwork } from "@/lib/types";

function hasPoint(info: RawNetwork) {
  const { latitude, longitude } = info;
  return latitude != null && longitude != null && Number.isFinite(latitude) && Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
}

/** Never combine unrelated coordinates or attach a conflicting location to a provider. */
export function networkProfile(info: RawNetwork, platform: RawNetwork | null): RawNetwork {
  const ownPoint = hasPoint(info);
  const fallback = platform && hasPoint(platform) ? platform : null;
  const point = ownPoint ? info : fallback;
  const compatible = !platform || !info.countryCode || !platform.countryCode ||
    info.countryCode.toUpperCase() === platform.countryCode.toUpperCase();
  const geo = point ?? info;
  const other = compatible ? (geo === info ? platform : info) : null;
  const sameCity = !geo.city || !other?.city || geo.city.toLowerCase() === other.city.toLowerCase();
  const timezone = geo.timezone ?? (sameCity ? other?.timezone : null);
  let validZone = null;
  if (timezone) {
    try { validZone = new Intl.DateTimeFormat("en", { timeZone: timezone }).resolvedOptions().timeZone; }
    catch { /* An unknown zone must not become the browser's zone. */ }
  }
  return {
    ...info,
    latitude: point?.latitude ?? null,
    longitude: point?.longitude ?? null,
    city: geo.city ?? other?.city ?? null,
    region: geo.region ?? (sameCity ? other?.region ?? null : null),
    country: geo.country ?? other?.country ?? null,
    countryCode: geo.countryCode ?? other?.countryCode ?? null,
    timezone: validZone,
  };
}
