import { loadEvent } from "@/lib/events";
import { mailConfigured } from "@/lib/mail";
import { PageTitle, Note, Notice } from "@/components/ui";
import { cap, wordsFor } from "@/lib/words";

export default async function Messages({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await loadEvent(id);
  const people = wordsFor(b.event.type);
  const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  // Failures used to be recorded and then never mentioned again, so the page could claim a brief
  // had gone out while nothing had arrived. Say how many did not leave, at the top.
  const failed = b.messages.filter((m) => m.status === "failed");

  return (
    <div className="flex flex-col gap-10 max-w-3xl">
      <PageTitle eyebrow="One house" title="Messages" />
      <Note lead="Every email out and every reply in.">Nothing about this event lives only in an inbox. Suppliers, {people.many} and seat holders all get their emails from here, and their replies land here.</Note>
      {!mailConfigured() ? <Notice>Email is not connected, so messages marked logged were written but not sent. Connect it in the settings file and they go out by themselves.</Notice> : null}
      {failed.length > 0 ? (
        <Notice>
          {failed.length} message{failed.length === 1 ? "" : "s"} did not leave, so whoever {failed.length === 1 ? "it was" : "they were"} meant for has not heard. Send {failed.length === 1 ? "it" : "them"} again from the page {failed.length === 1 ? "it belongs" : "they belong"} to: Suppliers, or {cap(people.many)}.
        </Notice>
      ) : null}
      <div className="rule-top">
        {b.messages.length === 0 ? <p className="py-6 text-muted">Nothing yet.</p> : null}
        {b.messages.map((m) => (
          <details key={m.id} className="border-b border-rule py-3">
            <summary className="cursor-pointer flex flex-wrap justify-between gap-2 text-sm">
              <span><span className="font-medium">{m.direction === "in" ? "From" : "To"} {m.toName}</span> <span className="text-muted">· {m.subject}</span></span>
              <span className="text-muted">{when(m.createdAt)} · {m.status}</span>
            </summary>
            <pre className="mt-3 whitespace-pre-wrap font-[inherit] text-sm leading-relaxed text-ink-soft">{m.body}{m.link ? `\n\n${m.link}` : ""}</pre>
          </details>
        ))}
      </div>
    </div>
  );
}
