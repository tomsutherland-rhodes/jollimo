import type { Message, MessageKind } from "@/lib/types";
import { getStore, newId, now } from "@/lib/store";

// Every email out is a message on the event, whether or not it was actually sent.
// With RESEND_API_KEY set, it goes. Without it, it is logged and Joe copies the link himself.

// Where the app thinks it lives.
//
// Everything outbound is built from this: the link an organiser copies for their guests, the reply link
// a supplier gets, the address in every email, and the URLs Stripe sends people back to. When it is
// wrong the app hands somebody an address that does not load, and it is the one thing they cannot fix
// themselves — so the order is: what somebody configured, then the deployment's own hostname, then a
// laptop.
//
// VERCEL_URL matters because a preview deployment has a hostname of its own and no NEXT_PUBLIC_APP_URL;
// without it that build prints localhost:3000, which is the address nobody but the developer can open.
export function appUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (configured) return configured.replace(/\/$/, "");
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return `http://localhost:${process.env.PORT ?? "3000"}`;
}

export function mailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
}

export interface SendInput {
  eventId: string;
  kind: MessageKind;
  toName: string;
  toEmail: string;
  subject: string;
  body: string; // plain text, Jollimo's voice
  link?: string | null;
}

export async function sendMessage(input: SendInput): Promise<Message> {
  const store = await getStore();
  let status: Message["status"] = "logged";
  let providerId: string | null = null;
  if (mailConfigured() && input.toEmail) {
    try {
      const { Resend } = await import("resend");
      const resend = new Resend(process.env.RESEND_API_KEY);
      const text = input.link ? `${input.body}\n\n${input.link}\n` : input.body;
      const { data, error } = await resend.emails.send({
        from: process.env.MAIL_FROM as string,
        to: input.toEmail,
        subject: input.subject,
        text,
      });
      status = error ? "failed" : "sent";
      // Keep the id so a later bounce webhook can find this exact row.
      if (!error && data?.id) providerId = data.id;
    } catch {
      status = "failed";
    }
  }
  const msg: Message = {
    id: newId(),
    eventId: input.eventId,
    kind: input.kind,
    direction: "out",
    toName: input.toName,
    toEmail: input.toEmail,
    subject: input.subject,
    body: input.body,
    link: input.link ?? null,
    status,
    providerId,
    createdAt: now(),
  };
  return store.insert("messages", msg);
}

export async function logReply(eventId: string, fromName: string, fromEmail: string, subject: string, body: string): Promise<Message> {
  const store = await getStore();
  return store.insert("messages", {
    id: newId(),
    eventId,
    kind: "reply",
    direction: "in",
    toName: fromName,
    toEmail: fromEmail,
    subject,
    body,
    link: null,
    status: "logged",
    providerId: null,
    createdAt: now(),
  });
}
