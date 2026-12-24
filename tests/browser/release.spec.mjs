import { expect, test } from "@playwright/test";

const network = {
  ip: "2001:db8:1234:5678:9abc:deff:aaaa:bbbb", version: 6,
  city: "Kabul", country: "Afghanistan", latitude: 34.53, longitude: 69.17,
  org: "Example network", timezone: "Asia/Kabul", source: "test",
  vpn: { detected: false, reasons: [] },
};
const edge = "https://speed.cloudflare.com/**";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const probes = new WeakMap();

test.beforeEach(async ({ page }) => {
  // Never run a real bandwidth test or send CI location data to a provider.
  probes.set(page, []);
  page.on("request", request => {
    if (request.url().startsWith("https://speed.cloudflare.com/")) probes.get(page).push(request.url());
  });
  await page.route(edge, route => route.abort());
  await page.route("**/api/network", route => route.fulfill({ json: network }));
  await page.route("**/api/weather?*", route => route.fulfill({ status: 502, json: { error: "Unavailable" } }));
  await page.route("**/api/geocode?*", route => route.fulfill({ json: { results: [] } }));
});

async function open(page, path = "/") {
  await page.goto(path);
  await expect(page.locator("#network")).toContainText(network.org);
}

test("the glass selector follows system changes only in System mode", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await open(page, "/#network");
  const rail = page.getByRole("radiogroup", { name: "Colour theme" });
  const system = rail.getByRole("radio", { name: "System mode" });
  const root = page.locator("html");
  await expect(rail.getByRole("radio")).toHaveCount(3);
  await expect(system).toBeChecked();
  await expect(root).toHaveClass(/dark/);
  const expectLensAligned = async () => {
    const selected = await rail.getByRole("radio", { checked: true }).boundingBox();
    const lens = await rail.locator(".lens").boundingBox();
    expect(Math.abs(lens.x + lens.width / 2 - selected.x - selected.width / 2)).toBeLessThan(1);
    expect(Math.abs(lens.y + lens.height / 2 - selected.y - selected.height / 2)).toBeLessThan(1);
  };
  await expectLensAligned();
  await system.press("ArrowRight");
  await expect(rail.getByRole("radio", { name: "Light mode" })).toBeChecked();
  await expect(root).toHaveClass(/light/);
  await page.emulateMedia({ colorScheme: "light" });
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(root).toHaveClass(/light/);
  await page.setViewportSize({ width: 320, height: 730 });
  await expectLensAligned();
  await page.getByRole("link", { name: "Speed test", exact: true }).click();
  await expect.poll(async () => {
    const header = await page.locator("header").boundingBox();
    const title = await page.locator("h1").boundingBox();
    return title.y - header.y - header.height;
  }).toBeGreaterThan(0);
  await rail.getByRole("radio", { name: "Dark mode" }).click();
  await expectLensAligned();
  await page.setViewportSize({ width: 1280, height: 800 });
  await system.click();
  await expect(root).toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(root).toHaveClass(/light/);
  await expect(system).toBeChecked();
});

test("mobile theme, speed units and low-data preference survive reload", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.emulateMedia({ colorScheme: "light" });
  await open(page);
  await button(page, "Details").click();
  await page.getByRole("switch", { name: "Low data" }).click();
  await page.getByRole("radio", { name: "Dark mode" }).click();
  await page.getByRole("radio", { name: "MB/s" }).click();
  await page.reload();
  await expect(page.getByRole("radio", { name: "Dark mode" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "MB/s" })).toBeChecked();
  await expect(page.locator(".meter-well")).toContainText("Up to 10 MB");
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    const overflow = await page.locator("header, header a, header button, #test dt, #network dd").evaluateAll(
      nodes => nodes.filter(n => n.scrollWidth > n.clientWidth + 2 ||
        n.getBoundingClientRect().right > document.documentElement.clientWidth + 1).map(n => n.outerHTML.slice(0, 80))
    );
    expect(overflow).toEqual([]);
    const dial = await page.locator(".meter-well svg[viewBox='0 0 440 340']").boundingBox();
    const start = await button(page, "Start test").boundingBox();
    expect(start.y).toBeGreaterThanOrEqual(dial.y + dial.height);
  }
});

