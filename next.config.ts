import type { NextConfig } from "next";

// The HTTP surface, which is not decoration for an app whose links carry tokens.
//
// HSTS and the TLS side are Vercel's and are already sent. Everything here is a header the app has to
// say for itself, and none of it was said before today:
//
//   nosniff                 a response is what its Content-Type says it is
//   frame-ancestors / DENY  nobody frames Jollimo, so nobody clickjacks a press
//   referrer                a token in a url does not travel to another site
//   CSP                     no third-party script, frame or object origin may load at all
//
// THE SCRIPT POLICY CARRIES 'unsafe-inline', and that is deliberate rather than finished. Next inlines
// a bootstrap script, and the theme is set by an inline script before the first paint so a dark
// visitor never sees a white flash. A nonce is the next step and is a middleware change. What this
// still buys is real: an injected <script src="//evil"> cannot load, and neither can a foreign frame.
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL;
const dev = process.env.NODE_ENV !== "production";

const csp = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  // 'unsafe-eval' in development only, where the dev server's own tooling needs it. Never in a build.
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  // The dev server's hot reload is a websocket. Nothing in a build needs one.
  `connect-src 'self'${dev ? " ws: wss:" : ""}${supabase ? ` ${supabase}` : ""}`,
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  // A fingerprint is not a vulnerability and it is not worth the courtesy.
  poweredByHeader: false,
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
