import { computeBudget, groundTotal, isHeavyDay, scalingRows, tableColumns, type Budget as BudgetMath } from "@/lib/planner/budget";
import type { Trip } from "@/lib/planner/types";
import { Bar, Donut, Legend, Note, PageHero, Section, StatCard, Table } from "./shell";

// The money. Ported from renderBudget() in the prototype's engine/pages.js.
//
// The rule that shapes this page: with no target there is nothing to judge. The verdict line, the
// target stat card, the per-category target markers and the "heavy day" badges are all absent
// rather than showing zeroes, because a target of nothing is not a target.

export function Budget({ trip }: { trip: Trip }) {
  const C = trip.copy;
  const b = computeBudget(trip);
  const cols = tableColumns(trip);
  const ground = groundTotal(b);
  const scaling = scalingRows(trip, b);

  const heroLede = (
    <>
      {trip.bufferPerDay
        ? `Everything counted: flights, rooms, food, activities, transport, and a ${trip.money(
            trip.bufferPerDay,
          )}-a-day buffer for the things nobody predicts.`
        : "Everything counted, per person."}
      {trip.target ? ` Target was ${trip.money(b.target)} each.` : ""}
    </>
  );

  return (
    <>
      <PageHero eyebrow="The money" title={`${trip.money(b.total)} per person`} lede={heroLede} />

      <div className="pl-wrap" style={{ paddingTop: "1.8rem" }}>
        {trip.target ? (
          <div style={{ marginBottom: "1.4rem" }}>
            <Note tone={b.diff >= 0 ? "info" : "warn"}>
              {b.diff >= 0 ? (
                <>
                  <strong>{trip.money(b.diff)} under target.</strong> That is{" "}
                  {((b.diff / (b.total || 1)) * 100).toFixed(0)}% of headroom. Group total comes to{" "}
                  {trip.money(b.groupTotal)}.
                </>
              ) : (
                <>
                  <strong>{trip.money(Math.abs(b.diff))} over target.</strong> Group total comes to{" "}
                  {trip.money(b.groupTotal)}.
                </>
              )}
            </Note>
          </div>
        ) : null}

        <div className="pl-stat-grid">
          <StatCard k="Per person" v={trip.money(b.total)} n="whole trip" />
          <StatCard
            k="Per person / day"
            v={trip.money(Math.round(b.total / (trip.totalDays || 1)))}
            n={`${trip.totalDays} days`}
          />
          <StatCard k="Group total" v={trip.money(b.groupTotal)} n={`${b.people} × ${trip.money(b.total)}`} />
          {trip.target ? (
            <StatCard
              k="Target"
              v={trip.money(b.target)}
              n={b.diff >= 0 ? `${trip.money(b.diff)} spare` : `${trip.money(Math.abs(b.diff))} over`}
            />
          ) : null}
        </div>

        <section className="pl-section pl-grid pl-grid-2" style={{ alignItems: "start" }}>
          <div className="card">
            <div className="pl-card-head">
              <h2 style={{ margin: 0, fontSize: "1.2rem" }}>{C.budget.splitTitle}</h2>
              <span className="pl-badge">{C.budget.splitDesc}</span>
            </div>
            <div className="pl-donut-wrap">
              <Donut rows={b.rows} size={215} thickness={34} centerTop={trip.money(b.total)} centerBottom="per person" />
              <div style={{ flex: "1 1 260px" }}>
                <Legend money={trip.money} rows={b.rows} />
              </div>
            </div>
          </div>

          <div className="card">
            <div className="pl-card-head">
              <h2 style={{ margin: 0, fontSize: "1.2rem" }}>{C.budget.perCategoryTitle}</h2>
              {trip.target ? <span className="pl-badge">{C.budget.perCategoryTargetLabel}</span> : null}
            </div>
            <p style={{ fontSize: "0.88rem", color: "var(--color-muted)", marginBottom: "0.4rem" }}>
              <span dangerouslySetInnerHTML={{ __html: trip.t(C.budget.perCategoryDesc) }} />
            </p>
            <PerCategory trip={trip} b={b} />
          </div>
        </section>

        <Section title={C.budget.dayChartTitle} desc={C.budget.dayChartDesc}>
          <div className="card">
            <DayChart trip={trip} b={b} />
          </div>
        </Section>

        <Section title={C.budget.tableTitle} desc={<span dangerouslySetInnerHTML={{ __html: trip.t(C.budget.tableDesc) }} />}>
          <DayTable trip={trip} b={b} cols={cols} ground={ground} />
        </Section>

        {scaling.length ? (
          <Section title={C.budget.scalingTitle} desc={C.budget.scalingDesc}>
            <div className="card">
              <p>
                <span dangerouslySetInnerHTML={{ __html: trip.t(C.budget.scalingBody) }} />
              </p>
              <Table>
                <thead>
                  <tr>
                    <th scope="col">Travellers</th>
                    <th scope="col" className="pl-num">
                      {b.lodgingCat?.label} (per person, room divided)
                    </th>
                    <th scope="col" className="pl-num">
                      Everything else
                    </th>
                    <th scope="col" className="pl-num">
                      Per person
                    </th>
                    <th scope="col" className="pl-num">
                      Group total
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {scaling.map((r) => (
                    <tr key={r.travellers} style={r.isUs ? { background: "var(--color-wash)" } : undefined}>
                      <td>
                        {r.travellers} {r.isUs ? <span className="pl-badge pl-badge-accent">this trip</span> : null}
                      </td>
                      <td className="pl-num">{trip.money(r.roomsPerPerson)}</td>
                      <td className="pl-num">{trip.money(r.fixed)}</td>
                      <td className="pl-num">
                        <strong>{trip.money(Math.round(r.perPerson))}</strong>
                      </td>
                      <td className="pl-num">{trip.money(r.groupTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          </Section>
        ) : null}

        {C.budget.note ? (
          <Section>
            <Note>
              <span dangerouslySetInnerHTML={{ __html: trip.t(C.budget.note) }} />
            </Note>
          </Section>
        ) : null}
      </div>
    </>
  );
}

/* --------------------------------------------------------------- partials */

function PerCategory({ trip, b }: { trip: Trip; b: BudgetMath }) {
  const target = trip.target ? Math.round(trip.target / (b.rows.length || 1)) : 0;
  const max = Math.max(target || 0, b.rows.reduce((m, r) => Math.max(m, r.amount), 0)) || 1;

  return (
    <>
      {b.rows.map((row) => {
        const over = target > 0 && row.amount > target;
        return (
          <div key={row.id} style={{ padding: "0.7rem 0", borderBottom: "1px solid var(--color-rule)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", marginBottom: "0.35rem", fontSize: "0.9rem" }}>
              <span style={{ fontWeight: 650 }}>{row.label}</span>
              <span className="pl-num" style={{ fontSize: "0.85rem" }}>
                {trip.money(row.amount)}
              </span>
            </div>
            <div style={{ position: "relative" }}>
              <Bar pct={(row.amount / max) * 100} over={over} />
              {target ? (
                <div
                  title={`${trip.copy.budget.perCategoryTargetLabel} ${trip.money(target)}`}
                  style={{
                    position: "absolute",
                    top: -3,
                    bottom: -3,
                    left: `calc(${((target / max) * 100).toFixed(2)}% - 1px)`,
                    width: 2,
                    background: "var(--color-ink)",
                    opacity: 0.45,
                  }}
                />
              ) : null}
            </div>
            {target ? (
              <div style={{ fontSize: "0.78rem", color: "var(--color-muted)", marginTop: "0.3rem" }}>
                {over ? <span className="pl-badge pl-badge-late">over {trip.copy.budget.perCategoryTargetLabel}</span> : null}{" "}
                {trip.copy.budget.perCategoryTargetLabel} {trip.money(target)}
              </div>
            ) : null}
          </div>
        );
      })}
    </>
  );
}

function DayChart({ trip, b }: { trip: Trip; b: BudgetMath }) {
  const max = b.maxDay || 1;
  // Flights are not per-day, so they never appear in the daily stack.
  const order = trip.categories.filter((c) => c.source !== "flights");

  return (
    <>
      <div style={{ display: "flex", gap: "0.7rem", alignItems: "flex-end", overflowX: "auto", paddingBottom: "0.4rem" }}>
        {b.perDay.map((d) => (
          <div
            key={d.day}
            style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.3rem", flex: "1 1 0", minWidth: 0 }}
          >
            <div className="pl-num" style={{ fontSize: "0.7rem", color: "var(--color-muted)" }}>
              {trip.money(d.total)}
            </div>
            <div
              title={`Day ${d.day}: ${d.title} - ${trip.money(d.total)}`}
              style={{
                width: "100%",
                maxWidth: 58,
                height: 150,
                background: "var(--color-shade)",
                borderRadius: 6,
                display: "flex",
                flexDirection: "column-reverse",
                overflow: "hidden",
              }}
            >
              {order.map((c) => {
                const amt = d.bycat[c.id] || 0;
                if (!amt) return null;
                return (
                  <span
                    key={c.id}
                    title={`${c.label}: ${trip.money(amt)}`}
                    style={{ display: "block", height: `${((amt / max) * 100).toFixed(1)}%`, background: c.color }}
                  />
                );
              })}
            </div>
            <div style={{ fontSize: "0.68rem", color: "var(--color-muted)", fontWeight: 700 }}>D{d.day}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", marginTop: "1rem", fontSize: "0.82rem" }}>
        {order.map((c) => (
          <span key={c.id} style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
            <span style={{ width: 11, height: 11, borderRadius: 3, background: c.color }} />
            {c.label}
          </span>
        ))}
      </div>
    </>
  );
}

function DayTable({ trip, b, cols, ground }: { trip: Trip; b: BudgetMath; cols: ReturnType<typeof tableColumns>; ground: number }) {
  return (
    <>
      <Table>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Where</th>
            {cols.map((c) => (
              <th key={c.id} scope="col" className="pl-num">
                {c.label}
              </th>
            ))}
            <th scope="col" className="pl-num">
              Day total
            </th>
          </tr>
        </thead>
        <tbody>
          {b.perDay.map((d) => (
            <tr key={d.day}>
              <td>
                <strong>Day {d.day}</strong>
                <div style={{ color: "var(--color-muted)", fontSize: "0.82rem" }}>{trip.fmt(trip.dateForDay(d.day), "short")}</div>
              </td>
              <td>
                {d.city}
                <div style={{ color: "var(--color-muted)", fontSize: "0.82rem" }}>{d.title}</div>
              </td>
              {cols.map((c) => {
                const amt = d.bycat[c.id] || 0;
                return (
                  <td key={c.id} className="pl-num">
                    {amt ? trip.money(amt) : "—"}
                  </td>
                );
              })}
              <td className="pl-num">
                <strong>{trip.money(d.total)}</strong>
                {isHeavyDay(trip, d.total) ? <span className="pl-badge pl-badge-late">heavy</span> : null}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={2}>Whole trip, per person</td>
            {cols.map((c) => (
              <td key={c.id} className="pl-num">
                {trip.money(b.totals[c.id])}
              </td>
            ))}
            <td className="pl-num">{trip.money(ground)}</td>
          </tr>
        </tfoot>
      </Table>
      {b.flightsCat ? (
        <p style={{ fontSize: "0.85rem", color: "var(--color-muted)", marginTop: "0.8rem" }}>
          {b.flightsCat.label} ({trip.money(b.totals[b.flightsCat.id])} per person) sit outside the daily table.{" "}
          {b.lodgingCat
            ? `A room is priced for the room, so accommodation is the whole price divided by ${
                b.people > 1 ? `${b.people} — one person's share of it` : "one"
              }.`
            : ""}
        </p>
      ) : null}
    </>
  );
}
