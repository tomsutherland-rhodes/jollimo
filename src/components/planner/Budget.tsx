import { computeBudget, groundTotal, groupBudgets, isHeavyDay, scalingRows, tableColumns, type BreakEven, type Budget as BudgetMath, type GroupBudget } from "@/lib/planner/budget";
import { Fragment, type ReactNode } from "react";
import type { Trip } from "@/lib/planner/types";
import { Bar, Donut, Kv, Legend, Note, PageHero, Section, StatCard, Table } from "./shell";
import { plural } from "@/lib/planner/summary";

// The money. Ported from renderBudget() in the prototype's engine/pages.js, and since grown the one
// thing the prototype never had: a way to set the numbers this page is judged against.
//
// `numbers` is that form, handed in by the page — the component stays presentational and the action
// stays in the route, which is how the board does it too. It arrives as a CLOSED disclosure, so the
// page somebody prints or shares is still just the money.
//
// The other rule that shapes this page: with no target there is nothing to judge. The verdict line,
// the target stat card, the per-category target markers and the "heavy day" badges are all absent
// rather than showing zeroes, because a target of nothing is not a target.

export function Budget({
  trip,
  numbers,
  linesByDay,
  linesNote,
  breakEven,
  sellable,
  forOthers,
}: {
  trip: Trip;
  numbers?: ReactNode;
  /** One editor per day, for the row under that day in the numbers table. */
  linesByDay?: (ReactNode | undefined)[];
  /** Shown under the table when no day has anything on it to price. */
  linesNote?: ReactNode;
  /** How many places must sell before this covers itself, for an event with a price. */
  breakEven?: BreakEven | null;
  /** Whether this type may sell at all — it decides whether the page mentions a price. */
  sellable?: boolean;
  forOthers?: boolean;
}) {
  const C = trip.copy;
  const b = computeBudget(trip);
  const cols = tableColumns(trip);
  const ground = groundTotal(b);
  const scaling = scalingRows(trip, b);

  // What each person pays, and whether that is worth a table at all.
  //
  // Not a judgement — a redundancy check. If everybody is on every line, the list is five copies
  // of one number and the stat cards above already say it. A trip where somebody joined for two
  // days of it is exactly the case this exists for.
  const shares = Object.entries(b.byParticipant).map(([id, amount]) => ({ id, amount }));
  const sharesDiffer = shares.length > 1 && shares.some((s) => Math.abs(s.amount - shares[0].amount) > 0.005);

  // The breakaway budgets: named sets of people whose per-person elements add up to a budget of
  // their own. Empty when the plan names no groups, which is why the section is not shown then.
  const groups = groupBudgets(trip, b);

  // WHAT THE HEADLINE IS DEPENDS ON WHO THE EVENT IS FOR — the money's half of the first question.
  // Planning it together, the figure everybody argues about is the per-person one ("can we do this for
  // R2,500 each"). Arranging it FOR other people, the figure that matters is what the whole thing costs
  // whoever is paying ("this trip is R12,400"). One ledger answers both; only the axis changes, and the
  // per-person figure is still on every stat card and in every table below.
  const headline = forOthers
    ? `${trip.money(b.groupTotal)} in total`
    : `${trip.money(b.total)} per person`;

  const heroLede = forOthers ? (
    <>
      Everything counted: flights, rooms, food, activities, transport
      {trip.bufferPerDay
        ? `, and a ${trip.money(trip.bufferPerDay)}-a-day buffer for the things nobody predicts`
        : ""}
      . {b.people === 1 ? "One person" : `${b.people} people`}, which is {trip.money(b.total)} each.
      {trip.target ? ` Target was ${trip.money(b.target)} each.` : ""}
    </>
  ) : (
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
      <PageHero eyebrow="The money" title={headline} lede={heroLede} />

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
          <StatCard k="Per person" v={trip.money(b.total)} n={`whole ${C.words.thing}`} />
          <StatCard
            k="Per person / day"
            v={trip.money(Math.round(b.total / (trip.totalDays || 1)))}
            n={plural(trip.totalDays, "day")}
          />
          <StatCard k="Group total" v={trip.money(b.groupTotal)} n={`${b.people} × ${trip.money(b.total)}`} />
          {breakEven ? (
            <StatCard
              k="Break-even"
              v={breakEven.places === null ? "—" : String(breakEven.places)}
              n={
                breakEven.places === null
                  ? "a place covers nothing"
                  : breakEven.places === 1
                    ? `place at ${trip.money(breakEven.price)}`
                    : `places at ${trip.money(breakEven.price)}`
              }
            />
          ) : null}
          {trip.target ? (
            <StatCard
              k="Target"
              v={trip.money(b.target)}
              n={b.diff >= 0 ? `${trip.money(b.diff)} spare` : `${trip.money(Math.abs(b.diff))} over`}
            />
          ) : null}
        </div>

        {/* THE BREAK-EVEN, SAID AS A SENTENCE AS WELL AS A NUMBER, because the number alone does not
            say whether the plan reaches it. Everything after "cover" is the arithmetic the card cannot
            fit: what is planned, and what that leaves or falls short by. */}
        {breakEven ? (
          <p className="text-sm text-muted" style={{ marginTop: "0.9rem", maxWidth: "46rem" }} data-break-even>
            {breakEven.places === null ? (
              <>
                A place at {trip.money(breakEven.price)} brings {trip.money(breakEven.net)} once the fee is
                out of it, so no number of them covers {trip.money(b.groupTotal)}.
              </>
            ) : breakEven.headroom === null ? (
              <>
                Sell {breakEven.places} at {trip.money(breakEven.price)} to cover {trip.money(b.groupTotal)}{" "}
                — about {trip.money(breakEven.net)} kept per place.
              </>
            ) : breakEven.headroom >= 0 ? (
              <>
                Sell {breakEven.places} at {trip.money(breakEven.price)} to cover {trip.money(b.groupTotal)}.
                The {plural(breakEven.planned, "place")} planned leaves{" "}
                {plural(breakEven.headroom, "place")} in hand.
              </>
            ) : (
              <>
                Sell {breakEven.places} at {trip.money(breakEven.price)} to cover {trip.money(b.groupTotal)}.
                The {plural(breakEven.planned, "place")} planned is{" "}
                {plural(Math.abs(breakEven.headroom), "place")} short — worth knowing before the price goes
                on the poster.
              </>
            )}
          </p>
        ) : sellable ? (
          <p className="text-sm text-muted" style={{ marginTop: "0.9rem", maxWidth: "46rem" }}>
            Put a price on a place and this page will say how many have to sell before the cost is
            covered.
          </p>
        ) : null}

        {/* What the page is judged against, and the only place any of it can be set. Closed, so the
            plan somebody prints or shares is the money and not a form — and a disclosure rather than a
            mode, so it works with no scripts, on a keyboard, and on a pointer that cannot drag. */}
        {numbers ? (
          <details className="pl-change no-print" data-money-numbers>
            <summary>{trip.target ? "Change the target and the estimates" : "Set a target, and the estimates"}</summary>
            <p className="text-sm text-muted" style={{ margin: "0.6rem 0 0", maxWidth: "46rem" }}>
              All three numbers are per person and all three are optional. Leave the target empty and this
              page stops judging: no verdict, no marker on the bars. The flight estimate is counted once for
              whoever is coming, and the daily pad is added to every day. If this plan has no
              Flights or Buffer line in its budget, saving adds one, so a figure you type is counted
              rather than lost. The comparison against an even split is off unless it is asked for —
              this page says what people pay, and an even split is an agreement, not a default.
            </p>
            {numbers}
          </details>
        ) : null}

        {/* LINE BY LINE, UNDER ITS OWN DAY, and it is where the numbers are for the reason the page
            exists: this is the page where a wrong figure is noticed, so it is the page where a wrong
            figure should be fixable — and four sections away from the figure is not "here". Handed in
            by the route rather than written here, because the component stays presentational and the
            write stays in the page, the same shape as the numbers form above.

            A second HANDLE on the plan's own lines, not a second ledger: every field is a block's cost
            or a night's, and saving goes through the same actions The Plan's forms post to. Closed, so
            the page somebody prints or shares is still the money rather than a form. */}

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

        <Section
          title={C.budget.tableTitle}
          desc={
            <>
              <span dangerouslySetInnerHTML={{ __html: trip.t(C.budget.tableDesc) }} />{" "}
              {/* THE SAME TABLE, AS A FILE. A plain link rather than a form: a download is a GET, it works
                  with the scripts off, and the route reads this page's own arithmetic. */}
              <a className="no-print" href={`/e/${trip.slug}/budget/export`} style={{ fontWeight: 600 }}>
                Download as CSV
              </a>
            </>
          }
        >
          <DayTable trip={trip} b={b} cols={cols} ground={ground} linesByDay={linesByDay} linesNote={linesNote} />
        </Section>

        {sharesDiffer ? (
          <Section
            title="What each person pays"
            desc="Every line charged to the people it is for. Somebody who was on fewer things owes less, and this is the list the money is collected against."
          >
            <div className="card">
              <WhoPays trip={trip} b={b} />
            </div>
          </Section>
        ) : null}

        {groups.length ? (
          <Section
            title="Breakaway budgets"
            desc="Every line on this plan is per person underneath. A named set of people — a couple, a room, the ones who travelled — has a budget of its own: their lines, added together. The groups are made on the editor."
          >
            <div className="pl-grid pl-grid-2" style={{ alignItems: "start" }}>
              {groups.map((group) => (
                <GroupCard key={group.id} trip={trip} group={group} />
              ))}
            </div>
          </Section>
        ) : null}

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
                        {r.travellers}{" "}
                        {r.isUs ? (
                          <span className="pl-badge pl-badge-accent">as planned</span>
                        ) : null}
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

/**
 * One breakaway budget: a named configuration of people, and what their per-person elements
 * come to between them.
 *
 * The combined figure is the headline — it is what the group itself has to find — and each
 * member's own amount sits under it rather than being averaged into it, because the members of
 * a couple do not pay the same just because they are a couple. No even split is computed and
 * none is shown: the combined figure and the members' own amounts are the whole of it.
 */
function GroupCard({ trip, group }: { trip: Trip; group: GroupBudget }) {
  const names = new Map(trip.participants.map((person) => [person.id, person.name]));

  return (
    <div className="card">
      <div className="pl-card-head">
        <h3 style={{ margin: 0, fontSize: "1.15rem" }}>{group.name}</h3>
        <span className="pl-badge">
          {group.members.length} {group.members.length === 1 ? "person" : "people"}
        </span>
      </div>

      <div style={{ padding: "0.6rem 0 0.9rem" }}>
        <div className="pl-stat-k">Between them, the whole {trip.copy.words.thing}</div>
        <div style={{ fontSize: "2rem", fontWeight: 700, lineHeight: 1.2 }}>{trip.money(group.combined)}</div>
      </div>

      <Kv
        items={group.members.map((member) => ({
          k: names.get(member.id) ?? member.id,
          v: trip.money(member.amount),
        }))}
      />

      <div style={{ marginTop: "0.9rem" }}>
        <Legend money={trip.money} rows={group.rows} />
      </div>
    </div>
  );
}

/**
 * The ledger: what each person actually pays.
 *
 * Money that leaves their pocket, not a share of a headline number — a room for three of five
 * people puts the room on those three and nothing on the other two. The comparison against an
 * even split is the plan's choice rather than a default: the column appears only when the plan
 * asks for it, because a split nobody agreed to is nobody's yardstick.
 */
function WhoPays({ trip, b }: { trip: Trip; b: BudgetMath }) {
  const names = new Map(trip.participants.map((person) => [person.id, person.name]));
  const even = trip.pack.budget?.evenSplit === true;
  const rows = Object.entries(b.byParticipant)
    .map(([id, amount]) => ({ id, name: names.get(id) ?? id, amount }))
    .sort((a, z) => z.amount - a.amount);
  const collected = rows.reduce((sum, row) => sum + row.amount, 0);

  return (
    <Table>
      <thead>
        <tr>
          <th scope="col">Who</th>
          <th scope="col" className="pl-num">
            What they pay
          </th>
          {even ? (
            <th scope="col" className="pl-num">
              Against even
            </th>
          ) : null}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const diff = row.amount - b.total;
          return (
            <tr key={row.id}>
              <td>{row.name}</td>
              <td className="pl-num">
                <strong>{trip.money(row.amount)}</strong>
              </td>
              {even ? (
                <td className="pl-num">
                  {Math.abs(diff) < 0.005 ? "—" : `${diff > 0 ? "+" : ""}${trip.money(diff)}`}
                </td>
              ) : null}
            </tr>
          );
        })}
      </tbody>
      <tfoot>
        <tr>
          <td>Between them</td>
          <td className="pl-num">{trip.money(collected)}</td>
          {even ? <td className="pl-num">{trip.money(b.total)} each if it were even</td> : null}
        </tr>
      </tfoot>
    </Table>
  );
}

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

