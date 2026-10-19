import type { ReactNode } from "react";

// The quiet parts of the skin: a line you can see, the reason one tap away, and the headings and
// notices the pages are built from. Nothing here knows what the app is about, which is why these
// survived and the pieces that named seats, stages and workers did not.

// One line you can see. The reason, one tap away. Nobody has to read the reason.
export function Note({ lead, children }: { lead?: ReactNode; children?: ReactNode }) {
  return (
    <div className="note">
      {/* "Jollimo" and the lead are one line, and without a separator they read as one broken sentence —
          "Jollimo Five things." — which is exactly what somebody reported. The dash is the difference
          between a brand and a template that did not fill in. */}
      {lead ? (
        <div className="note-lead">
          <strong>Jollimo</strong> — {lead}
        </div>
      ) : null}
      {children ? (
        <details className="why">
          <summary>{lead ? "Why?" : "Jollimo explains"}</summary>
          <div className="why-body">{children}</div>
        </details>
      ) : null}
    </div>
  );
}

// A short reason behind a short line. Closed until someone wants it.
export function Why({ children, label = "Why" }: { children: ReactNode; label?: string }) {
  return (
    <details className="why">
      <summary>{label}</summary>
      <div className="why-body">{children}</div>
    </details>
  );
}

export function Eyebrow({ children, accent }: { children: ReactNode; accent?: boolean }) {
  return <div className={`eyebrow ${accent ? "text-accent" : ""}`}>{children}</div>;
}

export function PageTitle({ eyebrow, title, right }: { eyebrow?: ReactNode; title: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
      <div className="flex flex-col gap-3">
        {eyebrow ? <Eyebrow accent>{eyebrow}</Eyebrow> : null}
        <h1 className="display text-5xl md:text-7xl">{title}</h1>
      </div>
      {right ? <div className="flex gap-3 flex-wrap">{right}</div> : null}
    </div>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-4 mb-4">
      <h2 className="display-md text-3xl md:text-4xl">{children}</h2>
      {right}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-muted py-6">{children}</p>;
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" }) {
  return (
    <div className={`p-4 rounded-2xl border ${tone === "warn" ? "border-late/40 bg-late-soft/40 text-late" : "border-rule bg-shade/50"} text-sm leading-relaxed`}>{children}</div>
  );
}
