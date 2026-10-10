import Link from "next/link";
import { computeBudget, groundTotal } from "@/lib/planner/budget";
import { eventPath } from "@/lib/modules";
import { buildRouteStops, plural, tripSummary } from "@/lib/planner/summary";
import { consensusOf } from "@/lib/planner/sets";
import type { Trip } from "@/lib/planner/types";
import { Badge, Chip, Donut, Hero, Kv, Legend, Section, StatCard, kvItems } from "./shell";

// The overview. Ported from renderOverview() in the prototype's engine/pages.js.
//
// Everything optional hides itself: no weather, no highlights, no rules, no target → no card,
// no heading, nothing left standing empty.

const TONE = { coral: "accent", teal: "ink", sand: "late" } as const;

export function Overview({ trip }: { trip: Trip }) {
  const b = computeBudget(trip);
  const stops = buildRouteStops(trip);
  const C = trip.copy;

  const peekCount = Math.max(1, Number(C.peek.count) || 3);
  const peek = trip.days.slice(0, peekCount);
  const weather = kvItems(trip.pack.weather);
  const highlights = kvItems(C.overview.highlights);
  const rules = C.overview.rules;

  const ground = groundTotal(b);
  const flightsShare =
    b.flightsCat && b.total
      ? `${b.flightsCat.label} are ${((b.totals[b.flightsCat.id] / b.total) * 100).toFixed(0)}% of the total. ` +
        `The rest is ${trip.money(ground)} once you are on the ground.`
      : "";

  return (
    <>
      <Hero trip={trip}>
        <div className="pl-chip-strip">
          <Chip label="Dates" value={trip.rangeShort} />
          <Chip label="Travelling" value={`${trip.people} ${trip.people === 1 ? "person" : "people"}`} />
          {trip.pack.fromCity || trip.pack.toCity ? (
            <Chip label="Route" value={`${trip.pack.fromCity || ""} → ${trip.pack.toCity || ""}`} />
          ) : null}
          <Chip label="Nights" value={String(trip.nights)} />
        </div>
      </Hero>

      <div className="pl-wrap">
        <div className="pl-stat-grid" style={{ marginTop: "1.6rem" }}>
          <StatCard k="Days" v={String(trip.totalDays)} n={`${trip.nights} ${trip.nights === 1 ? "night" : "nights"}`} />
          <StatCard k="Per person" v={trip.money(trip.perPerson)} n={`all in${b.flightsCat ? ", incl. flights" : ""}`} />
          <StatCard k="Group total" v={trip.money(trip.totalGroup)} n={`${trip.people} sharing`} />
          {trip.target ? (
            <StatCard
              k="Budget target"
              v={trip.money(trip.target)}
              n={
                trip.underOver >= 0
                  ? `${trip.money(trip.underOver)} to spare`
                  : `${trip.money(Math.abs(trip.underOver))} over`
              }
            />
          ) : null}
        </div>

        <Section title={C.route.title} desc={C.route.desc}>
          <ul className="pl-grid pl-grid-4" style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {stops.map((s) => (
              <li key={s.place + s.when} className="card" style={{ margin: 0 }}>
                <div style={{ marginBottom: "0.45rem" }}>
                  <Badge tone={TONE[s.tone]}>{s.when}</Badge>
                </div>
                <div style={{ fontWeight: 650, fontSize: "1.02rem" }}>{s.place}</div>
                <div style={{ color: "var(--color-muted)", fontSize: "0.88rem" }}>{s.detail}</div>
              </li>
            ))}
          </ul>
        </Section>

        <section className="pl-section pl-grid pl-grid-2" style={{ alignItems: "start" }}>
          <div className="card">
            <div className="pl-card-head">
              <h2 style={{ margin: 0, fontSize: "1.2rem" }}>{C.cost.title}</h2>
            </div>
            <p style={{ fontSize: "0.88rem", color: "var(--color-muted)", marginBottom: "0.4rem" }}>{C.cost.desc}</p>
            <div className="pl-donut-wrap">
              <Donut rows={b.rows} size={190} thickness={30} centerTop={trip.money(b.total)} centerBottom="per person" />
              <div style={{ flex: "1 1 240px" }}>
                <Legend money={trip.money} rows={b.rows} />
                {flightsShare ? (
                  <p style={{ fontSize: "0.85rem", color: "var(--color-muted)", margin: "0.8rem 0 0" }}>{flightsShare}</p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="pl-grid" style={{ gap: "1.1rem" }}>
            {/* Only when the plan actually names somebody. A pack that carries a headcount has a
                roster too — anonymous slots, made so the arithmetic has ids to divide between — and
                printing "Person 2, Person 3" back at the reader would be the app showing its working
                rather than their trip. */}
            {trip.pack.participants?.length ? (
              <div className="card">
                <h3>Who is coming</h3>
                <ul style={{ margin: 0, paddingLeft: "1.2rem" }}>
                  {trip.participants.map((person) => (
                    <li key={person.id}>{person.name}</li>
                  ))}
                </ul>
                <p style={{ fontSize: "0.85rem", color: "var(--color-muted)", marginTop: "0.7rem" }}>
                  Every shared cost is divided between them, and the budget page says what each one
                  owes.
                </p>
              </div>
            ) : null}

            {weather.length ? (
              <div className="card">
                <h3>{C.overview.weatherTitle}</h3>
                <Kv items={weather} />
                {C.overview.weatherNote ? (
                  <p
                    style={{ fontSize: "0.85rem", color: "var(--color-muted)", marginTop: "0.9rem" }}
                    dangerouslySetInnerHTML={{ __html: trip.t(C.overview.weatherNote) }}
                  />
                ) : null}
              </div>
            ) : null}

            {trip.days.length || highlights.length ? (
              <div className="card">
                <h3>{C.overview.summaryTitle}</h3>
                {trip.days.length ? <p style={{ marginBottom: "0.6rem" }}>{tripSummary(trip)}</p> : null}
                <Kv items={highlights} />
              </div>
            ) : null}

            {rules && (rules.items || []).length ? (
              <div className="card">
                <h3>{rules.title || "Rules for this trip"}</h3>
                <ol style={{ margin: 0, paddingLeft: "1.2rem" }}>
                  {(rules.items || []).map((r, i) => (
                    <li key={i} style={{ marginBottom: "0.5rem" }}>
                      <strong>{r.strong || ""}</strong>
                      {r.text || ""}
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
          </div>
        </section>

        <Section title={C.peek.title} desc={C.peek.desc}>
          {consensusOf(trip.pack).settled ? (
            <>
              {peek.map((day, i) => (
                <div className="card" key={i} style={{ marginBottom: "0.8rem" }}>
                  <div style={{ display: "flex", gap: "0.9rem", alignItems: "baseline", flexWrap: "wrap" }}>
                    <Badge tone="accent">Day {i + 1}</Badge>
                    <strong style={{ fontSize: "1.02rem" }}>{day.title}</strong>
                    <span style={{ color: "var(--color-muted)", fontSize: "0.85rem", marginLeft: "auto" }}>
                      {trip.fmt(trip.dateForDay(i + 1), "medium")}
                    </span>
                  </div>
                  <p style={{ margin: "0.5rem 0 0", color: "var(--color-muted)", fontSize: "0.92rem" }}>
                    {day.city} · {trip.money(trip.dayTotal(day))} per person
                  </p>
                </div>
              ))}
              <p style={{ marginTop: "1rem" }}>
                {/* The trip's slug IS the event's id — packFor() sets it — so the address comes from the
                    same helper every other link to an event's page uses. */}
                <Link href={eventPath(trip.slug, "itinerary")} style={{ fontWeight: 650 }}>
                  See all {plural(trip.totalDays, "day")} →
                </Link>
              </p>
            </>
          ) : (
            /* The first few days are itinerary, and the itinerary is not published while the plan
                is still being agreed. The peek says where the moving parts are instead of showing
                days that are about to change. */
            <div className="card">
              <p style={{ margin: 0, color: "var(--color-ink-soft)" }}>
                The plan is still being arranged and agreed — the first few days appear here once
                everybody coming has agreed to it, and until then the moving parts live on The Plan.
              </p>
              <p style={{ marginTop: "0.8rem" }}>
                <Link href={eventPath(trip.slug, "board")} style={{ fontWeight: 650 }}>
                  Go to The Plan →
                </Link>
              </p>
            </div>
          )}
        </Section>
      </div>
    </>
  );
}

