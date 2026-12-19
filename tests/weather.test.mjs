import assert from "node:assert/strict";
import test from "node:test";
import { forecastWindow, normalizeWeather, precipOutlook } from "../lib/weather.ts";

const today = "2026-12-19";
const at = (time) => ({ time: today + "T" + time });
const raw = {
  current: { ...at("00:15"), temp: 5, code: 3, isDay: false },
  hourly: [{ ...at("00:00"), temp: 4 }, at("01:00")],
  daily: [{ date: "2026-12-18" }, { date: today }],
  nowcast: ["00:15", "00:30", "02:15", "02:30"].map(at),
};

test("local midnight drops yesterday, expired intervals and intervals beyond two hours", () => {
  const view = forecastWindow(raw, at("00:18").time);
  assert.deepEqual(view.daily, [{ date: today }]);
  assert.deepEqual(view.nowcast, [at("00:30"), at("02:15")]);
  assert.equal(view.hourly[0].temp, 5);
  assert.equal(raw.hourly[0].temp, 4);
  assert.equal(view.stale, false);
});

test("expired forecasts never recycle past hourly readings", () => {
  const view = forecastWindow(raw, at("04:00").time);
  assert.equal(view.stale, true);
  assert.deepEqual(view.hourly, []);
  assert.deepEqual(view.nowcast, []);
});

test("missing weather fields do not simulate clear skies and calm winds", () => {
  assert.equal(normalizeWeather({ timezone: "UTC", current: { ...at("00:15"), temperature_2m: 12 } }, 0, 0), null);
});

test("precipitation outlook includes this hour and respects brief snow forecasts", () => {
  const hour = { ...at("00:00"), precip: 0, precipProb: 40, code: 71 };
  assert.match(precipOutlook([hour], String), /snow this hour/);
  assert.match(precipOutlook([], String, [{ ...hour, precip: 1 }]), /Snow expected through/);
});
