import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

// WHERE THE SESSION ACTUALLY IS.
//
// A "new row violates row-level security policy for table events" means one thing: the row's owner_id is not
// auth.uid(). Either the request carried no session at all, or it carried a different identity than the app
// thinks — and from the outside those look identical, because both produce the same Postgres error.
//
// This endpoint answers it from the server, reading the same cookies the app's own requests carry:
//
//   ?probe=1  also attempts the insert the app attempts, with owner_id = the authenticated user, and deletes
//             whatever it created. That distinguishes "the database refuses" from "the app sends the wrong id".
//
// It is a diagnostic, not a feature: it creates nothing unless asked, deletes what it creates, and reports only
// the caller's own identity. Remove it when the question stops being asked.

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return NextResponse.json({ ok: false, why: "supabase-not-configured" }, { status: 200 });
  }

  const jar = await cookies();
  const supabase = createServerClient(url, key, {
    cookies: { getAll: () => jar.getAll(), setAll: () => {} },
  });

  const { data: auth, error: authError } = await supabase.auth.getUser();
  const report: Record<string, unknown> = {
    user: auth.user ? { id: auth.user.id, email: auth.user.email } : null,
    authError: authError?.message ?? null,
    sbCookies: jar.getAll().map((cookie) => cookie.name).filter((name) => name.startsWith("sb-")),
  };

  if (!auth.user) {
    return NextResponse.json(report, { headers: { "Cache-Control": "no-store" } });
  }

  const profile = await supabase.from("profiles").select("id,name,email").maybeSingle();
  report.profile = profile.error ? { code: profile.error.code, message: profile.error.message } : profile.data;

  // Two questions, deliberately separated.
  //
  //   1. Is there an access token, and does it name this user? (Decoded here; the signature is not checked,
  //      which is fine - the point is what the token CLAIMS before PostgREST sees it.)
  //   2. Does a raw request with that token explicitly attached succeed, where the client library's own
  //      insert does not? If it does, the SDK is not attaching the session and the database was never the
  //      problem.
  const session = await supabase.auth.getSession();
  const token = session.data.session?.access_token ?? null;
  if (token) {
    try {
      const claims = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64").toString("utf8")) as Record<string, unknown>;
      report.token = { sub: claims.sub, role: claims.role, aud: claims.aud, exp: claims.exp };
    } catch {
      report.token = { note: "token is not a readable JWT" };
    }
  } else {
    report.token = null;
  }

  const wantsProbe = new URL(request.url).searchParams.get("probe") === "1";
  if (wantsProbe && token) {
    const today = new Date().toISOString().slice(0, 10);
    const raw = await fetch(`${url}/rest/v1/events`, {
      method: "POST",
      headers: {
        apikey: key,
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        prefer: "return=representation",
      },
      body: JSON.stringify({
        owner_id: auth.user.id,
        title: "Diagnostic probe",
        summary: "",
        location: "",
        date_mode: "single",
        start_date: today,
        all_day: true,
        timezone: "Asia/Shanghai",
      }),
    });
    const text = await raw.text();
    report.rawInsert = { status: raw.status, body: text.slice(0, 400) };
    try {
      const created = JSON.parse(text);
      if (Array.isArray(created) && created[0]?.id) {
        await fetch(`${url}/rest/v1/events?id=eq.${created[0].id}`, {
          method: "DELETE",
          headers: { apikey: key, authorization: `Bearer ${token}` },
        });
        report.rawCleanup = "probe deleted";
      }
    } catch {
      // nothing to clean up
    }
  }

  const wantsProbeSdk = wantsProbe;
  if (wantsProbeSdk) {
    const today = new Date().toISOString().slice(0, 10);
    const probe = await supabase
      .from("events")
      .insert({
        owner_id: auth.user.id,
        title: "Diagnostic probe",
        summary: "",
        location: "",
        date_mode: "single",
        start_date: today,
        all_day: true,
        timezone: "Asia/Shanghai",
      })
      .select("id")
      .single();

    if (probe.error) {
      report.insert = { ok: false, code: probe.error.code, message: probe.error.message, details: probe.error.details };
    } else {
      report.insert = { ok: true, id: probe.data?.id };
      const cleanup = await supabase.from("events").delete().eq("id", probe.data.id);
      report.cleanup = cleanup.error ? cleanup.error.message : "probe deleted";
    }
  }

  return NextResponse.json(report, { headers: { "Cache-Control": "no-store" } });
}