function DayTable({
  trip,
  b,
  cols,
  ground,
  linesByDay,
  linesNote,
}: {
  trip: Trip;
  b: BudgetMath;
  cols: ReturnType<typeof tableColumns>;
  ground: number;
  linesByDay?: (ReactNode | undefined)[];
  linesNote?: ReactNode;
}) {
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
          {b.perDay.map((d) => {
            // The day's own lines, in a row under the numbers they made. A day with nothing on it has
            // no editor and no row: there is no figure to change and nothing to look at.
            const lines = linesByDay?.[d.day - 1];
            return (
              <Fragment key={d.day}>
                <tr>
                  <td>
                    <strong>Day {d.day}</strong>
                    <div style={{ color: "var(--color-muted)", fontSize: "0.82rem" }}>
                      {trip.fmt(trip.dateForDay(d.day), "short")}
                    </div>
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
                {lines ? (
                  <tr className="no-print" data-day-edit={d.day}>
                    <td colSpan={cols.length + 2} style={{ padding: "0.2rem 0.6rem 0.6rem" }}>
                      <details className="pl-change" data-money-lines>
                        <summary>Change Day {d.day}&rsquo;s lines</summary>
                        <p className="text-sm text-muted" style={{ margin: "0.6rem 0 0", maxWidth: "46rem" }}>
                          Every line behind the numbers above, with the price the plan holds. A change here
                          is a change to the plan — the days, the cards and this page all read the same
                          ledger — so the figures move as soon as one is saved. A line with no price yet can
                          be given one, which is how a cost somebody forgot gets into the total.
                        </p>
                        <div style={{ marginTop: "0.7rem" }}>{lines}</div>
                      </details>
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={2}>Whole {trip.copy.words.thing}, per person</td>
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
      {linesNote}
    </>
  );
}

