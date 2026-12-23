import { getJson, TtlCache } from "@/lib/http";
import { networkProfile } from "@/lib/network-profile";
import { canonicalIp, getClientIp, ipVersion, isPrivateIp } from "@/lib/ip";
import type { RawNetwork } from "@/lib/types";

type Json = Record<string, unknown>;

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

const cache = new TtlCache<RawNetwork>(10 * 60_000);

/** ipwho.is response → RawNetwork. */
export function parseIpWho(d: Json): RawNetwork | null {
  const ip = canonicalIp(str(d.ip));
  if (d.success === false || !ip) return null;
  const conn = (d.connection ?? {}) as Json;
  const tz = (d.timezone ?? {}) as Json;
  const asn = num(conn.asn);
  return {
    ip,
    version: ipVersion(ip),
    isp: str(conn.isp),
    org: str(conn.org),
    asn: asn !== null ? `AS${asn}` : null,
    city: str(d.city),
    region: str(d.region),
    country: str(d.country),
    countryCode: str(d.country_code),
    latitude: num(d.latitude),
    longitude: num(d.longitude),
    timezone: str(tz.id),
    source: "ipwho.is",
  };
}

/** ipapi.co response → RawNetwork. */
export function parseIpApi(d: Json): RawNetwork | null {
  const ip = canonicalIp(str(d.ip));
  if (d.error || !ip) return null;
  return {
    ip,
    version: ipVersion(ip),
    isp: null,
    org: str(d.org),
    asn: str(d.asn),
    city: str(d.city),
    region: str(d.region),
    country: str(d.country_name),
    countryCode: str(d.country_code),
    latitude: num(d.latitude),
    longitude: num(d.longitude),
    timezone: str(d.timezone),
    source: "ipapi.co",
  };
}

function safeDecode(v: string | null): string | null {
  if (!v) return null;
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

/** Geo data from the hosting platform (Vercel headers). No ISP available. */
export function fromPlatformHeaders(req: Request, ip: string): RawNetwork {
  const h = req.headers;
  const coord = (name: string) => {
    const raw = h.get(name);
    const n = Number(raw);
    return raw?.trim() && Number.isFinite(n) ? n : null;
  };
  const code = str(h.get("x-vercel-ip-country"));
  let country: string | null = code;
  if (code) {
    try {
      country = new Intl.DisplayNames(["en"], { type: "region" }).of(code.toUpperCase()) ?? code;
    } catch {
      /* keep code */
    }
  }
  return {
    ip,
    version: ipVersion(ip),
    isp: null,
    org: null,
    asn: null,
    city: safeDecode(h.get("x-vercel-ip-city")),
    region: str(h.get("x-vercel-ip-country-region")),
    country,
    countryCode: code,
    latitude: coord("x-vercel-ip-latitude"),
    longitude: coord("x-vercel-ip-longitude"),
    timezone: str(h.get("x-vercel-ip-timezone")),
    source: "platform",
  };
}

function matches(info: RawNetwork | null, expected: string | null): info is RawNetwork {
  return !!info && !isPrivateIp(info.ip) && (!expected || info.ip === expected);
}

const pending = new Map<string, Promise<RawNetwork | null>>();

async function providerLookup(ip: string | null): Promise<RawNetwork | null> {
  const who = await getJson(`https://ipwho.is/${ip ?? ""}`, { timeoutMs: 3500 });
  const first = who ? parseIpWho(who) : null;
  const valid = matches(first, ip) ? first : null;
  if (valid?.isp || valid?.org) return valid;
  const api = await getJson(`https://ipapi.co/${ip ? ip + "/" : ""}json/`, { timeoutMs: 3500 });
  const second = api ? parseIpApi(api) : null;
  if (!matches(second, ip)) return valid;
  if (!valid || valid.ip !== second.ip) return second;
  return networkProfile({ ...valid, org: second.org, asn: valid.asn ?? second.asn }, second);
}

/**
 * Look up the caller's IP, ISP and location.
 * The IP only comes from trusted platform headers and is validated with net.isIP
 * before it is placed in an upstream URL. Only a local preview may fall back to its own public IP. Results are cached per IP for 10 minutes.
 */
export async function lookupNetwork(req: Request): Promise<RawNetwork | null> {
  const ip = getClientIp(req);
  const publicIp = ip && !isPrivateIp(ip) ? ip : null;
  const local = process.env.VERCEL !== "1" && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(req.url).hostname);
  if (!publicIp && !local) return null;
  const platform = publicIp ? fromPlatformHeaders(req, publicIp) : null;
  const cacheKey = publicIp ?? "self";
  let result = cache.get(cacheKey);
  if (!result) {
    let request = pending.get(cacheKey);
    if (!request) {
      request = providerLookup(publicIp).finally(() => pending.delete(cacheKey));
      pending.set(cacheKey, request);
    }
    const info = await request;
    if (!info) return platform && networkProfile(platform, null);
    if (publicIp && (info.isp || info.org)) cache.set(cacheKey, info);
    result = info;
  }
  const merged = networkProfile(result, platform);
  return publicIp ? merged : { ...merged, source: "local-preview" };
}
