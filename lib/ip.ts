import { isIP } from "node:net";

/** Normalize equivalent IPv6 spellings, including IPv4-mapped addresses. */
export function canonicalIp(value: string | null): string | null {
  const ip = value?.trim();
  if (!ip || ip.includes("%")) return null;
  if (isIP(ip) === 4) return ip;
  if (isIP(ip) !== 6) return null;
  const v6 = new URL("http://[" + ip + "]/").hostname.slice(1, -1);
  if (!v6.startsWith("::ffff:")) return v6;
  const words = v6.slice(7).split(":");
  if (words.length !== 2) return v6;
  return words.flatMap(word => {
    const n = parseInt(word, 16);
    return [n >> 8, n & 255];
  }).join(".");
}

/**
 * Resolve the caller's IP from platform headers.
 * On Vercel, x-forwarded-for / x-real-ip are set by the platform and cannot be
 * spoofed by clients. Elsewhere, put your reverse proxy in front and make sure
 * it overwrites these headers.
 */
export function getClientIp(req: Request): string | null {
  const h = req.headers;
  const forwarded = h.get("x-forwarded-for")?.split(",")[0] ?? null;
  const candidates = process.env.VERCEL === "1"
    ? [h.get("x-vercel-forwarded-for"), h.get("x-real-ip"), forwarded]
    : [h.get("x-vercel-forwarded-for"), h.get("cf-connecting-ip"), h.get("x-real-ip"), forwarded];
  for (const candidate of candidates) {
    const ip = canonicalIp(candidate);
    if (ip) return ip;
  }
  return null;
}

/** True for loopback / private / link-local / unique-local addresses. */
export function isPrivateIp(value: string): boolean {
  const ip = canonicalIp(value);
  if (!ip) return true;
  const v = isIP(ip);
  if (v === 4) {
    const [a, b, c] = ip.split(".").map(Number);
    return (
      a >= 224 ||
      (a === 192 && b === 0 && c === 2) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113) ||
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    );
  }
  if (v === 6) {
    return ip.startsWith("::") || /^(?:fe[89ab]|f[cd]|ff|2001:db8:)/.test(ip);
  }
  return false;
}

export function ipVersion(ip: string): 4 | 6 | null {
  const v = isIP(ip);
  return v === 4 || v === 6 ? v : null;
}
