import assert from "node:assert/strict";
import { chooseServer, latencyStats, LOW_LIMIT, nextUploadSize, PayloadBudget, streamTarget } from "../lib/measurement.ts";
import test from "node:test";
import { RecentFlow, StabilityWindow, TransferEstimate } from "../lib/transfer.ts";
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

test("parallel transfers and retries cannot exceed the low-data payload budget", () => {
  const budget = new PayloadBudget(LOW_LIMIT);
  assert.deepEqual([3000000, 1700000, 500000, 500000].map(n => budget.take(n)), [3000000, 1700000, 300000, 0]);
  assert.equal(budget.remaining, 0);
});

test("idle median resists outliers and jitter never bridges a missing probe", () => {
  assert.deepEqual(latencyStats([10, 12, null, 990, 994]), { latency: 501, jitter: 3, missed: 1, probes: 5 });
  assert.equal(latencyStats([10, null, 11, null, 900]).jitter, null);
  assert.equal(latencyStats([10, 11, 900]).latency, 11);
  assert.throws(() => latencyStats([10, null, 12]), /Too few/);
});

test("only a failed or severely delayed primary switches to the limited server", () => {
  const edge = { ms: 50 };
  assert.equal(chooseServer(null, edge), edge);
  assert.equal(chooseServer(null, null), null);
  assert.equal(chooseServer({ ms: 390 }, edge).ms, 390);
  assert.equal(chooseServer({ ms: 500 }, edge), edge);
  assert.equal(chooseServer({ ms: 500 }, null).ms, 500);
});

test("stream counts respond to throughput and stay bounded on limited transfers", () => {
  assert.deepEqual([1, 2, 10, 40, 150, 1000].map(n => streamTarget(n, false)), [1, 2, 4, 6, 8, 8]);
  assert.equal(streamTarget(1000, true), 3);
});

test("a fast download cannot mask slow upload or irregular ping", () => {
  const r = rateConnection({ download: 150, latency: 155, loadedDown: null, loadedUp: null, upload: 1, jitter: 41 });
  assert.match(r.blurb, /Limited upload/);
  assert.match(r.blurb, /Timing varies/);
  assert.match(r.blurb, /High ping/);
});

test("upload excludes slow startup, rejects failed confirmations and retains later stalls", () => {
  const up = new TransferEstimate("upload");
  up.confirm(200, 10000, 500);
  up.confirm(200, 20000, 1500);
  up.confirm(200, 500000, 2000);
  up.confirm(503, 800000, 2200);
  up.confirm(200, 500000, 2500);
  assert.equal(up.sample(2600, 3000000), 8);
  assert.equal(up.sample(3500, 3000000), 4);
});

test("a flat cumulative estimate cannot hide a recent slowdown", () => {
  const flow = new RecentFlow();
  assert.equal(flow.matches(1000, 1000000, 8), false);
  assert.equal(flow.matches(3000, 3000000, 8), true);
  assert.equal(flow.matches(5000, 4000000, 8), false);
  assert.equal(flow.matches(7000, 4000000, 8), false);
});

test("parallel upload acknowledgements exclude the complete warm-up burst", () => {
  const up = new TransferEstimate("upload");
  for (const t of [100, 1100, 1105, 1110]) up.confirm(204, 100000, t);
  assert.equal(up.confirm(204, 100000, 500), false);
  assert.equal(up.confirm(200, NaN, 1150), false);
  assert.equal(up.confirm(NaN, 100000, 1200), false);
  up.confirm(200, 500000, 2100);
  assert.equal(up.sample(2100, 0), 4);
  assert.equal(streamTarget(4, false, true), 3);
  assert.equal(streamTarget(4, false), 2);
});

test("staggered acknowledgement windows smooth bursts while counting pauses", () => {
  const up = new TransferEstimate("upload");
  up.confirm(200, 1000, 0);
  for (let t = 1000; t <= 6000; t += 500) up.confirm(204, 500000, t);
  assert.equal(up.sample(6000, 0), 8);
  assert.equal(up.sample(6250, 0), 8);
  assert.ok(up.sample(7500, 0) < 7);
});

test("high latency allows more warm-up and does not force tiny uploads", () => {
  const down = new TransferEstimate("download", 400);
  down.sample(100, 1);
  assert.equal(down.sample(1500, 100000), null);
  assert.equal(down.sample(2500, 250000), null);
  assert.equal(down.sample(3500, 1250000), 8);
  assert.equal(streamTarget(1.5, false, true, 150), 2);
  assert.notEqual(nextUploadSize(64000, 850, 150, 0), nextUploadSize(64000, 850, 150, 1));
  assert.equal(nextUploadSize(16000, 900, 800), 128000);
  assert.equal(nextUploadSize(32000000, 10, 100), 32000000);
  assert.equal(nextUploadSize(4000, 8000, 50), 4000);
});
