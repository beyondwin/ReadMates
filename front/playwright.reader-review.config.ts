import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

export default defineConfig({
  ...base,
  testMatch: ["tests/e2e/reader-review.ts"],
  workers: 1,
  retries: 0,
  fullyParallel: false,
  timeout: 90_000,
  outputDir: "../.tmp/reader-review",
  use: { ...base.use, contextOptions: { reducedMotion: "reduce" }, deviceScaleFactor: 1, trace: "off" },
});
