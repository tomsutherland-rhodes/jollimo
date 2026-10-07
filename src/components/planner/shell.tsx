import Link from "next/link";
import type { ReactNode } from "react";
import { PAGES, type PageKey } from "@/lib/planner/trip";
import type { Trip, TripKv, TripRegistryEntry } from "@/lib/planner/types";
import { pagePath, plannerIndex } from "@/lib/planner/routes";
import { TripSwitcher } from "./TripSwitcher";

// The chrome every planner page wears: the nav, the footer, the two heroes, and the small pieces —
// badges, chips, stat cards, key/value lists, the donut.
//
// These replace the prototype's renderShell() and its partials. The markup is the prototype's; only
// the classes changed, from base.css to the app's tokens.

/** The nav. This is the app's header while you are inside a trip — the app has none of its own. */
export function PlannerNav({
  trip,
  current,
  trips,
}: {
  trip: Trip;
  current: PageKey;
  trips: TripRegistryEntry[];
}) {
  const initials = (() => {
    const parts = trip.name.replace(/[^\w\s]/g, " ").trim().split(/\s+/);
    if (!parts[0]) return " ";
    return (parts[0][0] + (parts[1] ? parts[1][0] : "")).toUpperCase();
  })();

  return (
    <nav className="pl-nav no-print" aria-label="Main">
      <div className="pl-wrap pl-nav-inner">
        <Link className="pl-brand" href={pagePath(trip.slug, "overview")}>
          <span className="pl-badge pl-badge-ink" aria-hidden="true">{initials}</span>
          <span>
            {trip.name}
            {trip.pack.toCity ? <span className="pl-brand-sub"> · {trip.pack.toCity}</span> : null}
          </span>
        </Link>

        <ul className="pl-nav-links">
          {PAGES.map((p) => (
            <li key={p.key}>
              <Link href={pagePath(trip.slug, p.key)} aria-current={p.key === current ? "page" : undefined}>
                {trip.copy.nav[p.key] || p.label}
              </Link>
            </li>
          ))}
        </ul>

        {trips.length > 1 ? <TripSwitcher trips={trips} slug={trip.slug} /> : null}
      </div>
    </nav>
  );
}

export function PlannerFooter({ trip, current }: { trip: Trip; current: PageKey }) {
  const author = trip.pack.footer?.author || `Built for ${trip.friendName}`;
  const updated = trip.pack.footer?.lastUpdated || "";

  return (
    <footer className="pl-footer no-print">
      <div className="pl-wrap pl-footer-inner">
        <div>
          <p>
            <strong>{author}</strong> · {trip.rangeShort} · {trip.people} travelling
          </p>
          <p>
            {updated ? `Last updated ${updated}. ` : ""}
            Costs are per person{trip.currencyName ? ` in ${trip.currencyName}` : ""} and are estimates.
          </p>
        </div>
        <nav className="pl-footer-nav" aria-label="Footer">
          {PAGES.map((p) => (
            <Link key={p.key} href={pagePath(trip.slug, p.key)} aria-current={p.key === current ? "page" : undefined}>
              {trip.copy.nav[p.key] || p.label}
            </Link>
          ))}
          <Link href={plannerIndex()}>All trips</Link>
        </nav>
      </div>
    </footer>
  );
}

/** The overview's hero. The prototype ran a dark navy gradient here; the app is cream and ink. */
export function Hero({ trip, children }: { trip: Trip; children?: ReactNode }) {
  return (
    <header className="pl-hero">
      <div className="pl-wrap">
        <p className="eyebrow" dangerouslySetInnerHTML={{ __html: trip.t(trip.copy.overview.eyebrow) }} />
        <h1>
          {trip.name}
          <br />
          <em>{trip.rangeShort}</em>
        </h1>
        {trip.copy.overview.lede ? (
          <p className="pl-hero-lede" dangerouslySetInnerHTML={{ __html: trip.t(trip.copy.overview.lede) }} />
        ) : null}
        {children}
      </div>
    </header>
  );
}

export function PageHero({ eyebrow, title, lede }: { eyebrow: ReactNode; title: ReactNode; lede?: ReactNode }) {
  return (
    <header className="pl-page-hero">
      <div className="pl-wrap">
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {lede ? <p>{lede}</p> : null}
      </div>
    </header>
  );
}

export function Chip({ label, value }: { label: string; value: string }) {
  return (
    <span className="pl-chip">
      <span className="dot" />
      {label} <b>{value}</b>
    </span>
  );
}

export function StatCard({ k, v, n }: { k: string; v: string; n?: string }) {
  return (
    <div className="pl-stat">
      <div className="pl-stat-k">{k}</div>
      <div className="pl-stat-v">{v}</div>
      {n ? <div className="pl-stat-n">{n}</div> : null}
    </div>
  );
}

