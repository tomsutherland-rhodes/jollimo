import Link from "next/link";
import { PageTitle } from "@/components/ui";
import { longDate } from "@/lib/dates";
import { adminEventRows, requireAdmin } from "@/lib/admin";
import { iconFor } from "@/lib/look";
import { EVENT_TYPE_LIST } from "@/lib/knowledge";

export const dynamic = "force-dynamic";

function ago(iso: string | null): string {
  if (!iso) return "nothing yet";
  const then = new Date(iso).getTime();
  const mins = Math.round((Date.now() - then) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  if (days < 31) return `${days} day${days === 1 ? "" : "s"} ago`;
  return longDate(iso.slice(0, 10));
}

// Every event on the site, for the owner. Metadata only -- see lib/admin.ts for
// what that means and why it is enforced there rather than in this file.
export default async function Admin() {
  await requireAdmin();
  const rows = await adminEventRows();

  const live = rows.filter((r) => r.date >= new Date().toISOString().slice(0, 10));
  const past = rows.filter((r) => r.date < new Date().toISOString().slice(0, 10));
  const owners = new Set(rows.map((r) => r.ownerEmail).filter(Boolean));
  const stepsDone = rows.reduce((n, r) => n + r.stepsDone, 0);
  const stepsTotal = rows.reduce((n, r) => n + r.stepsTotal, 0);

  return (
    <div className="flex flex-col gap-10">
      <PageTitle
        eyebrow="Every event on the site"
        title="Overview"
        right={<Link href="/" className="btn btn-sm">Back to your events</Link>}
      />

      <div className="rule-top grid grid-cols-2 md:grid-cols-4 gap-6">
        {[
          { k: "events being planned", v: String(live.length) },
          { k: "customers", v: String(owners.size) },
          { k: "steps ticked", v: `${stepsDone} of ${stepsTotal}` },
          { k: "waiting on a first tick", v: String(rows.filter((r) => !r.lastTickAt).length) },
        ].map((s) => (
          <div key={s.k} className="flex flex-col gap-1">
            <span className="display text-4xl">{s.v}</span>
            <span className="text-sm text-muted">{s.k}</span>
          </div>
        ))}
      </div>

      {/* The promise this pane is built around, kept where it can be read and checked. */}
      <p className="text-sm text-muted max-w-2xl">
        This page is built from counts only. It cannot show a customer&apos;s guest list,
        budget, messages, venue, headcount or step wording, because none of that is ever read
        into it. Opening an event still requires being its owner or holding a role on it.
      </p>

      <section className="flex flex-col gap-6">
        <div className="rule-top">
          <h2 className="display text-3xl md:text-4xl">Being planned</h2>
        </div>

        {live.length === 0 ? (
          <p className="text-muted">No events are being planned right now.</p>
        ) : null}

        {live.map((r) => {
          const pct = r.stepsTotal === 0 ? 0 : Math.round((r.stepsDone / r.stepsTotal) * 100);
          return (
            <div key={r.id} className="py-4 border-b border-rule flex flex-col gap-2">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                {/* The type's default icon, not the one the customer picked: one field fewer. */}
                <span className="text-lg">{iconFor({ type: r.type, icon: "" })}</span>
                {/* Not a link on purpose. The owner can see that an event exists,
                    and that is the whole of what this pane grants. */}
                <span className="font-medium">{r.name}</span>
                <span className="text-sm text-muted">{EVENT_TYPE_LIST.find((t) => t.key === r.type)?.name ?? r.type}</span>
                <span className="text-sm">{longDate(r.date)}</span>
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
                <span>{r.ownerName}{r.ownerEmail ? ` · ${r.ownerEmail}` : ""}</span>
                <span>{r.stepsTotal === 0 ? "no steps yet" : `${r.stepsDone} of ${r.stepsTotal} steps · ${pct}%`}</span>
                <span>{r.onTheCommittee === 0 ? "nobody else invited yet" : `${r.onTheCommittee} in the room`}</span>
                <span>last tick {ago(r.lastTickAt)}</span>
              </div>
            </div>
          );
        })}
      </section>

      {past.length > 0 ? (
        <section className="flex flex-col gap-6">
          <div className="rule-top">
            <h2 className="display text-3xl md:text-4xl">Already happened</h2>
          </div>
          {past.map((r) => (
            <div key={r.id} className="py-4 border-b border-rule flex flex-wrap gap-x-3 gap-y-1">
              <span className="font-medium text-muted">{r.name}</span>
              <span className="text-sm text-muted">{longDate(r.date)}</span>
              <span className="text-sm text-muted">{r.ownerName}</span>
              <span className="text-sm text-muted">{r.stepsTotal === 0 ? "no steps" : `${r.stepsDone} of ${r.stepsTotal} steps`}</span>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}