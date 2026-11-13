import { defineConfig, devices } from "@playwright/test";

// THE SUITE THAT CATCHES WHAT I KEEP CATCHING BY HAND.
//
// Every bug found in the last week was discovered by driving a browser manually: a push that silently did not deploy, a
// resize that was read as a move, public pages stuck behind a loading screen, template jobs born overdue, an invitation
// that crashed on a not-null column. All of them are reachable in a few seconds by a test.
//
// These run against whatever BASE_URL is set to, so the same suite proves a deploy or a local build. They are written
// around the demo (no account, no mail) plus the public pages, which means they can run anywhere, anytime, with no
// fixtures to seed and no data to clean up afterwards.
//
//     BASE_URL=https://jollimo.com pnpm test:e2e
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  // One retry: this suite runs against a live deployment over the public internet, so a slow response is a network
  // fact rather than a regression. A test that only passes on the second attempt still shows up in the report.
  retries: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.BASE_URL || "https://jollimo.com",
    // A machine with only the full Chromium (no headless shell) can point at it with CHROME_PATH; CI leaves it unset.
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
    trace: process.env.CI ? "on-first-retry" : "off",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
});
