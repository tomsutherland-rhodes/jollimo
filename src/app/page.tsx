import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

// The front page.
//
// For now it sends everybody to their events, and the sign-in check in (app)/layout.tsx turns that
// into the login page for somebody who is not signed in — with the page they asked for remembered,
// so the emailed link brings them back there rather than to the top.
//
// It also catches a failed sign-in link. Supabase does not send a broken link to /auth/callback: it
// sends it to the project's Site URL with the reason in the query string, which is this page. Nothing
// used to read that, so an expired link looked exactly like a working one — you arrived here, were
// sent to your events, and were bounced to the login page with no explanation at all.
//
// The reason is in the hash as well, and a server cannot see a hash. It is in the query too, which
// is the half that can be read.
//
// It also forwards a code. Supabase matches the address it was given against its redirect allowlist
// exactly, and when it does not match it sends the sign-in to the project's Site URL instead — which
// is this page. So when the Site URL is the app itself, a refused redirect arrives here as
// /?code=... rather than at /auth/callback. Passing it on costs three lines and turns the Site URL
// from the thing that breaks sign-in into the thing that saves it.
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const code = one(params.error_code) ?? one(params.error);

  if (code) redirect(`/login?err=${encodeURIComponent(code)}`);

  const arrived = one(params.code);
  if (arrived) {
    const next = one(params.next);
    const to = next && next.startsWith("/") ? `&next=${encodeURIComponent(next)}` : "";
    redirect(`/auth/callback?code=${encodeURIComponent(arrived)}${to}`);
  }

  return redirect("/events");
}

/** A query parameter, whichever way it arrived. */
function one(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}
