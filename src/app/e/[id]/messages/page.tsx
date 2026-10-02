import { loadEvent } from "@/lib/events";
import { mailConfigured } from "@/lib/mail";
import { PageTitle, Note, Notice } from "@/components/ui";

export default async function Messages({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await loadEvent(id);
  const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="flex flex-col gap-10 max-w-3xl">
      <PageTitle eyebrow="One house" title="Messages" />
      <Note lead="Every email out and every reply in.">Nothing about this event lives only in an inbox. Suppliers, guests and seat holders all get their emails from here, and their replies land here.</Note>
      {!mailConfigured() ? <Notice>Email is not connected, so messages marked logged were written but not sent. Connect it in the settings file and they go out by themselves.</Notice> : null}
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