test("network deep link masks IPv6 and preserves details after a failed refresh", async ({ page }) => {
  await open(page, "/#network");
  const card = page.locator("#network");
  await expect(card).not.toContainText(network.ip);
  await button(page, "Show IP address").click();
  await expect(card).toContainText(network.ip);
  await page.route("**/api/network", route => route.fulfill({ status: 502, json: { error: "Unavailable" } }));
  await button(page, "Refresh connection details").click();
  await expect(card).toContainText("last known connection");
  await expect(card).not.toContainText(network.ip);
  await expect(button(page, "Cancel auto-start")).toHaveCount(0);
  expect(probes.get(page)).toEqual([]);
});

test("weather link recovers from an outage and opens the sky chart on demand", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, "/#weather");
  const weather = page.locator("#weather");
  await expect(weather).toContainText("Weather isn't loading");
  await page.route("**/api/weather?*", route => {
    const now = new Date();
    const time = new Date(now.getTime() + 16200000).toISOString().slice(0, 16);
    return route.fulfill({ json: {
      latitude: network.latitude, longitude: network.longitude, timezone: network.timezone, utcOffsetSec: 16200,
      updatedAt: now.toISOString(), daily: [], hourly: [], nowcast: [], air: null,
      current: { time, temp: 4, code: 71, isDay: true, humidity: 80, windKmh: 5, windDir: 90, pressure: 1012, cloudCover: 90 },
    } });
  });
  await weather.getByRole("button", { name: "Try again" }).click();
  await expect(weather).toContainText("Kabul");
  const chart = weather.getByRole("img", { name: /^Sun and moon today/ });
  await expect(chart).toHaveCount(0);
  await weather.getByText("Sun & moon", { exact: true }).click();
  await expect(chart).toBeVisible();
  await expect(weather.locator(".precip.snow")).toBeAttached();
  await expect(weather.locator("[data-sky-body]")).toHaveCount(0);
  const slider = weather.getByRole("slider", { name: "Sky preview time" });
  await slider.press("Home");
  await expect(slider).toHaveValue("0");
  await slider.press("ArrowRight");
  await expect(slider).toHaveValue("1");
  await expect(chart).toHaveAttribute("aria-label", /12:01 AM/);
  await weather.getByRole("button", { name: "Now", exact: true }).click();
  await expect(weather.getByRole("button", { name: "Now", exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await expect(button(page, "Cancel auto-start")).toHaveCount(0);
  expect(probes.get(page)).toEqual([]);
});

test("switching to cellular during the countdown cancels the full transfer", async ({ page }) => {
  await page.addInitScript(() => {
    const link = Object.assign(new EventTarget(), { type: "wifi", saveData: false });
    Object.defineProperty(navigator, "connection", { value: link, configurable: true });
  });
  await open(page);
  await expect(button(page, "Cancel auto-start")).toBeVisible();
  await page.evaluate(() => {
    navigator.connection.type = "cellular";
    navigator.connection.dispatchEvent(new Event("change"));
  });
  await expect(page.locator(".meter-well")).toContainText("Up to 10 MB");
  // Exercise the entire original four-second countdown, not just its label.
  await page.waitForTimeout(4300);
  expect(probes.get(page)).toEqual([]);
});

test("offline manual start gives immediate feedback without probing", async ({ page, context }) => {
  await open(page, "/#network");
  await context.setOffline(true);
  await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
  await button(page, "Start test").click();
  await expect(page.locator("#test").getByRole("alert")).toContainText("offline");
  expect(probes.get(page)).toEqual([]);
});

async function runLowDataTest(page, uploadStatus, contentType = "application/octet-stream", delay = 0) {
  const transferred = { download: 0, upload: 0 };
  await page.route(edge, async route => {
    const request = route.request();
    const headers = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, GET, OPTIONS" };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (request.method() === "POST") {
      transferred.upload += request.postDataBuffer().length;
      return route.fulfill({ status: uploadStatus, headers, contentType });
    }
    const size = Number(new URL(request.url()).searchParams.get("bytes"));
    if (size && delay) await new Promise(resolve => setTimeout(resolve, delay));
    transferred.download += size;
    return route.fulfill({ headers, body: Buffer.alloc(size), contentType: "application/octet-stream" });
  });
  await open(page, "/#network");
  await button(page, "Details").click();
  await page.getByRole("switch", { name: "Low data" }).click();
  await button(page, "Start test").click();
  await expect(button(page, "Test again")).toBeVisible({ timeout: 20000 });
  return transferred;
}

