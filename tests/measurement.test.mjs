import assert from "node:assert/strict";
import test from "node:test";
import { StabilityWindow, TransferEstimate } from "../lib/transfer.ts";
import { formatMs, speedLabel } from "../lib/format.ts";
import { bufferbloatGrade, rateConnection } from "../lib/rating.ts";

test("download skips ramp-up and includes pauses and irregular timer intervals", () => {
  const down = new TransferEstimate("download");
  assert.equal(down.sample(100, 100), null);
  assert.equal(down.sample(1100, 500), null);
  assert.equal(down.sample(2100, 1_000_500), 8);
  assert.equal(down.sample(5100, 1_000_500), 2);
});

test("upload ignores failed responses and unconfirmed browser progress", () => {
  const up = new TransferEstimate("upload");
  assert.equal(up.confirm(403, 500_000), false);
  assert.equal(up.confirm(503, 500_000), false);
  assert.equal(up.sample(1000, 1_000_000), null);
  assert.equal(up.confirm(204, 500_000), true);
  assert.equal(up.confirm(200, 500_000), true);
  assert.equal(up.sample(2000, 3_000_000), 4);
});

test("display units and zero jitter", () => {
  assert.equal(speedLabel(80, "bytes"), "10.0 MB/s");
  assert.equal(speedLabel(0.8, "bytes"), "100 KB/s");
  assert.equal(speedLabel(8000, "bytes"), "1.00 GB/s");
  assert.equal(speedLabel(80), "80.0 Mbps");
  assert.equal(formatMs(0), "0.0");
  assert.equal(formatMs(null), "—");
});

test("latency grades and warnings include upload congestion", () => {
  assert.equal(bufferbloatGrade(8, null), null);
  assert.equal(bufferbloatGrade(8, 38).grade, "B");
  const rating = rateConnection({ download: 100, latency: 8, loadedDown: 9, loadedUp: 230 });
  assert.match(rating.blurb, /lag/);
});

test("a delayed timer, missing sample or speed change cannot end a test early", () => {
  const window = new StabilityWindow();
  const sample = (t, rate = 10) => window.sample(t, rate, 1000, 0.02, 500);
  assert.equal(sample(0), false);
  assert.equal(sample(2000), false);
  assert.equal(sample(2500), false);
  assert.equal(sample(3000), true);
  assert.equal(sample(3200, null), false);
  assert.equal(sample(3500), false);
  assert.equal(sample(4000, 12), false);
  assert.equal(sample(4500), false);
  assert.equal(sample(5000), false);
  assert.equal(sample(5500), true);
});

test("download warm-up starts with received bytes even on a slow connection", () => {
  const down = new TransferEstimate("download");
  assert.equal(down.sample(1100, 0), null);
  assert.equal(down.sample(2200, 1000), null);
  assert.equal(down.sample(3100, 500000), null);
  assert.equal(down.sample(3200, 600000), null);
  assert.equal(down.sample(4200, 1600000), 8);
  assert.equal(down.sample(5200, 1600000), 4);
});

test("only confirmed upload bytes reset the stall clock", () => {
  const upload = new TransferEstimate("upload");
  assert.equal(upload.measuredBytes(100000), 0);
  upload.confirm(503, 100000);
  assert.equal(upload.measuredBytes(200000), 0);
  upload.confirm(200, 100000);
  assert.equal(upload.measuredBytes(300000), 100000);
  assert.equal(new TransferEstimate("download").measuredBytes(500), 500);
});
