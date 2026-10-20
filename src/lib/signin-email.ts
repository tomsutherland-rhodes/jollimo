import { supabaseServer } from "@/lib/auth";
import { emailRedirectUrl } from "@/lib/url";

/** Request a Supabase sign-in email; return only its stable error code, never provider text. */
export async function requestSignInEmail(email: string): Promise<{ ok: true } | { ok: false; code: string }> {
  try {
    const sb = await supabaseServer();
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: emailRedirectUrl() } });
    if (!error) return { ok: true };
    return { ok: false, code: String(error.code ?? "provider_error").slice(0, 80) };
  } catch {
    return { ok: false, code: "provider_unavailable" };
  }
}
