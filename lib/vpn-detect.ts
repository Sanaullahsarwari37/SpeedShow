import { networkSignals, isCrawlerUserAgent, type IpapiFlags } from "@/lib/network-signals";
import { getJson, TtlCache } from "@/lib/http";
import type { RawNetwork, VpnInfo } from "@/lib/types";

/**
 * VPN / proxy detection (informational: the speed test always runs, the
 * page just tells the visitor that results reflect the VPN server).
 *  1. ipapi.is flags (is_vpn, is_proxy, is_tor, is_datacenter); optional IPAPI_KEY.
 *  2. Network-name heuristics on the ISP / organisation.
 * Lookups fail open (no notice). VPN_CHECK=off skips the lookup entirely.
 */

export const vpnCheckEnabled = () => (process.env.VPN_CHECK ?? "").toLowerCase() !== "off";
const pending = new Map<string, Promise<IpapiFlags | null>>();
const flagsCache = new TtlCache<IpapiFlags>(10 * 60_000);

/** ipapi.is flags for an IP (call early so it runs in parallel with the ISP lookup). */
export function fetchFlags(ip: string): Promise<IpapiFlags | null> {
  const cached = flagsCache.get(ip);
  if (cached) return Promise.resolve(cached);
  const active = pending.get(ip);
  if (active) return active;
  const key = process.env.IPAPI_KEY;
  const request = getJson<IpapiFlags>(`https://api.ipapi.is/?q=${encodeURIComponent(ip)}${key ? `&key=${encodeURIComponent(key)}` : ""}`, {
    timeoutMs: 2500,
  }).then((flags) => {
    if (flags && typeof flags.is_vpn === "boolean") flagsCache.set(ip, flags);
    return flags;
  }).finally(() => pending.delete(ip));
  pending.set(ip, request);
  return request;
}

export async function detectVpn(
  info: Pick<RawNetwork, "ip" | "isp" | "org">,
  userAgent: string | null,
  prefetched?: Promise<IpapiFlags | null>,
): Promise<VpnInfo> {
  if (!vpnCheckEnabled() || !info.ip || isCrawlerUserAgent(userAgent)) return { detected: false, reasons: [] };

  const flags = await (prefetched ?? fetchFlags(info.ip));
  return networkSignals(flags, [info.isp, info.org]);
}
