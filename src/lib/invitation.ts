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

export function invitationLetter(input: {
  eventId: string;
  eventName: string;
  organiser: string;
  to: string;
}): Invitation {
  const link = `${appUrl()}/login?next=${encodeURIComponent(`/e/${input.eventId}`)}`;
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
