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

  const wantsProbe = new URL(request.url).searchParams.get("probe") === "1";
  if (wantsProbe) {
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
