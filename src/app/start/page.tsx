import Link from "next/link";
import { Logo } from "@/components/Logo";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { CURRENCIES, EVENT_TYPE_KEYS, type Currency, type EventTypeKey } from "@/lib/types";
import { EVENT_TYPE_LIST, FEE_FLAT_SGD } from "@/lib/knowledge";
import { stampEvent } from "@/lib/stamp";
import { cardSetupUrl, hasCard, isCompCode, stripeConfigured } from "@/lib/fee";
import { addDays, todayISO } from "@/lib/dates";
import { Note, Why } from "@/components/ui";
import { SubmitReason } from "@/components/SubmitReason";

export const dynamic = "force-dynamic";

async function start(formData: FormData) {
  "use server";
  const session = await requireSession();
  const name = String(formData.get("name") ?? "").trim();
  const type = String(formData.get("type") ?? "birthday") as EventTypeKey;
  const date = String(formData.get("date") ?? "");
  // Ends. Most events never fill this in, and an end that is not after the start is not an end, so
  // stamping an ordinary one-day event never mentions the column at all. See lib/stamp.ts.
  const endRaw = String(formData.get("endDate") ?? "");
  const endDate = /^\d{4}-\d{2}-\d{2}$/.test(endRaw) && endRaw > date ? endRaw : null;
  const place = String(formData.get("place") ?? "");
  const headcount = Math.max(1, parseInt(String(formData.get("headcount") ?? "0"), 10) || 1);
  const currency = String(formData.get("currency") ?? "SGD") as Currency;
  const hotWeather = formData.get("hot") === "on";
  // Selling tickets is a decision, so it is asked rather than assumed. Unticking it is what an
  // organiser of a trip, a private party or a collection does, and it keeps ticketing out of the
  // plan from the first moment: no page in the navbar, no ticket jobs, no shop.
  const notSellingTickets = formData.get("tickets") !== "on";
  const purpose = String(formData.get("purpose") ?? "").trim().slice(0, 300);
  const targetRaw = String(formData.get("target") ?? "").replace(/[^0-9.]/g, "");
  const target = targetRaw ? parseFloat(targetRaw) : null;
  const agreed = formData.get("agree") === "on";
  const code = String(formData.get("code") ?? "").trim();
  const comped = isCompCode(code);
  if (code && !comped) redirect(`/start?err=code&type=${type}`);
  if (!name || !date || !EVENT_TYPE_KEYS.includes(type) || !CURRENCIES.includes(currency) || !agreed) {
    redirect("/start?err=1");
  }
  const event = await stampEvent({ accountId: session.account.id, name, type, date, endDate, place, headcount, purpose, target, currency, hotWeather, comped, notSellingTickets });
  if (!comped && stripeConfigured() && !hasCard(session.account)) {
    const url = await cardSetupUrl(session.account, `/e/${event.id}`);
    redirect(url);
  }
  redirect(`/e/${event.id}`);
}

