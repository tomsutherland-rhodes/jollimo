import { revalidatePath } from "next/cache";
import { getStore } from "@/lib/store";
import { verifySvixSignature } from "@/lib/svix";

// Resend tells us a message was accepted. Whether it arrives is a separate, later
// answer, and "bounced" is the one that matters: it means the address is wrong and
// nothing was ever delivered. This flips those rows so the outbox stops claiming a
// message went out when it did not.
//
// Needs RESEND_WEBHOOK_SECRET in the environment, and the endpoint registered in
// Resend. Until both are there it returns 501 and changes nothing.

export async function POST(req: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return new Response("webhook not configured", { status: 501 });

  const raw = await req.text();
  if (!verifySvixSignature(raw, req.headers, secret)) {
    return new Response("bad signature", { status: 401 });
  }

  let type = "";
  let emailId = "";
  try {
    const payload = JSON.parse(raw) as { type?: string; data?: { email_id?: string } };
    type = payload.type ?? "";
    emailId = payload.data?.email_id ?? "";
  } catch {
    return new Response("bad payload", { status: 400 });
  }

  // Only a hard bounce changes what the page says. "delivered" is nice to know but it
  // proves nothing that "sent" has not already implied for as long as it is true.
  if (type !== "email.bounced" || !emailId) return new Response("ok", { status: 200 });

  const store = await getStore();
  const row = await store.findOne("messages", { providerId: emailId });
  if (!row) return new Response("ok", { status: 200 });

  await store.update("messages", row.id, { status: "bounced" });
  revalidatePath(`/e/${row.eventId}`, "layout");
  return new Response("ok", { status: 200 });
}