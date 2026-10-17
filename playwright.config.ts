import { defineConfig, devices } from "@playwright/test";
import { DEV_EMAIL } from "./src/lib/store/fixture";

// Driving the app in a browser.
//
// The harness this project never had. Everything else here is tested by rendering markup and calling
// functions, and that cannot see a gesture, a form posted with no JavaScript, or a page that only
// exists once a client component has hydrated. This can — which is what turns the board's claims from
// reasoned into measured.
//
// The app runs against the in-memory store, signed in by the development login, so the tests need no
// database, no account and no network. THE SUPABASE VARIABLES ARE SET EMPTY rather than left alone:
// Next reads .env.local by itself, and a middleware that still refreshes a session would be a network
// round trip on every request — a test suite that depends on somebody else's server being up.

const PORT = 3210;
const ORIGIN = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "tests/browser",
  // Artifacts OUTSIDE the project directory on purpose: `next dev` watches its own tree, and traces
  // and failure snapshots written into it make the server rebuild in the middle of a test — which is
  // exactly how a server action's response comes back mangled.
  outputDir: "../.playwright-artifacts",
  // One development server and one store in one process, so the tests take turns.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  reporter: [["list"]],
  use: {
    // localhost, not 127.0.0.1: Next treats a request whose host it does not recognise as
    // cross-origin, and a server action posted from another origin is not answered properly.
    baseURL: ORIGIN,
    // Tall enough that the whole board is reachable by a pointer: a drag to something below the window
    // is a drag to nowhere, and a test that cannot reach its target looks exactly like a broken feature.
    viewport: { width: 1600, height: 1200 },
    trace: "retain-on-failure",
  },
  // Wide enough for the tray and three day columns, which is what the board is: a browser that cannot
  // show the whole board would test a scrolled board instead.
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1600, height: 1200 } } },
  ],
  webServer: {
    command: `npx next dev --port ${PORT}`,
    url: `${ORIGIN}/api/whereami`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      JOLLIMO_DEV_STORE: "memory",
      JOLLIMO_DEV_LOGIN: DEV_EMAIL,
      // No provider in a test run and no network: the outbox answers "sent", so the invitation flow can
      // be exercised end to end by a machine that has no mail account. Refused in a production build,
      // like the store switch above it.
      JOLLIMO_DEV_MAIL: "outbox",
      NEXT_PUBLIC_SUPABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
      SUPABASE_URL: "",
      SUPABASE_SERVICE_ROLE_KEY: "",
    },
  },
});
