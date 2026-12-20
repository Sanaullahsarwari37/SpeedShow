import { existsSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { precipitationType, usableForecast, forecastInstant, iconName, AQI_BANDS, UV_BANDS, bandIndex, rangePercent, forecastWindow, normalizeWeather, precipOutlook } from "../lib/weather.ts";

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

test("temperature markers stay on the track, including on an isothermal day", () => {
  assert.equal(rangePercent(-10, -20, 20), 25);
  assert.equal(rangePercent(-50, -10, 3), 0);
  assert.equal(rangePercent(40, 2, 30), 100);
  assert.equal(rangePercent(8, 8, 8), 50);
});

test("category markers agree with the rounded reading, including the last AQI band", () => {
  assert.equal(bandIndex(2.4, UV_BANDS), 0);
  assert.equal(bandIndex(2.5, UV_BANDS), 1);
  assert.equal(bandIndex(11, UV_BANDS), 4);
  assert.equal(bandIndex(300, AQI_BANDS), 4);
  assert.equal(bandIndex(301, AQI_BANDS), 5);
  assert.equal(bandIndex(550, AQI_BANDS), 5);
});

test("an incomplete day cannot produce a zero-degree low or high", () => {
  const current = { ...at("00:15"), temperature_2m: 4, weather_code: 3, relative_humidity_2m: 80,
    wind_speed_10m: 7, wind_direction_10m: 180, pressure_msl: 1010, cloud_cover: 90, is_day: 0 };
  const daily = { time: [today], weather_code: [3], temperature_2m_min: [null], temperature_2m_max: [10] };
  const data = normalizeWeather({ timezone: "UTC", current, daily }, 0, 0);
  assert.deepEqual(data.daily, []);
});

test("unknown precipitation stays distinct from a zero percent forecast", () => {
  const current = { ...at("00:15"), temperature_2m: 4, weather_code: 3, relative_humidity_2m: 80,
    wind_speed_10m: 7, wind_direction_10m: 180, pressure_msl: 1010, cloud_cover: 90, is_day: 0 };
  const daily = { time: [today], weather_code: [3], temperature_2m_min: [0], temperature_2m_max: [10] };
  assert.equal(precipOutlook(Array(12).fill({ precip: 0, precipProb: null }), String), "");
  for (const [input, expected] of [[null, null], [101, null], [0, 0], [75, 75]]) {
    const hourly = { time: [current.time], temperature_2m: [4], weather_code: [3], precipitation_probability: [input] };
    const data = normalizeWeather({ timezone: "UTC", current, hourly, daily: { ...daily, precipitation_probability_max: [input] } }, 0, 0);
    assert.equal(data.daily[0].precipProb, expected);
    assert.equal(data.hourly[0].precipProb, expected);
  }
});

test("snow, freezing precipitation, showers and hail select distinct weather artwork", () => {
  for (const code of [71, 73, 75, 77, 86]) assert.equal(iconName(code), "snow");
  assert.equal(iconName(85, false), "partly-cloudy-night-snow");
  assert.equal(iconName(66), "sleet");
  assert.equal(iconName(99), "hail");
  assert.equal(iconName(95), "thunderstorms-day-rain");
  assert.equal(iconName(-1), "not-available");
});

test("every supported weather code has daytime, nighttime and reduced-motion artwork", () => {
  for (const code of [0,1,2,3,45,48,51,53,55,56,57,61,63,65,66,67,71,73,75,77,80,81,82,85,86,95,96,99]) {
    for (const day of [true, false]) {
      const name = iconName(code, day);
      assert.notEqual(name, "not-available");
      for (const dir of ["", "static/"]) {
        assert.ok(existsSync(new URL("../public/weather-icons/" + dir + name + ".svg", import.meta.url)), name);
      }
    }
  }
});

test("forecast freshness uses the place offset and rejects regressions", () => {
  const latest = { ...raw, utcOffsetSec: 16200 };
  const now = Date.parse("2026-12-18T19:45Z");
  assert.equal(forecastInstant(latest), now);
  assert.equal(usableForecast(latest, undefined, now), true);
  assert.equal(usableForecast(latest, undefined, now + 7 * 3600000), false);
  assert.equal(usableForecast(latest, undefined, now - 3600000), false);
  assert.equal(usableForecast({ ...latest, current: at("00:00") }, latest, now), false);
});

test("precipitation symbols follow the forecast code, not the probability", () => {
  for (const [label, codes] of [
    ["Rain", [61, 63, 65, 80, 81, 82]], ["Snow", [71, 73, 75, 77, 85, 86]],
    ["Drizzle", [51, 53, 55]], ["Freezing", [56, 57, 66, 67]], ["Hail", [96, 99]],
    ["Storm", [95]], [null, [0, 1, 2, 3, 45, 48, 999]],
  ]) {
    for (const code of codes) assert.equal(precipitationType(code), label);
  }
});

test("light snow followed by rain is a transition, not a dry interval", () => {
  const quarters = [{ time: "12:45", code: 85, precip: 0.05 }, { time: "13:00", code: 61, precip: 0.1 }];
  assert.equal(precipOutlook([], String, quarters), "Snow changing to rain around 13:00");
});