export function Badge({ tone = "muted", children }: { tone?: "muted" | "accent" | "ink" | "late"; children: ReactNode }) {
  return <span className={`pl-badge pl-badge-${tone}`}>{children}</span>;
}

export function Section({ title, desc, children }: { title?: ReactNode; desc?: ReactNode; children: ReactNode }) {
  return (
    <section className="pl-section">
      {title || desc ? (
        <div className="pl-section-head">
          {title ? <h2>{title}</h2> : null}
          {desc ? <p>{desc}</p> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="pl-table-scroll">
      <table className="pl-table">{children}</table>
    </div>
  );
}

export function Kv({ items }: { items: { k: string; v: string }[] }) {
  if (!items.length) return null;
  return (
    <ul className="pl-kv">
      {items.map((x, i) => (
        <li key={i}>
          <span className="k">{x.k}</span>
          <span className="v">{x.v}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Key/value shapes, normalised.
 *
 * Packs use both: the weather band is documented as { label, value } and the highlights list as
 * { k, v }, and the prototype's partial accepted either. This still does, so neither group of
 * packs has to be rewritten to look right.
 */
export function kvItems(items?: TripKv[]): { k: string; v: string }[] {
  return (items ?? []).map((x) => ({
    k: String(x.k ?? x.label ?? ""),
    v: String(x.v ?? x.value ?? ""),
  }));
}

export function Note({ tone = "info", children }: { tone?: "info" | "warn"; children: ReactNode }) {
  return <div className={`pl-note${tone === "warn" ? " pl-note-warn" : ""}`}>{children}</div>;
}

/** Authored HTML in a pack's copy. Token values are escaped in t(); the template is the pack's own. */
export function Copy({ html }: { html: string }) {
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}

/* ------------------------------------------------------------------- charts */

export interface DonutRow {
  id: string;
  label: string;
  color: string;
  amount: number;
  pct: number;
}

/**
 * The spending split.
 *
 * The prototype built one linearGradient whose stops are the category boundaries, then stroked a
 * circle with it — which is why the ring has no visible seams. Kept exactly.
 *
 * The gradient needs an id, and the prototype made one with Math.random(). That cannot survive
 * being rendered on a server and hydrated in a browser, because the two ids would differ, so the id
 * is derived from the rows instead.
 */
export function Donut({
  rows,
  size,
  thickness,
  centerTop,
  centerBottom,
}: {
  rows: DonutRow[];
  size: number;
  thickness: number;
  centerTop: string;
  centerBottom: string;
}) {
  const r = (size - thickness) / 2;
  const total = rows.reduce((s, x) => s + x.amount, 0) || 1;
  const stops: { offset: string; color: string }[] = [];
  let angle = 0;

  rows.forEach((row, i) => {
    const a0 = angle;
    const a1 = angle + (row.amount / total) * 360;
    angle = a1;
    stops.push({ offset: ((a0 / 360) * 100).toFixed(3) + "%", color: row.color });
    const end = i === rows.length - 1 ? 100 : Math.min(100, (a1 / 360) * 100 + 0.4);
    stops.push({ offset: end.toFixed(3) + "%", color: row.color });
  });

  const gid = "dg-" + size + "-" + rows.map((x) => x.id).join("-");

  return (
    <svg
      className="pl-donut"
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label="Spending split by category"
    >
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="0">
          {stops.map((s, i) => (
            <stop key={i} offset={s.offset} stopColor={s.color} />
          ))}
        </linearGradient>
      </defs>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-shade)" strokeWidth={thickness} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={`url(#${gid})`}
        strokeWidth={thickness}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text
        x="50%"
        y="46%"
        textAnchor="middle"
        fontSize={Math.round(size * 0.15)}
        fontWeight={700}
        fill="var(--color-ink)"
      >
        {centerTop}
      </text>
      <text x="50%" y="60%" textAnchor="middle" fontSize={Math.round(size * 0.075)} fill="var(--color-muted)">
        {centerBottom}
      </text>
    </svg>
  );
}

export function Legend({ money, rows }: { money: (n: number) => string; rows: DonutRow[] }) {
  return (
    <ul className="pl-legend">
      {rows.map((r) => (
        <li key={r.id}>
          <span className="swatch" style={{ background: r.color }} />
          <span className="lname">{r.label}</span>
          <span className="lval">{money(r.amount)}</span>
          <span className="lpct">{r.pct.toFixed(1)}%</span>
        </li>
      ))}
    </ul>
  );
}

export function Bar({ pct, over = false }: { pct: number; over?: boolean }) {
  return (
    <div className={`pl-bar${over ? " is-over" : ""}`}>
      <span style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="pl-empty">{children}</p>;
}
