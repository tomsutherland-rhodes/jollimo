import Link from "next/link";
import type { ReactNode } from "react";
import type { SeatKey, Stage } from "@/lib/types";
import { STAGES } from "@/lib/types";
import { seatName } from "@/lib/knowledge/seats";
import { STAGE_LABEL } from "@/lib/events";
import { timeLabel, type Worker } from "@/lib/work";

// One line you can see. The reason, one tap away. Nobody has to read the reason.
export function Note({ lead, children }: { lead?: ReactNode; children?: ReactNode }) {
  return (
    <div className="note">
      {lead ? <div className="note-lead"><strong>Jollimo</strong> {lead}</div> : null}
      {children ? (
        <details className="why">
          <summary>{lead ? "Why" : "Jollimo explains"}</summary>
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

export function SeatTag({ seat, label }: { seat: SeatKey; label?: string | null }) {
  // The label is passed in where the caller has the event's seats, so a renamed role — or one the
  // committee made up — shows its own name here too. Without it, this falls back to Jollimo's name
  // for one of the ten, and to nothing at all for a role that is not one of them.
  return <span className="eyebrow-pill">{label || seatName(seat)}</span>;
}

// Who did it, and in what role, and when. Deliberately quiet text rather than a badge
// or an avatar: the aim is that a name is present and legible, not that anyone is scored.
export function Byline({ worker, at }: { worker: Worker | null; at?: string | null }) {
  if (!worker) return null;
  const when = timeLabel(at);
  return (
    <span className="text-sm text-muted">
      {worker.name}
      {worker.roleName ? <> · {worker.roleName}</> : null}
      {when ? <> · {when}</> : null}
    </span>
  );
}

// The honest empty state. A role with nobody standing in it is a real thing to see.
export function NobodyYet() {
  return <span className="text-sm text-muted">nobody yet</span>;
}

export function PathStrip({ stage, base }: { stage: Stage; base: string }) {
  const i = STAGES.indexOf(stage);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-7 gap-1.5">
        {STAGES.map((s, j) => (
          <div key={s} className="h-2 rounded-full transition-colors" style={{ background: j < i ? "var(--color-ink)" : j === i ? "var(--color-accent)" : "var(--color-rule)" }} />
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-xs sm:text-sm">
        {STAGES.map((s, j) => (
          <Link key={s} href={`${base}/steps?stage=${s}`} className="flex flex-col gap-0.5 no-underline" style={{ color: j === i ? "var(--color-accent)" : j < i ? "var(--color-ink)" : "var(--color-muted)" }}>
            <span className="font-medium">{STAGE_LABEL[s].name}</span>
            <span className="hidden sm:block font-normal">{j < i ? "Done" : j === i ? "You are here" : STAGE_LABEL[s].when}</span>
          </Link>
        ))}
      </div>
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
