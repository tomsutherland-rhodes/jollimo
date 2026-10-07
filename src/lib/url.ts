// Where the app thinks it lives.
//
// Every link the app builds starts here, and the one that matters is the address an emailed sign-in
// link comes back to: get it wrong and the link hands somebody a page that does not load, which is
// the one thing they cannot fix themselves. So the order is: what somebody configured, then the
// deployment's own hostname, then a laptop.
//
// VERCEL_URL matters because a preview deployment has a hostname of its own and no
// NEXT_PUBLIC_APP_URL, and without it that build would print localhost:3000.
export function appUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (configured) return configured.replace(/\/$/, "");
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return `http://localhost:${process.env.PORT ?? "3000"}`;
}
