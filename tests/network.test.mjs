import assert from "node:assert/strict";
import test from "node:test";
import { canonicalIp, getClientIp, isPrivateIp } from "../lib/ip.ts";
import { networkProfile } from "../lib/network-profile.ts";
import { networkSignals } from "../lib/network-signals.ts";

test("canonical addresses match across IPv6 spellings and mapped IPv4 forms", () => {
  assert.equal(canonicalIp("2606:4700:0000:0000:0000:0000:0000:1111"), "2606:4700::1111");
  assert.equal(canonicalIp("::ffff:808:808"), "8.8.8.8");
  assert.equal(canonicalIp("::ffff:8.8.8.8"), "8.8.8.8");
  assert.equal(canonicalIp("not an IP"), null);
  assert.equal(canonicalIp("fe80::1%eth0"), null);
});

test("private, local and documentation addresses stay out of ISP queries", () => {
  for (const ip of ["::ffff:c0a8:101", "::ffff:127.0.0.1", "0:0:0:0:0:0:0:1", "fe80::1", "fc00::1",
    "100.64.0.1", "192.0.2.10", "198.51.100.5", "203.0.113.1", "2001:db8::1", "ff02::1"]) {
    assert.equal(isPrivateIp(ip), true, ip);
  }
  assert.equal(isPrivateIp("2606:4700::1111"), false);
  assert.equal(isPrivateIp("1.1.1.1"), false);
});

test("platform address has priority and header lists use the first valid caller position", () => {
  const headers = { "x-vercel-forwarded-for": "1.1.1.1", "x-forwarded-for": "8.8.8.8, 10.0.0.2" };
  assert.equal(getClientIp(new Request("https://example.org", { headers })), "1.1.1.1");
  delete headers["x-vercel-forwarded-for"];
  assert.equal(getClientIp(new Request("https://example.org", { headers })), "8.8.8.8");
});

const provider = { city: "Kabul", countryCode: "AF", latitude: 34.5, longitude: 69.2, timezone: "Asia/Kabul", isp: "Test ISP" };
const platform = { city: "London", countryCode: "GB", latitude: 51.5, longitude: 0, timezone: "Europe/London" };
test("fallback coordinates and place labels stay together", () => {
  const result = networkProfile({ ...provider, longitude: null }, platform);
  assert.equal(result.latitude, 51.5);
  assert.equal(result.longitude, 0);
  assert.equal(result.city, "London");
  assert.equal(result.timezone, "Europe/London");
  assert.equal(result.isp, provider.isp);
  assert.equal(networkProfile(provider, platform).city, "Kabul");
});
test("invalid coordinates drop as a pair and invalid time zones are unavailable", () => {
  const info = networkProfile({ ...provider, latitude: 93, timezone: "Invalid/Zone" }, null);
  assert.deepEqual([info.latitude, info.longitude, info.timezone], [null, null, null]);
});
test("a hosting provider alone never implies a VPN", () => {
  assert.equal(networkSignals(null, ["DigitalOcean"]).detected, false);
  assert.equal(networkSignals({ is_datacenter: true }, ["M247"]).detected, false);
  assert.equal(networkSignals({ is_vpn: "false" }, []).detected, false);
  assert.equal(networkSignals({ is_vpn: false }, ["VPN"]).detected, false);
  assert.equal(networkSignals({ is_proxy: true }, []).detected, true);
  assert.equal(networkSignals({ is_tor: true }, []).detected, true);
  assert.equal(networkSignals(null, ["Mullvad"]).detected, true);
});
