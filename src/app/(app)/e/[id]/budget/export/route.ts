import { openEvent } from "@/lib/events";
import { computeBudget, perPersonSpread, tableColumns } from "@/lib/planner/budget";
import { tripFor } from "@/lib/planner/fromEvent";
import { plural } from "@/lib/planner/summary";

// The money page as a file.
//
// WHY A ROUTE RATHER THAN A BUTTON WITH AN ACTION: a spreadsheet is a DOWNLOAD, and the browser's own
// contract for one is a response with a filename on it. An action would have to build the file, encode it
// and hand it back through a form post — the same bytes, more moving parts, and it would break the one
// thing a form gives you for free: it works with the scripts off.
//
// IT READS THE SAME LEDGER THE PAGE DOES. computeBudget() is the page's own arithmetic, not a second
// implementation: a spreadsheet that disagreed with the screen would be worse than no spreadsheet, because
// it would be the copy somebody presented from.
//
// The columns are the page's columns and the rows are the page's rows, in the page's order, so the export
// is recognisable as the same table rather than a rearranged one. What it adds is the summary the page
// states in prose — per person, the group total, the target, the break-even — as figures a sheet can use.

const send = (body: string, filename: string): Response =>
  new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      // The filename is ours, and the event's name is in it: somebody with six of these open needs to
      // know which is which before they open one.
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
    },
  });

/** One field, quoted when it has to be, with the quotes doubled inside — RFC 4180, near enough. */
function field(value: unknown): string {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const row = (cells: readonly unknown[]): string => cells.map(field).join(",");

/** A name a filesystem will accept, because the event's name is whatever somebody typed. */
function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "event"
  );
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // The session and the event in one: openEvent() sends an anonymous visitor to the login and a stranger
  // to their own events, which is the same door every page behind here uses.
  const { event } = await openEvent(id);

  const trip = tripFor(event);
  const b = computeBudget(trip);
  const cols = tableColumns(trip);
  const thing = trip.copy.words.thing;
  // The range the page leads with, computed the same way it does.
  const spread = perPersonSpread(b.byParticipant);

  const lines: string[] = [];

  lines.push(row([trip.name]));
  lines.push(row([`${thing}, ${trip.totalDays === 1 ? "1 day" : `${trip.totalDays} days`}`, trip.pack.currency?.code ?? ""]));
  lines.push("");

  lines.push(row(["Day", "Date", "Where", "What", ...cols.map((c) => c.label), "Day total"]));
  for (const day of b.perDay) {
    lines.push(
      row([
        day.day,
        trip.fmt(trip.dateForDay(day.day), "short"),
        day.city,
        day.title,
        ...cols.map((c) => (day.bycat[c.id] ? day.bycat[c.id].toFixed(2) : "0.00")),
        day.total.toFixed(2),
      ]),
    );
  }

  // The footer row: the same figures the page prints under the table.
  lines.push(
    row([
      `Whole ${thing}, per person`,
      "",
      "",
      "",
      ...cols.map((c) => b.totals[c.id].toFixed(2)),
      (b.total).toFixed(2),
    ]),
  );

  lines.push("");
  lines.push(row(["Summary", "Figure"]));
  lines.push(row(["Per person", b.total.toFixed(2)]));
  lines.push(row(["People the money divides between", String(b.people)]));
  if (!spread.even) {
    // The range, when there is one: this is the figure the page leads with, and a sheet that only had the
    // average would be the number nobody pays.
    lines.push(row(["Per person, lowest", spread.low.toFixed(2)]));
    lines.push(row(["Per person, highest", spread.high.toFixed(2)]));
  }
  lines.push(row(["Group total", b.groupTotal.toFixed(2)]));
  if (trip.target) lines.push(row(["Target, per person", b.target.toFixed(2)]));
  if (b.flightsCat) lines.push(row([`${b.flightsCat.label}, per person`, b.totals[b.flightsCat.id].toFixed(2)]));
  lines.push(row(["Currency", trip.pack.currency?.code ?? ""]));

  // What each person is in for, which is the ledger underneath every figure above.
  lines.push("");
  lines.push(row(["Who", "What they pay"]));
  for (const person of trip.participants) {
    lines.push(row([person.name, (b.byParticipant[person.id] ?? 0).toFixed(2)]));
  }

  lines.push("");
  lines.push(row(["Exported", new Date().toISOString().slice(0, 10)]));
  lines.push(row([plural(b.perDay.length, "day"), "", "per person unless a row says otherwise"]));

  return send(lines.join("\r\n"), `${slug(trip.name)}-budget.csv`);
}
