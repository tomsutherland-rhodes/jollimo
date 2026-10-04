import type { Message, MessageKind } from "@/lib/types";
import { getStore, newId, now } from "@/lib/store";

// Every email out is a message on the event, whether or not it was actually sent.
// With RESEND_API_KEY set, it goes. Without it, it is logged and Joe copies the link himself.

export function appUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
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
