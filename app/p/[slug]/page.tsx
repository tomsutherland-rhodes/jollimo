import { createClient } from "@supabase/supabase-js";
import Link from "next/link";
import type { Metadata } from "next";

// THE PLAN WITHOUT THE WALL.
//
// A read-only view of a shared plan, for somebody who has no account and is not going to make one to look at
// their sister's birthday lunch. Everything here comes from one database function (public_plan) that returns a
// projection and refuses to answer at all unless the plan is marked public — so there is no table access, no
// emails, no ids and no activity log on this page, and no way to reach the private surface from it.

export const dynamic = "force-dynamic";

interface PublicPlan {
  event: {
    slug: string;
    title: string;
    summary: string | null;
    location: string | null;
    dateMode: "single" | "range";
    startDate: string;
    endDate: string;
    startTime: string | null;
    endTime: string | null;
    allDay: boolean;
    timezone: string;
    /** True while the plan is collecting availability, so the page can point at the poll. */
    collectingDates?: boolean;
  };
  people: { name: string; initials: string; isOwner: boolean; roles: string[] }[];
  duties: { title: string; status: string; dueDate: string | null; owner: string }[];
  tasks: { title: string; startsAt: string; endsAt: string; kind: string; owner: string }[];
}

function client() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

async function fetchPlan(slug: string): Promise<PublicPlan | null> {
  const supabase = client();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("public_plan", { p_slug: slug });
  if (error || !data) return null;
  return data as PublicPlan;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const plan = await fetchPlan(slug);
  if (!plan) return { title: "Plan not shared — Jollimo", robots: { index: false, follow: false } };
  return {
    robots: { index: false, follow: false },
    title: `${plan.event.title} — Jollimo`,
    description: plan.event.summary || `A shared plan for ${plan.event.title}.`,
    openGraph: { title: plan.event.title, description: plan.event.summary || "A shared plan on Jollimo." },
  };
}

function longDate(value: string) {
  const date = new Date(`${value}T12:00:00Z`);
  return date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

function shortDate(value: string) {
  const date = new Date(`${value}T12:00:00Z`);
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

function clock(value: string | null) {
  if (!value) return null;
  return value.slice(0, 5);
}

const STATUS_LABEL: Record<string, string> = { open: "Open", progress: "In progress", blocked: "Waiting", done: "Done" };

export default async function PublicPlanPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const plan = await fetchPlan(slug);
  // A plan that is not shared is not a missing page: the address is real and the answer is "nothing to see". Saying
  // that in the page's own words is honest; claiming 404 while the response says 200 is not.
  if (!plan) {
    return (
      <main className="page page-narrow">
        <div className="not-found">
          <p className="eyebrow">Shared plan</p>
          <h1 className="display">This plan isn’t shared.</h1>
          <p>
            The address is right, but the plan is private — only its organisers can open it. Ask the owner to share a
            read-only link if you were meant to see it.
          </p>
          <Link className="btn btn-outline btn-sm" href="/">Go to Jollimo</Link>
        </div>
      </main>
    );
  }

  const { event, people, duties, tasks } = plan;
  const done = duties.filter((item) => item.status === "done").length;
  const open = duties.length - done;
  const when =
    event.dateMode === "range"
      ? `${longDate(event.startDate)} to ${shortDate(event.endDate)}`
      : longDate(event.startDate);

  return (
    <main className="page page-narrow public-plan">
      <header className="public-plan-head">
        <p className="eyebrow">A shared plan</p>
        <h1 className="display">{event.title}</h1>
        <p className="public-plan-when">
          {when}
          {event.allDay ? "" : ` · ${clock(event.startTime) ?? ""}${event.endTime ? `–${clock(event.endTime)}` : ""}`}
          {event.location ? ` · ${event.location}` : ""}
        </p>
        {event.summary ? <p className="landing-lede" style={{ marginTop: 10 }}>{event.summary}</p> : null}
        <p className="tag tag-muted" style={{ marginTop: 14 }}>Read only · you do not need an account</p>
        {event.collectingDates ? (
          <p style={{ marginTop: 12 }}>
            <Link className="btn btn-outline btn-sm" href={`/p/${event.slug}/dates`}>Which date suits you? →</Link>
          </p>
        ) : null}
        {/* A shared plan is a shared calendar: the file is public for the same reason the page is. */}
        <p style={{ marginTop: 12 }}>
          <a className="btn btn-outline btn-sm" href={`/p/${event.slug}/ics`} download>
            Add to calendar →
          </a>
        </p>
      </header>

      <section className="public-plan-people">
        {people.map((person) => (
          <span className="public-plan-person" key={`${person.name}-${person.roles.join()}`}>
            <span className="avatar avatar-sm">{person.initials}</span>
            <span>
              <strong>{person.name}</strong>
              <em>{person.isOwner ? "Owner" : person.roles[0] ?? "Organiser"}</em>
            </span>
          </span>
        ))}
      </section>

      {duties.length ? (
        <section className="card">
          <div className="card-head">
            <div>
              <p className="micro">The work</p>
              <h2>{open ? `${open} still open.` : "Everything is done."}</h2>
            </div>
            <span className="tag">{done} of {duties.length} done</span>
          </div>
          <ul className="public-plan-duties">
            {duties.map((duty) => (
              <li key={duty.title} className={`is-${duty.status}`}>
                <span className="public-plan-duty-title">{duty.title}</span>
                <span className="public-plan-duty-meta">
                  {duty.owner}
                  {duty.dueDate ? ` · ${shortDate(duty.dueDate)}` : ""}
                  {` · ${STATUS_LABEL[duty.status] ?? duty.status}`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {tasks.length ? (
        <section className="card">
          <div className="card-head"><div><p className="micro">The day</p><h2>Running order.</h2></div></div>
          <ul className="public-plan-tasks">
            {tasks.map((task) => (
              <li key={`${task.title}-${task.startsAt}`}>
                <span className="public-plan-task-time">
                  {new Date(task.startsAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: event.timezone })}
                </span>
                <span>
                  <strong>{task.title}</strong>
                  <em>{task.owner}</em>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <footer className="public-plan-foot">
        <p>
          Shared from <strong>Jollimo</strong> — one plan, everybody in it. Roles, responsibilities and the day
          itself, on one calm page.
        </p>
        <Link className="btn btn-primary btn-sm" href="/">Make your own</Link>
      </footer>
    </main>
  );
}