test("a low-data run completes inside the per-direction budgets", async ({ page }) => {
  const transferred = await runLowDataTest(page, 204);
  await expect(button(page, "Share")).toBeVisible({ timeout: 20000 });
  for (const bytes of Object.values(transferred)) {
    expect(bytes).toBeGreaterThan(0);
    expect(bytes).toBeLessThanOrEqual(5_000_000);
  }
  await button(page, "Test again").click();
  await button(page, "Stop test").click();
  await expect(button(page, "Start test")).toBeVisible();
});

test("failed uploads keep the download without publishing a complete result", async ({ page }) => {
  const { upload } = await runLowDataTest(page, 503);
  expect(upload).toBeGreaterThan(0);
  expect(upload).toBeLessThanOrEqual(5_000_000);
  await expect(page.locator("#test dl").first()).toContainText(/Download.*\d.*bps/);
  await expect(page.locator("#test dl").first()).toContainText("Unavailable");
  await expect(button(page, "Share")).toHaveCount(0);
});

test("an HTML login page cannot confirm an upload", async ({ page }) => {
  await runLowDataTest(page, 200, "text/html");
  await expect(page.locator("#test dl").first()).toContainText("Unavailable");
  await expect(button(page, "Share")).toHaveCount(0);
});

test("keyboard focus opens metric help and Escape dismisses it", async ({ page }) => {
  await open(page, "/#network");
  await button(page, "About Download").focus();
  await page.keyboard.press("Tab");
  await expect(button(page, "About Upload")).toBeFocused();
  await expect(page.getByRole("tooltip")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toBeHidden();
});

test("published pages have a single heading and consistent canonical URLs", async ({ page }) => {
  for (const path of ["/", "/privacy"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    if (process.env.NEXT_PUBLIC_SITE_URL) {
      const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
      expect(new URL(canonical).href).toBe(new URL(path, process.env.NEXT_PUBLIC_SITE_URL).href);
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", canonical);
    }
  }
  const missing = await page.goto("/missing-release-test-page");
  expect(missing.status()).toBe(404);
  await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
});

test("fallback API accepts zero-byte probes and bounds transfers", async ({ request }) => {
  const headers = { "Sec-Fetch-Site": "same-origin", "X-SpeedShow": "1" };
  for (const query of ["", "?bytes=-1", "?bytes=250001", "?bytes="]) {
    expect((await request.get("/api/speed" + query, { headers })).status()).toBe(400);
  }
  for (const bytes of [0, 250000]) {
    const res = await request.get("/api/speed?bytes=" + bytes, { headers });
    expect(res.status()).toBe(200);
    expect((await res.body()).length).toBe(bytes);
    expect(res.headers()["cache-control"]).toContain("no-store");
  }
  const upload = await request.post("/api/speed", { headers, data: Buffer.alloc(1024) });
  expect(upload.status()).toBe(204);
});

test.describe("touch targets", () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 780 } });

  test("the full theme track accepts taps, including the rim", async ({ page }) => {
    await open(page, "/#network");
    const rail = page.getByRole("radiogroup", { name: "Colour theme" });
    const box = await rail.boundingBox();
    for (const [name, fraction] of [["Dark", 5/6], ["Light", 1/2], ["System", 1/6]]) {
      const x = box.x + box.width * fraction;
      if (name === "Light") await page.mouse.click(x, box.y + 2);
      else await page.touchscreen.tap(x, box.y + 2);
      await expect(rail.getByRole("radio", { name: name + " mode" })).toBeChecked({ timeout: 1500 });
    }
  });

  test("a tap can start, stop and immediately restart the test", async ({ page }) => {
    await open(page, "/#network");
    await page.getByRole("link", { name: "Speed test", exact: true }).tap();
    for (let i = 0; i < 2; i++) {
      await button(page, "Start test").tap();
      await button(page, "Stop test").tap();
      await expect(button(page, "Start test")).toBeVisible();
    }
  });
});

test("holding Start through the countdown does not turn the click into Stop", async ({ page }) => {
  await page.route(edge, route => route.fulfill({
    status: 200, headers: { "access-control-allow-origin": "*" }, body: "",
  }));
  await open(page);
  await expect(page.locator(".meter-well")).toContainText("Starts in 1s");
  const start = button(page, "Start test");
  await start.hover();
  await page.mouse.down();
  await page.waitForTimeout(1200);
  await page.mouse.up();
  await expect(button(page, "Stop test")).toBeVisible({ timeout: 800 });
  await button(page, "Stop test").click();
});

