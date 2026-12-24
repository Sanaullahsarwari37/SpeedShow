import { defineConfig } from "@playwright/test";
import config from "./playwright.config.mjs";

export default defineConfig(config, {
  testDir: "./tests/benchmarks",
  timeout: 60000,
  use: { trace: "off" },
});
