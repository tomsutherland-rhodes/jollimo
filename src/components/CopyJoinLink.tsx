"use client";

import { useState } from "react";
import { useToast } from "@/components/ui/toast";

export interface JoinResult {
  ok: boolean;
  url?: string;
  reason?: string;
}

// Copy a join link for one person, so the organiser can send it themselves: WeChat, WhatsApp, a
// text message, or their own email. It does exactly the same job as the invitation Jollimo
// sends, and it is there for when the email does not arrive, or does not get read.
//
// The link is made when the button is pressed, never when the page is drawn. An invite link
// creates an auth user, so making one for every name on the page would leave accounts behind for
// people nobody has actually asked yet. A link also works once, which is why pressing again
// makes a fresh one rather than handing back the same one.
export function CopyJoinLink({ action, who }: { action: () => Promise<JoinResult>; who: string }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const { say } = useToast();
  const first = who.split(" ")[0];

  async function make() {
    setBusy(true);
    try {
      const res = await action();
      if (!res.ok || !res.url) {
        say(res.reason ?? "I could not make a link just now");
        return;
      }
      setUrl(res.url);
      try {
        // The clipboard needs a secure page. Where it is missing, the box below is the way to
        // copy it, which is why the link is shown either way rather than only toasted.
        await navigator.clipboard.writeText(res.url);
        say(`Link copied. Send it to ${first}.`);
      } catch {
        say("Press the link to copy it");
      }
    } catch {
      say("I could not make a link just now");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="flex flex-col items-end gap-1">
      <button className="btn btn-sm" type="button" onClick={make} disabled={busy}>
        {busy ? "Making…" : url ? "Copy a new link" : "Copy join link"}
      </button>
      {url ? (
        <input
          readOnly
          value={url}
          title={url}
          aria-label={`Join link for ${who}`}
          onFocus={(e) => e.currentTarget.select()}
          className="field text-xs w-40 truncate"
        />
      ) : null}
    </span>
  );
}