export default async function Start({ searchParams }: { searchParams: Promise<{ err?: string; type?: string }> }) {
  const session = await requireSession();
  const { err, type } = await searchParams;
  const needsCard = stripeConfigured() && !hasCard(session.account);
  const typeOk = type && (EVENT_TYPE_KEYS as readonly string[]).includes(type) ? type : "birthday";
  return (
    <main className="min-h-screen mx-auto max-w-6xl w-full">
      <header className="flex items-center justify-between px-6 md:px-20 py-6 border-b border-rule">
        <Logo />
        <Link href="/" className="text-sm font-medium no-underline">My events</Link>
      </header>
      <div className="px-6 md:px-20 py-12 grid md:grid-cols-12 gap-10">
        <div className="md:col-span-5 flex flex-col gap-6">
          <div className="eyebrow text-accent">Day 1</div>
          <h1 className="display text-5xl md:text-7xl">What is it?</h1>
          <Note lead="Four things. Change any of it later.">A name, a date, a kind of event and a guess at the numbers is enough. From that I lay out the whole thing. The path, the seats, the budget, the shopping list, what goes wrong. The rest of the boxes are under More, and you can fill them in any time.</Note>
        </div>
        <form action={start} className="md:col-span-7 flex flex-col gap-6 max-w-xl">
          <div>
            <label className="label" htmlFor="name">Name</label>
            <input id="name" name="name" className="field text-lg" required placeholder="Gran's 80th" autoFocus />
          </div>
          <div>
            <label className="label" htmlFor="type">Kind of event</label>
            <select id="type" name="type" className="field text-lg" defaultValue={typeOk}>
              {EVENT_TYPE_LIST.map((t) => (
                <option key={t.key} value={t.key}>{t.name}</option>
              ))}
            </select>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="label" htmlFor="date">Date</label>
              <input id="date" name="date" type="date" className="field text-lg" required min={todayISO()} defaultValue={addDays(todayISO(), 45)} />
            </div>
            <div>
              <label className="label" htmlFor="headcount">How many people</label>
              <input id="headcount" name="headcount" type="number" min={1} className="field text-lg" required defaultValue={40} />
            </div>
          </div>

          <details className="why">
            <summary>More</summary>
            <div className="flex flex-col gap-5 pt-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="label" htmlFor="place">Where</label>
                  <input id="place" name="place" className="field" placeholder="At home, or the name of a venue" />
                </div>
                <div>
                  <label className="label" htmlFor="endDate">Ends</label>
                  <input id="endDate" name="endDate" type="date" className="field" min={todayISO()} />
                  <p className="help mt-2">Leave it blank if it is all one day. A show over three nights, or a fair over a weekend, gets its last day here. Each day gets its own running order.</p>
                </div>
              </div>
              <div>
                <label className="label" htmlFor="purpose">What it is for, in one sentence</label>
                <input id="purpose" name="purpose" className="field" placeholder="Gran turns eighty and the whole family is coming" maxLength={300} />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="label" htmlFor="target">Money target</label>
                  <input id="target" name="target" className="field num" inputMode="decimal" placeholder="If there is one" />
                </div>
                <div>
                  <label className="label" htmlFor="currency">Currency</label>
                  <select id="currency" name="currency" className="field" defaultValue="SGD">
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="checkbox" name="hot" className="w-5 h-5" />
                <span>It will probably be hot</span>
              </label>
              <div>
                <label className="label" htmlFor="code">Code</label>
                <input id="code" name="code" className="field sm:w-60" placeholder="If you were given one" autoComplete="off" />
              </div>
            </div>
          </details>

          <div className="card flex flex-col gap-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input type="checkbox" name="tickets" className="w-5 h-5 mt-0.5" defaultChecked />
              <span>
                We are selling tickets.
                <span className="block text-sm text-muted">
                  Untick it for a trip, a private party, or anything where people pay you directly.
                  Ticketing then stays out of the plan: no ticket jobs, no ticket page, and nothing
                  about tickets for your guests to wonder about.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-3 cursor-pointer">
              <input type="checkbox" name="agree" className="w-5 h-5 mt-0.5" required />
              {/* The box is an agreement, so it says so. It used to read as a notice about a fee,
                  which is the one thing on this page a person would rather leave alone — and it is
                  the box that starts the event. */}
              <span>I agree to the fee — S${FEE_FLAT_SGD} for this event, charged when it goes live.</span>
            </label>
            <Why label="About the fee">
              S${FEE_FLAT_SGD}.
              Nothing is charged until the event goes live, which is when you publish its public page or send the first invitations. Until then you can plan, budget and brief suppliers for free. If the card fails on the day, the event goes read-only until it is fixed. A code from Jollimo waives the fee for one event, and no card is needed. The fee still shows on your budget, marked waived.
              {needsCard ? " You will put a card on file with Stripe on the next screen." : ""}
            </Why>
          </div>
          {err === "code" ? <p className="text-late">That code is not one Jollimo knows. Check it, or leave the box blank.</p> : err ? <p className="text-accent">Something is missing. Name, kind, date, people, and the fee box ticked.</p> : null}
          <SubmitReason className="btn btn-accent text-lg px-8 py-4" busy="Laying it out, a few seconds…">Start</SubmitReason>
        </form>
      </div>
    </main>
  );
}
