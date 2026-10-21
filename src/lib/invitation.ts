import { appUrl } from "./url";

// What an invitation says.
//
// IT CARRIES NO CREDENTIAL, and that is the whole design. The link goes to the SIGN-IN page; the person
// signs in with the very address the invitation was sent to, and the membership row waiting for that
// address is claimed the moment a session is made (claimInvitations). So there is nothing in the letter
// to steal, nothing to forward to somebody else, and nothing that expires: the worst a leaked copy can
// do is tell whoever reads it the name of an event.
//
// That is also why the letter can be sent twice without harm, which matters because the first one
// landing in a spam folder is not a rare event.
export interface Invitation {
  to: string;
  subject: string;
  text: string;
}

/**
 * The letter that asks a GUEST to come, and gives them somewhere to answer.
 *
 * A guest has no account and should not need one — that is the whole of the guest problem. So this
 * letter carries the invitation's own facts (what, when, where, who it is from) and a link to a page
 * that asks one question and records the answer. The link is signed and names one guest; it is not an
 * account, and it cannot see the plan, the money or anybody else.
 *
 * `link` is handed in rather than built here, because building it is guestLink.ts's job and this file's
 * job is only the words.
 */
export function guestInvitationLetter(input: {
  to: string;
  guestName: string;
  eventName: string;
  hostName: string;
  when: string;
  where: string;
  link: string;
}): Invitation {
  const where = input.where.trim();

  return {
    to: input.to,
    subject: `${input.hostName} invited you to ${input.eventName}`,
    text: [
      `${input.hostName} invited you to ${input.eventName}, on Jollimo.`,
      ``,
      `When: ${input.when}`,
      ...(where ? [`Where: ${where}`] : []),
      ``,
      `Tell them whether you can come, and anything the kitchen should know:`,
      input.link,
      ``,
      `No account and no password — the link is yours, and it answers for you alone.`,
      ``,
      `If you were not expecting this, ignore it and nothing happens.`,
      ``,
      `— Jollimo`,
    ].join("\n"),
  };
}

/**
 * Where a planner joins: the sign-in page, and then the event.
 *
 * THE SAME ADDRESS FOR EVERYBODY, because nothing in it is a key: what lets a person in is signing in
 * with the address an organiser put on the event, and the membership row is matched on that. So this is
 * one link per event rather than a token per person — nothing to leak, nothing that expires, and nothing
 * to reissue when the first letter goes to a spam folder.
 *
 * ONE SOURCE, because it is printed in three places now: the invitation letter, the Share page and the
 * Planners card. A link that is copied by hand in two of them is a link that is wrong in the third.
 */
export function joinUrl(eventId: string, email?: string): string {
  const next = encodeURIComponent(`/e/${eventId}`);
  // THE ADDRESS, WHEN WE KNOW IT. A planner was added by address, and the address is the whole key: the
  // sign-in page can prefill it, say whose link this is, and tell somebody already signed in as a
  // different person to switch — instead of quietly bouncing them to their own empty list. It is not a
  // secret (it is the organiser's own record of who they invited) and it is not a credential: signing in
  // with it is still what proves it.
  return email
    ? `${appUrl()}/login?next=${next}&for=${encodeURIComponent(email)}`
    : `${appUrl()}/login?next=${next}`;
}

/**
 * The letter that asks somebody to come and work on an event.
 *
 * The one that needs no credential at all: its link is the ordinary sign-in page, and the membership row
 * waiting for that address is claimed when the person signs in with it. See the note at the top.
 */
export function invitationLetter(input: {
  eventId: string;
  eventName: string;
  organiser: string;
  to: string;
}): Invitation {
  // The letter names the address it was sent to, so the sign-in page it opens can prefill it and say
  // whose link this is. The letter is already addressed to that person; naming them in the link is the
  // same fact, put where it stops a mistyped address from quietly doing nothing.
  const link = joinUrl(input.eventId, input.to);
  const who = input.organiser.trim() || "Somebody";

  return {
    to: input.to,
    subject: `${who} put you on ${input.eventName}`,
    text: [
      `${who} put you on ${input.eventName}, on Jollimo.`,
      ``,
      `It is the plan rather than a document: the days and what is on them, who is coming, what each thing`,
      `costs, and what is still to decide. You can change it — everybody on an event can.`,
      ``,
      `Open it here, and sign in with this address:`,
      link,
      ``,
      `Nothing to install, and no password: Jollimo emails you a link when you sign in.`,
      ``,
      `If you were not expecting this, ignore it and nothing happens.`,
      ``,
      `— Jollimo`,
    ].join("\n"),
  };
}