test.describe("mobile motion", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 }, reducedMotion: "no-preference" });

  test("the live number interpolates between download samples and settles at the final result", async ({ page }) => {
    await page.addInitScript(() => {
      const readings = new Set();
      window.readings = readings;
      function track() {
        const dial = document.querySelector(".meter-well svg[viewBox='0 0 440 340']");
        if (dial?.textContent.includes("Download")) readings.add(dial.querySelector('[y="230"]').textContent);
        if (!dial?.textContent.includes("Upload")) requestAnimationFrame(track);
      }
      requestAnimationFrame(track);
    });
    await runLowDataTest(page, 204, "application/octet-stream", 480);
    const stats = await page.evaluate(() => ({
      changes: window.readings.size,
      blurLayers: [...document.querySelectorAll("header *, #test *")].filter(el => getComputedStyle(el).backdropFilter !== "none").length,
    }));
    expect(stats.blurLayers).toBe(0);
    await expect(button(page, "Share")).toBeVisible();
    expect(stats.changes).toBeGreaterThan(12);
    const final = await page.locator("#test dl dd").first().textContent();
    const dial = page.locator(".meter-well svg[viewBox='0 0 440 340']");
    await expect(dial).toContainText(final.replace(" ", ""));
    await expect(page.locator(".lens")).toHaveCSS("transition-duration", "0.22s");
    await page.getByRole("link", { name: "Connection", exact: true }).tap();
    await expect(page.locator("#network")).toBeInViewport();
    await expect(page.locator("html")).not.toHaveClass(/js-reveal/);
  });

  test("a throttled swipe crosses weather without repeated section layout reads", async ({ page }) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    await page.route("**/api/weather?*", async route => {
      await pending;
      const now = new Date();
      const local = i => new Date(now.getTime() + 16200000 + i * 3600000).toISOString().slice(0, 16);
      const current = { time: local(0), temp: 4, code: 71, isDay: true, humidity: 80, windKmh: 5, windDir: 90, pressure: 1012, cloudCover: 90 };
      await route.fulfill({ json: {
        latitude: network.latitude, longitude: network.longitude, timezone: network.timezone, utcOffsetSec: 16200,
        updatedAt: now.toISOString(), nowcast: [], air: null, current,
        daily: Array.from({ length: 10 }, (_, i) => ({ date: local(i * 24).slice(0, 10), code: 71, max: 5, min: -2, precipProb: 95 })),
        hourly: Array.from({ length: 25 }, (_, i) => ({ ...current, time: local(i).slice(0, 14) + "00", precipProb: 95 })),
      } });
    });
    await open(page, "/#weather");
    const weather = page.locator("#weather");
    const height = () => weather.evaluate(el => el.offsetHeight);
    const placeholder = await height();
    release();
    await expect(weather.locator(".sky-panel")).toBeVisible();
    const loaded = await height();
    expect(Math.abs(placeholder - loaded)).toBeLessThan(100);
    const active = page.locator('nav a[aria-current="location"]');
    await expect(active).toHaveText("Weather");
    await expect(page.locator("header")).toHaveCSS("backdrop-filter", "none");
    await page.evaluate(() => {
      window.scrollStats = { reads: 0, events: 0, start: scrollY };
      window.addEventListener("scroll", () => window.scrollStats.events++, { passive: true });
      for (const section of document.querySelectorAll("#test, #weather, #network")) {
        const measure = section.getBoundingClientRect.bind(section);
        section.getBoundingClientRect = () => { window.scrollStats.reads++; return measure(); };
      }
    });
    const touch = (type, y) => cdp.send("Input.dispatchTouchEvent", {
      type, touchPoints: y ? [{ x: 190, y }] : [],
    });
    await touch("touchStart", 720);
    for (let i = 1; i <= 18; i++) await touch("touchMove", 720 - 26 * i);
    await expect(weather.locator(".precip > i").first()).toHaveCSS("animation-play-state", "paused");
    await touch("touchEnd");
    await page.waitForFunction(() => window.scrollStats.events >= 4);
    const stats = await page.evaluate(() => ({ ...window.scrollStats, moved: scrollY - window.scrollStats.start }));
    await expect(weather.locator(".precip > i").first()).toHaveCSS("animation-play-state", "running");
    expect(stats.moved).toBeGreaterThan(100);
    expect(stats.reads).toBeLessThan(6);
    for (const name of ["Connection", "Speed test"]) {
      await page.getByRole("link", { name, exact: true }).tap();
      await expect(active).toHaveText(name);
    }
  });
});
