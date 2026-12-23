import { existsSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { freshForecast, precipitationTotal, precipitationType, usableForecast, forecastInstant, iconName, AQI_BANDS, UV_BANDS, bandIndex, rangePercent, forecastWindow, normalizeWeather, precipOutlook } from "../lib/weather.ts";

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
  assert.deepEqual(view.nowcast, [at("00:30")]); // Stop at the missing 00:45 interval.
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
    const hourly = { time: [at("00:00").time, at("01:00").time], temperature_2m: [4, 4], weather_code: [3, 3], precipitation_probability: [10, input] };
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
  assert.equal(precipOutlook([], String, quarters), "Snow changing to rain around 12:45");
});

const current = { ...at("00:15"), temperature_2m: 4, weather_code: 3, relative_humidity_2m: 80,
  wind_speed_10m: 7, wind_direction_10m: 180, pressure_msl: 1010, cloud_cover: 90, is_day: 0 };
const fixture = (hourly) => normalizeWeather({ timezone: "UTC", current, hourly }, 0, 0);

test("precipitation belongs to the hour starting at the displayed time", () => {
  const { hourly } = fixture({ time: ["00:00", "01:00", "02:00"].map(t => at(t).time),
    temperature_2m: [4, 6, 7], weather_code: [3, 71, 3], precipitation: [9, 1.2, 0], precipitation_probability: [10, 100, 0] });
  assert.deepEqual(hourly.map(h => [h.temp, h.code, h.precip, h.precipProb]), [[4, 71, 1.2, 100], [6, 3, 0, 0], [7, 3, null, null]]);
  assert.equal(precipitationTotal(hourly, 2), 1.2);
  assert.equal(precipitationTotal(hourly, 3), null);
});

test("gaps and invalid values do not become zero wind or a dry forecast", () => {
  const data = fixture({ time: [at("00:00").time, at("02:00").time], temperature_2m: [1, 2], weather_code: [2, 3],
    wind_speed_10m: [-2, 0], wind_direction_10m: [361, 0], precipitation: [0, 2], relative_humidity_2m: [104, 0] });
  const h = data.hourly[0];
  assert.deepEqual([h.windKmh, h.windDir, h.humidity, h.precip, data.current.feelsLike], [null, null, null, null, null]);
  assert.equal(data.hourly[1].windKmh, 0);
  assert.equal(precipitationTotal(data.hourly.map(h => ({ ...h, precip: 0 })), 2), null);
});

test("a stale response cannot inject an old temperature or a short-term prediction", () => {
  const view = forecastWindow({ ...raw, stale: true }, at("00:18").time);
  assert.equal(view.hourly[0].temp, 4);
  assert.deepEqual(view.nowcast, []);
});

test("invalid dates and expired provider hours are skipped", () => {
  assert.equal(fixture({time:["2026-12-18T23:00", "2026-02-31T00:00", "bad"],temperature_2m:[1,2,3],weather_code:[1,2,3]}).hourly.length, 0);
  assert.equal(normalizeWeather({ timezone:"UTC", current:{...current, time:"2026-02-31T10:00"} }, 0, 0), null);
});

test("Kabul forecast age uses the local offset and rejects invalid provider timestamps", () => {
  const weather = { ...raw, utcOffsetSec: 16200 };
  const t = forecastInstant(weather);
  assert.equal(freshForecast(weather, t + 1800000), true);
  assert.equal(freshForecast(weather, t + 1800001), false);
  assert.equal(freshForecast({ ...weather, stale: true }, t), false);
  assert.equal(normalizeWeather({ current, timezone: "Asia/Kabul" }, 34, 69), null);
  assert.equal(normalizeWeather({ current, timezone: "Asia/Kabul", utc_offset_seconds: 16200 }, 34, 69).utcOffsetSec, 16200);
});

test("a dry quarter followed by rain reports the shared interval boundary", () => {
  const quarters = [{ ...at("01:15"), precip: 0, code: 3 }, { ...at("01:30"), precip: 0.2, code: 61 }];
  assert.equal(precipOutlook([], t => t.slice(-5), quarters), "Rain starting around 01:15");
});
