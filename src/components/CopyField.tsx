"use client";

import { useState } from "react";
import { useToast } from "@/components/ui/toast";

// A url with a copy button: the same shape as the join link, for a link that already exists rather
// than one made when the button is pressed.
export function CopyField({ url, label, what }: { url: string; label: string; what: string }) {
  const { say } = useToast();
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      // The clipboard needs a secure page. Where it is missing, the box is the way to copy it,
      // which is why the address is shown either way.
      await navigator.clipboard.writeText(url);
      setCopied(true);
      say(`${what} copied`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      say("Press the box to copy it");
    }
  }

  return (
    <span className="flex flex-wrap items-center gap-2 w-full">
      <input
        readOnly
        value={url}
        title={url}
        aria-label={label}
        onFocus={(e) => e.currentTarget.select()}
        className="field text-sm flex-1 min-w-[15rem]"
      />
      <button className="btn btn-sm" type="button" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
    </span>
  );
}
