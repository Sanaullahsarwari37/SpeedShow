const BASE = "https://speed.cloudflare.com";

export const abortError = () => new DOMException("Aborted", "AbortError");
const nonce = () => Math.random().toString(36).slice(2);

/** Server processing time (ms) from Server-Timing, so ping is network time only. */
function serverTime(res: Response): number {
  const h = res.headers.get("server-timing");
  if (!h) return 0;
  const direct = h.match(/(?:^|,\s*)cfReq(?:uest)?Dur(?:ation)?;\s*dur=([0-9.]+)/i);
  if (direct) return +direct[1];
  let sum = 0;
  for (const m of h.matchAll(/(?:^|,\s*)cfSpeed[a-zA-Z]*;\s*dur=([0-9.]+)/gi)) sum += +m[1];
  return sum;
}

/** `signal`, also aborted after `ms` (a lost packet must not hold up the test). */
function withTimeout(signal: AbortSignal, ms: number) {
  const ctl = new AbortController();
  const stop = () => ctl.abort();
  if (signal.aborted) stop();
  const t = setTimeout(stop, ms);
  signal.addEventListener("abort", stop, { once: true });
  return { signal: ctl.signal, done: () => (clearTimeout(t), signal.removeEventListener("abort", stop)) };
}

/** One empty request; returns its round-trip time (ms) and the serving data centre. Gives up after `timeoutMs`. */
export async function probe(signal: AbortSignal, backup: boolean, timeoutMs = 3000): Promise<{ ms: number; colo: string | null }> {
  const url = downUrl(backup, 0);
  const t0 = performance.now();
  const limit = withTimeout(signal, timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, { headers: requestHeaders(backup), signal: limit.signal, cache: "no-store" });
    if (!res.ok || res.redirected) throw new Error(`HTTP ${res.status}`);
    if ((backup && !res.headers.has("x-speedshow")) || (await res.arrayBuffer()).byteLength) throw new Error("Invalid test response");
  } finally {
    limit.done();
  }
  const wall = performance.now() - t0;
  const server = serverTime(res);
  let ms = wall;
  {
    // Resource Timing isolates request → first byte (no DNS, queueing or body read).
    const entry = performance.getEntriesByName(new URL(url, location.href).href).pop() as PerformanceResourceTiming | undefined;
    if (entry && entry.requestStart > 0 && entry.responseStart > entry.requestStart) ms = entry.responseStart - entry.requestStart;
  }
  const net = ms - server;
  return { ms: net > 1 ? net : ms, colo: res.headers.get("cf-meta-colo") };
}

/** Random, incompressible upload payload (generated once, reused by every upload). */
let payload: Blob | null = null;
export function uploadBlob(): Blob {
  if (payload) return payload;
  const chunk = new Uint8Array(256 * 1024);
  for (let i = 0; i < chunk.length; i += 65536) crypto.getRandomValues(chunk.subarray(i, i + 65536));
  payload = new Blob(Array.from({ length: 128 }, () => chunk));
  return payload;
}

export const requestHeaders = (backup: boolean) => backup ? { "X-SpeedShow": "1" } : undefined;
export const downUrl = (backup: boolean, bytes: number) =>
  (backup ? "/api/speed" : BASE + "/__down") + "?bytes=" + bytes + "&r=" + nonce();

export function sendUpload(body: Blob, backup: boolean, timeout: number, signal: AbortSignal, meter: { add(n: number): void }) {
  return new Promise<number>((resolve, reject) => {
    if (signal.aborted) return reject(abortError());
    const xhr = new XMLHttpRequest();
    xhr.open("POST", (backup ? "/api/speed" : BASE + "/__up") + "?r=" + nonce());
    if (backup) xhr.setRequestHeader("X-SpeedShow", "1");
    xhr.timeout = timeout;
    let sent = 0;
    const abort = () => xhr.abort();
    const finish = (status: number) => {
      signal.removeEventListener("abort", abort);
      resolve(status);
    };
    xhr.upload.onprogress = (e) => {
      meter.add(e.loaded - sent);
      sent = e.loaded;
    };
    xhr.onload = () => {
      if (/text\/html/i.test(xhr.getResponseHeader("Content-Type") ?? "") ||
          (backup && xhr.getResponseHeader("X-SpeedShow") !== "1")) return finish(0);
      if (xhr.status >= 200 && xhr.status < 300) meter.add(body.size - sent);
      finish(xhr.status);
    };
    xhr.onerror = xhr.onabort = xhr.ontimeout = () => finish(0);
    signal.addEventListener("abort", abort, { once: true });
    xhr.send(body);
  });
}
