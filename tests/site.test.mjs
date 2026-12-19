import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { resolveSiteUrl } from "../lib/site.ts";
import { markSvg } from "../lib/brand.ts";

test("custom domains take priority and page paths never become the site origin", () => {
  assert.equal(resolveSiteUrl(" https://EXAMPLE.org/path?q=1#test ", "preview.example"), "https://example.org");
  assert.equal(resolveSiteUrl("", "production.example"), "https://production.example");
});

test("invalid or credentialed configuration cannot leak into public metadata", () => {
  assert.equal(resolveSiteUrl("not a URL", "production.example"), "https://production.example");
  assert.equal(resolveSiteUrl("https://user:pass@example.org"), null);
  assert.equal(resolveSiteUrl("javascript:alert(1)"), null);
  assert.equal(resolveSiteUrl(), null);
});

test("the favicon matches the shared brand artwork", () => {
  const favicon = readFileSync(new URL("../app/icon.svg", import.meta.url), "utf8");
  assert.equal(favicon.slice(favicon.indexOf("<svg")).replaceAll("\r\n", "\n").trim(), markSvg().trim());
});
