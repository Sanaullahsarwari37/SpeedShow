import { createServer, request as proxyRequest } from "node:http";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { test, expect } from "@playwright/test";

// Serve the production app and two loopback transfer endpoints on one origin.
// Chrome throttles real HTTP bodies. No public speed server or ISP is involved.
function fixture(baseURL) {
  const chunk = randomBytes(65536);
  return createServer((req, res) => {
    const url = new URL(req.url, baseURL);
    if (url.pathname === "/__up") {
      req.on("end", () => res.writeHead(204).end());
      req.resume();
    } else if (url.pathname === "/__down") {
      let remaining = Number(url.searchParams.get("bytes"));
      if (!Number.isSafeInteger(remaining) || remaining < 0 || remaining > 32000000) return res.writeHead(400).end();
      res.writeHead(200, { "content-length": remaining, "cache-control": "no-store" });
      function write() {
        while (remaining > 0) {
          const part = chunk.subarray(0, remaining);
          remaining -= part.length;
          if (!res.write(part)) return res.once("drain", write);
        }
        res.end();
      }
      write();
    } else if (url.pathname.startsWith("/api/")) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ org: "Local benchmark", vpn: { detected: false, reasons: [] } }));
    } else {
      const upstream = proxyRequest(baseURL, { path: url.pathname + url.search }, response => {
        res.writeHead(response.statusCode, response.headers);
        response.pipe(res);
      });
      upstream.on("error", () => res.writeHead(502).end());
      upstream.end();
    }
  });
}

for (const [down, up, latency] of [[8, 4, 40], [24, 8, 80], [6, 1.5, 150]]) {
  test(`standard test at ${down}/${up} Mbps, ${latency} ms`, async ({ page, baseURL }) => {
    const server = fixture(baseURL).listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      await page.addInitScript(() => {
        const local = url => typeof url === "string" ? url.replace("https://speed.cloudflare.com/", "/") : url;
        const fetch = window.fetch.bind(window);
        window.fetch = (url, options) => fetch(local(url), options);
        const open = XMLHttpRequest.prototype.open;
        XMLHttpRequest.prototype.open = function (method, url, ...args) {
          return open.call(this, method, local(url), ...args);
        };
      });
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.setBlockedURLs", { urls: ["*speed.cloudflare.com*"] });
      await page.goto("http://127.0.0.1:" + server.address().port + "/#network");
      await expect(page.locator("#network")).toContainText("Local benchmark");
      await cdp.send("Network.emulateNetworkConditions", {
        offline: false, latency, downloadThroughput: down * 125000, uploadThroughput: up * 125000,
      });
      await page.getByRole("button", { name: "Start test" }).click();
      await expect(page.getByRole("button", { name: "Share", exact: true })).toBeVisible({ timeout: 45000 });
      const values = await page.locator("#test dl").first().locator("dd").allTextContents();
      console.log("Measured", values.join(", "));
      for (const [index, limit] of [down, up].entries()) {
        expect(values[index]).toMatch(/ Mbps$/);
        // Regression guard, not a correction factor. Throttling includes HTTP overhead.
        const ratio = parseFloat(values[index]) / limit;
        expect.soft(ratio).toBeGreaterThan(0.8);
        expect.soft(ratio).toBeLessThan(1.1);
      }
    } finally {
      server.close();
      server.closeAllConnections();
    }
  });
}
