import type { VpnInfo } from "@/lib/types";

const HOSTING_LABEL = "Hosting / data-centre network";
const VPN_BRANDS =
  /\b(vpn|proxy|proxies|nordvpn|nordlayer|expressvpn|express\s?vpn|proton\s?vpn|mullvad|surfshark|cyberghost|private\s?internet\s?access|ipvanish|windscribe|tunnelbear|hide\.?me|hotspot\s?shield|purevpn|torguard|vyprvpn|atlas\s?vpn|privadovpn|ivacy|hidemyass|zenmate|perfect\s?privacy|airvpn|ovpn|tefincom)\b/i;

const HOSTING =
  /\b(m247|datacamp|cdn77|packethub|clouvider|performive|frantech|buyvm|digitalocean|linode|akamai\s?connected|vultr|choopa|ovh|hetzner|contabo|leaseweb|quadranet|colocrossing|amazon|aws|google\s?cloud|google\s?llc|microsoft\s?(azure|corporation)|oracle\s?(cloud|corporation)|alibaba|tencent\s?cloud|scaleway|online\s?s\.a\.s|psychz|hostinger|hostwinds|servers?\.com|datacenter|data\s?center|hosting|colo(cation)?|cloud\s?(host|server))\b/i;

const CRAWLER_UA =
  /(googlebot|google-inspectiontool|adsbot-google|bingbot|bingpreview|duckduckbot|slurp|baiduspider|yandex(bot)?|applebot|facebookexternalhit|twitterbot|linkedinbot|slackbot|whatsapp|telegrambot|discordbot|lighthouse|chrome-lighthouse|pagespeed)/i;

export const isCrawlerUserAgent = (ua: string | null | undefined) => !!ua && CRAWLER_UA.test(ua);

export function heuristicReasons(parts: (string | null | undefined)[]): string[] {
  const text = parts.filter(Boolean).join(" ");
  if (VPN_BRANDS.test(text)) return ["VPN / proxy network"];
  if (HOSTING.test(text)) return [HOSTING_LABEL];
  return [];
}

export interface IpapiFlags {
  is_vpn?: boolean;
  is_proxy?: boolean;
  is_tor?: boolean;
  is_datacenter?: boolean;
  is_crawler?: boolean | string;
}

export const isCrawlerFlag = (d: IpapiFlags | null) => !!d?.is_crawler && d.is_crawler !== "false";

export function flagReasons(d: IpapiFlags | null | undefined): string[] {
  if (!d || typeof d !== "object" || isCrawlerFlag(d)) return [];
  const out: string[] = [];
  if (d.is_tor === true) out.push("Tor exit node");
  if (d.is_vpn === true) out.push("VPN");
  if (d.is_proxy === true) out.push("Proxy");
  if (d.is_datacenter === true) out.push(HOSTING_LABEL);
  return out;
}

export function networkSignals(flags: IpapiFlags | null, names: (string | null)[]): VpnInfo {
  const explicit = flagReasons(flags);
  const reasons = explicit.length || isCrawlerFlag(flags) || flags?.is_vpn === false
    ? explicit : heuristicReasons(names);
  return { detected: reasons.some(reason => reason !== HOSTING_LABEL), reasons };
}
