import type { Trip } from "@/lib/planner/types";
import { Kv, Note, PageHero, Section, Table, kvItems } from "./shell";

// Bookings & links. Ported from renderLinks() in the prototype's engine/pages.js.
//
// The emergency block and the offline block are two independent sections rather than one card, so
// one can be absent without taking the other with it.

export function Links({ trip }: { trip: Trip }) {
  const C = trip.copy;
  const stays = trip.pack.stays || [];
  const groups = trip.pack.links || [];
  const e = trip.pack.emergency || {};

  const emergencyRows = [
    { k: "Local emergency number", v: e.localEmergency || "112" },
    { k: trip.friendName, v: e.friendPhone || "—" },
    { k: trip.you ? "You" : "Second contact", v: e.youPhone || "—" },
  ];
  if (e.insurance) emergencyRows.push({ k: "Travel insurance", v: e.insurance });
  if (e.embassy) emergencyRows.push({ k: "Embassy", v: e.embassy });

  const offline = kvItems(C.links.offlineItems);

  return (
    <>
      <PageHero
        eyebrow="Everything in one place"
        title="Bookings & links"
        lede="The sites worth having open before and during the trip, plus the numbers to call if something goes wrong."
      />

      <div className="pl-wrap" style={{ paddingTop: "1.8rem" }}>
        {stays.length ? (
          <Section title={C.links.sleepingTitle} desc={C.links.sleepingDesc}>
            <Table>
              <thead>
                <tr>
                  <th scope="col">Place</th>
                  <th scope="col" className="pl-num">
                    Nights
                  </th>
                  <th scope="col">Check in</th>
                  <th scope="col">Check out</th>
                </tr>
              </thead>
              <tbody>
                {stays.map((s, i) => (
                  <tr key={i}>
                    <td>
                      <strong>{s.place}</strong>
                      {s.city ? (
                        <div style={{ color: "var(--color-muted)", fontSize: "0.83rem" }}>{s.city}</div>
                      ) : null}
                    </td>
                    <td className="pl-num">{s.nights == null ? "—" : String(s.nights)}</td>
                    <td>{s.checkIn || "—"}</td>
                    <td>{s.checkOut || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Section>
        ) : null}

        {groups.map((g, gi) => (
          <Section key={gi} title={g.label} desc={g.blurb}>
            <div className="card" style={{ padding: "0.4rem 1.2rem" }}>
              <ul className="pl-link-list">
                {(g.items || []).map((it, i) => (
                  <li key={i}>
                    <span className="lk-main">
                      {it.url ? (
                        <a href={it.url} target="_blank" rel="noopener noreferrer">
                          {it.title}
                        </a>
                      ) : (
                        <>
                          <span style={{ fontWeight: 650 }}>{it.title}</span>{" "}
                          <span className="pl-badge">no link yet</span>
                        </>
                      )}
                      <div className="lk-note">{it.note || ""}</div>
                    </span>
                    <span className="lk-tag">
                      <span className="pl-badge pl-badge-accent">{g.label}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </Section>
        ))}

        <div className="pl-grid pl-grid-2" style={{ margin: "3rem 0" }}>
          <section className="card">
            <h3>{C.links.emergencyTitle}</h3>
            <Kv items={emergencyRows} />
            <p style={{ fontSize: "0.85rem", color: "var(--color-muted)", margin: "0.9rem 0 0" }}>
              These live in the trip pack — edit <code>emergency</code> in{" "}
              {/* One expression, not three: React puts an HTML comment between adjacent text nodes,
                  which turns a copyable path into something with <!-- --> in the middle of it. */}
              <code>{`trips/${trip.slug}/trip.ts`}</code>.
            </p>
          </section>

          {C.links.offlineBody || offline.length ? (
            <section className="card">
              <h3>{C.links.offlineTitle}</h3>
              {C.links.offlineBody ? (
                <p dangerouslySetInnerHTML={{ __html: trip.t(C.links.offlineBody) }} />
              ) : null}
              <Kv items={offline} />
            </section>
          ) : null}
        </div>

        {!groups.length && !stays.length ? (
          <Section>
            <Note>
              This trip has no links or stays yet. Both are optional — add <code>links</code> or{" "}
              <code>stays</code> to the pack and they appear here.
            </Note>
          </Section>
        ) : null}
      </div>
    </>
  );
}
