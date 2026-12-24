import { randomBytes } from "node:crypto";
import { limit } from "@/lib/http";
import { EDGE_CHUNK } from "@/lib/measurement";

export const dynamic = "force-dynamic";
const payload = randomBytes(EDGE_CHUNK);
const headers = { "Cache-Control": "private, no-store, no-transform", "Content-Type": "application/octet-stream", "X-SpeedShow": "1" };

function guard(req: Request) {
  if (req.headers.get("sec-fetch-site") !== "same-origin" || req.headers.get("x-speedshow") !== "1") {
    return new Response(null, { status: 403 });
  }
  return limit(req, "speed", { capacity: 110, refillPerSec: 2 });
}

export function GET(req: Request) {
  const denied = guard(req);
  if (denied) return denied;
  const raw = new URL(req.url).searchParams.get("bytes");
  if (raw == null || !/^\d+$/.test(raw)) return new Response(null, { status: 400 });
  const bytes = Number(raw);
  if (!Number.isInteger(bytes) || bytes < 0 || bytes > EDGE_CHUNK) return new Response(null, { status: 400 });
  return new Response(payload.subarray(0, bytes), { headers });
}

export async function POST(req: Request) {
  const denied = guard(req);
  if (denied) return denied;
  const bytes = Number(req.headers.get("content-length"));
  if (!Number.isInteger(bytes) || bytes < 1 || bytes > EDGE_CHUNK) return new Response(null, { status: 413 });
  const body = await req.arrayBuffer();
  return new Response(null, { status: body.byteLength === bytes ? 204 : 400, headers });
}
