import { Logo } from "@/components/Logo";
import { notFound, redirect } from "next/navigation";
import { getStore, now } from "@/lib/store";
import { longDate } from "@/lib/dates";
import { logReply } from "@/lib/mail";

export const dynamic = "force-dynamic";

// A supplier's reply page. The link in the brief opens it. It already knows who they are and which event.

async function reply(token: string, formData: FormData) {
  "use server";
  const store = await getStore();
  const s = await store.findOne("suppliers", { token });
  if (!s) notFound();
  const text = String(formData.get("reply") ?? "").trim().slice(0, 4000);
  const quoteRaw = String(formData.get("quote") ?? "").replace(/[^0-9.]/g, "");
  const quote = quoteRaw ? parseFloat(quoteRaw) : null;
  const available = String(formData.get("available") ?? "");
  if (!text && quote == null && !available) redirect(`/r/${token}?err=1`);
  const full = `${available === "yes" ? (s.kind === "sponsor" ? "Yes, happy to help. " : "Available on the date. ") : available === "no" ? (s.kind === "sponsor" ? "Not this time. " : "Not available on the date. ") : ""}${text}`.trim();
  await store.update("suppliers", s.id, { replyText: full, quote: quote ?? s.quote, repliedAt: now() });
  await logReply(s.eventId, s.name, s.email, `${s.name} replied${quote != null ? `, quote ${quote}` : ""}`, full);
  redirect(`/r/${token}?done=1`);
}

export default async function Reply({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ done?: string; err?: string }> }) {
  const { token } = await params;
  const { done, err } = await searchParams;
  const store = await getStore();
  const s = await store.findOne("suppliers", { token });
  if (!s) notFound();
  const event = await store.get("events", s.eventId);
  if (!event) notFound();
  const action = reply.bind(null, token);

  return (
    <main className="min-h-screen px-6 md:px-20 py-12 max-w-2xl mx-auto flex flex-col gap-8">
      <Logo size="sm" href={null} />
      <div className="flex flex-col gap-3">
        <div className="eyebrow text-accent">{event.name}, {longDate(event.date)}</div>
        <h1 className="display text-5xl">Hello {s.name}</h1>
        <p className="text-ink-soft leading-relaxed">{s.kind === "sponsor" ? "The organiser is asking for your help. Here is what they wrote. Reply below and it lands straight with them. No account, no password." : "The organiser asked for a quote. Here is what they wrote. Reply below and it lands straight with them. No account, no password."}</p>
      </div>
      <div className="note" style={{ borderLeftColor: "#161616" }}>
        <pre className="whitespace-pre-wrap font-[inherit]">{s.briefText}</pre>
      </div>
      {done ? (
        <div className="card">
          <p className="text-lg">Thank you. Your reply is with the organiser. They will be in touch.</p>
          {s.replyText ? <p className="mt-3 text-sm text-muted whitespace-pre-wrap">{s.replyText}</p> : null}
        </div>
      ) : (
        <form action={action} className="card flex flex-col gap-4">
          <div>
            <span className="label">{s.kind === "sponsor" ? "Can you help?" : `Are you available on ${longDate(event.date)}?`}</span>
            <div className="flex gap-4 text-sm">
              <label className="flex items-center gap-2 cursor-pointer"><input type="radio" name="available" value="yes" className="w-5 h-5" /> Yes</label>
              <label className="flex items-center gap-2 cursor-pointer"><input type="radio" name="available" value="no" className="w-5 h-5" /> No</label>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="quote">{s.kind === "sponsor" ? `Roughly what it is worth, in ${event.currency}, if you know` : `Your rough price, in ${event.currency}`}</label>
            <input id="quote" name="quote" className="field num" inputMode="decimal" defaultValue={s.quote ?? ""} />
          </div>
          <div>
            <label className="label" htmlFor="reply">Anything else</label>
            <textarea id="reply" name="reply" className="field" rows={6} defaultValue={s.replyText} placeholder={s.kind === "sponsor" ? "What you can give, and how you would like to be thanked" : "What you can offer, what is included, anything you need from the organiser"} />
          </div>
          {err ? <p className="text-late text-sm">Say something before sending.</p> : null}
          <button className="btn btn-accent self-start" type="submit">Send my reply</button>
        </form>
      )}
    </main>
  );
}
