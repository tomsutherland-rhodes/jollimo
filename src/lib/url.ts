// Where the app thinks it lives.
//
// Every link the app builds starts here, and the one that matters is the address an emailed sign-in
// link comes back to. Get it wrong and the link hands somebody a page that does not load, which is
// the one thing they cannot fix themselves — and it is invisible from the inside, because the app
// works perfectly for whoever is looking at it.
//
// The order: what somebody configured, then the host's own hostname, then a laptop.
//
// The exception is the one this project has already been bitten by. NEXT_PUBLIC_APP_URL is easy to
// copy out of .env.local into a host's environment and never think about again, and then every
// emailed link points at a laptop. So on a real deployment a localhost address is refused in favour
// of the deployment's own — a wrong link that works beats a right-looking one that cannot.
export function appUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
  const deployed = Boolean(process.env.VERCEL);
  // VERCEL_URL is this deployment's own hostname, so a preview gets a preview link. The production
  // one is the project's stable domain, and it is the better answer when it exists.
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;

  if (configured && !(deployed && isLocalhost(configured))) return configured;
  if (deployed && host) return `https://${host}`;
  if (configured) return configured;
  return `http://localhost:${process.env.PORT ?? "3000"}`;
}

/** True for an address that only resolves on the machine it was written on. */
export function isLocalhost(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?(\/|$)/i.test(url);
}

/**
 * Where a sign-in link comes back to.
 *
 * Exactly the address in Supabase's redirect allowlist and nothing else — not one character more.
 *
 * That list is an EXACT match, and appending anything to it makes Supabase refuse the redirect. It
 * does not refuse it loudly: it sends the email to the project's Site URL instead, which is how
 * every live sign-in link came back to http://localhost:3000. The failure looks like an expired
 * link, because the token is thrown away by the round trip.
 *
 * When this was written the destination was carried on the address as ?next=..., which broke it for
 * every link that had one. It travels in the jollimo_next cookie now. That costs the case of opening
 * the email in a different browser than the one that asked — those land on your events rather than
 * on the page you wanted — and it is worth it, because a link that always works beats one that lands
 * in the right place when it does not.
 */
export function emailRedirectUrl(): string {
  return `${appUrl()}/auth/callback`;
}
