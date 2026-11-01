"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { useToast } from "../ToastProvider";

export function InviteAccept({ token, email }: { token: string; email: string }) {
  const router = useRouter();
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function accept() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/invitations/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload.error || "Could not accept the invitation.");
        return;
      }
      notify("Invitation accepted. Welcome to the plan.");
      router.push(`/e/${payload.eventId}`);
    } catch {
      setError("The invitation service is not reachable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card" style={{ maxWidth: 560 }}>
      <p className="micro">Signed in as</p>
      <h2 style={{ fontSize: 25, margin: "4px 0 10px" }}>{email}</h2>
      {error ? <div className="form-error" role="alert" style={{ marginBottom: 12 }}>{error}</div> : null}
      <p>Accept the invitation to join the event with the role the owner chose for you.</p>
      <button type="button" className="btn btn-primary" onClick={accept} disabled={busy}>
        <Check className="icon" /> {busy ? "Accepting…" : "Accept invitation"}
      </button>
    </div>
  );
}
