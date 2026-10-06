import { loadEvent, chatAuthor } from "@/lib/events";
import { committeeName, committeeTitle } from "@/lib/committee";
import { PageTitle, Note } from "@/components/ui";
import { RoomWatcher } from "@/components/RoomWatcher";
import { sendChat, markChatRead } from "../actions";

// The committee chat. Whoever can open this event can talk in it: accessTo already decides that,
// so there is no second guest list to keep. Guests, suppliers and helpers cannot see the event at
// all, and so cannot see this.
export default async function Chat({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await loadEvent(id);
  const when = (iso: string) =>
    new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Singapore" });

  return (
    <div className="flex flex-col gap-8 max-w-2xl">
      <RoomWatcher markRead={markChatRead.bind(null, id)} />
      <PageTitle eyebrow={committeeTitle(b.event)} title="Chat" />
      <Note lead="Everyone with a role on this event sees this.">
        Guests, suppliers and helpers cannot, and they are never emailed about it.
      </Note>

      {b.chatUnread > 0 ? (
        <p className="text-sm font-medium text-accent">
          {b.chatUnread} new since you last looked.
        </p>
      ) : null}

      <div className="rule-top">
        {b.chat.length === 0 ? <p className="py-6 text-muted">Nothing said yet. Say the first thing.</p> : null}
        {b.chat.map((m) => (
          <div key={m.id} className="flex flex-col gap-1.5 py-4 border-b border-rule">
            <span className="text-sm">
              <span className="font-medium">{chatAuthor(b, m.authorUserId)}</span>
              <span className="text-muted"> · {when(m.createdAt)}</span>
            </span>
            <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>
          </div>
        ))}
      </div>

      {!b.readOnly ? (
        <form action={sendChat.bind(null, id)} className="card flex flex-col gap-3">
          <label className="label" htmlFor="body">Say something to {committeeName(b.event)}</label>
          <textarea id="body" name="body" className="field" rows={4} required placeholder="Short and plain is fine." />
          <label className="flex items-center gap-3 cursor-pointer text-sm">
            <input type="checkbox" name="email" className="w-5 h-5" defaultChecked />
            <span>Email the others when I send this</span>
          </label>
          <button className="btn btn-accent self-start" type="submit">Send</button>
        </form>
      ) : (
        <Note lead="Read only.">
          The event is closed, or the card on file needs fixing, so nothing can be added. It all stays here to read.
        </Note>
      )}
    </div>
  );
}
