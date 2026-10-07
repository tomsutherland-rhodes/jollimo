import { MS_DAY } from "@/lib/planner/util";
import type { Trip } from "@/lib/planner/types";
import { PackingList, type PackCategory } from "./PackingList";
import { Kv, Note, PageHero, Section, Table, kvItems } from "./shell";

// Packing and bookings. Ported from renderPacking() in the prototype's engine/pages.js.

export function Packing({ trip }: { trip: Trip }) {
  const C = trip.copy;
  const bookings = trip.pack.bookings || [];
  const packing = trip.pack.packing || [];

  const countdown = countdownFor(trip);

  // Owner labels are resolved here, on the server, because they need the trip's own words — and
  // because the client component has no business knowing about friendName or the "you" setting.
  const categories: PackCategory[] = packing.map((cat) => ({
    category: cat.category,
    items: (cat.items || []).map((item) => ({
      key: `${cat.category}|${item.text}`,
      text: item.text,
      owner: trip.ownerLabel(item.owner),
    })),
  }));

  const tips = C.packing.tips;
  const before = C.packing.beforeYouGo;

  return (
    <>
      <PageHero
        eyebrow="Before you go"
        title={
          <>
            {C.packing.listTitle || "Packing"}
            {bookings.length ? " & bookings" : ""}
          </>
        }
        lede="Tick things off as you go. The ticks are saved in this browser only, so they survive a refresh but not a different device — they are not shared with anybody else on the trip yet."
      />

      <div className="pl-wrap" style={{ paddingTop: "1.8rem" }}>
        <div style={{ marginBottom: "1.6rem" }}>
          <Note>{countdown}</Note>
        </div>

        {bookings.length ? (
          <Section title={C.packing.bookingsTitle} desc={C.packing.bookingsDesc}>
            <Table>
              <thead>
                <tr>
                  <th scope="col">What</th>
                  <th scope="col">Status</th>
                  <th scope="col">When</th>
                  <th scope="col" className="pl-num">
                    Cost
                  </th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((bk, i) => (
                  <tr key={i}>
                    <td>
                      <strong>{bk.what}</strong>
                      {bk.note ? (
                        <div style={{ color: "var(--color-muted)", fontSize: "0.85rem", marginTop: "0.2rem" }}>{bk.note}</div>
                      ) : null}
                    </td>
                    <td>
                      {bk.done ? (
                        <span className="pl-badge pl-badge-accent">done</span>
                      ) : (
                        <span className="pl-badge">to do</span>
                      )}
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>{bk.when}</td>
                    <td className="pl-num">{bk.cost ? trip.money(bk.cost) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Section>
        ) : null}

        {packing.length ? (
          <Section title={C.packing.listTitle} desc={C.packing.listDesc}>
            <PackingList slug={trip.slug} categories={categories} />
            <p style={{ fontSize: "0.85rem", color: "var(--color-muted)", marginTop: "1.2rem" }}>
              Ticks are stored in this browser. Clearing your browsing data clears them.
            </p>
          </Section>
        ) : null}

        {tips || before ? (
          <Section>
            <div className="pl-grid pl-grid-2">
              {tips ? (
                <div className="card">
                  <h3>{tips.title}</h3>
                  {tips.body ? (
                    <p dangerouslySetInnerHTML={{ __html: trip.t(tips.body) }} />
                  ) : null}
                  <Kv items={kvItems(tips.items)} />
                </div>
              ) : null}
              {before ? (
                <div className="card">
                  <h3>{before.title}</h3>
                  <Kv items={kvItems(before.items)} />
                </div>
              ) : null}
            </div>
          </Section>
        ) : null}
      </div>
    </>
  );
}

/**
 * How long until the trip, or how far into it you are.
 *
 * Counted in UTC from midnight, like everything else here: a trip date is a calendar date, and
 * "3 days to go" must not become "2 days" for somebody reading it in the evening.
 */
function countdownFor(trip: Trip): string {
  const now = new Date();
  const midnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const diff = Math.round((trip.startDate.getTime() - midnight.getTime()) / MS_DAY);

  if (diff > 1) return `${diff} days to go. Worth checking what still needs booking.`;
  if (diff === 1) return "Tomorrow. Passport, charger, and the printed bookings.";
  if (diff === 0) return "Today. Go.";
  if (diff >= -trip.totalDays) return `You are on the trip. Day ${Math.abs(diff) + 1} of ${trip.totalDays}.`;
  return "Trip finished. Hope it was good.";
}
