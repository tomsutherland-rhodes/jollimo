// What Jollimo writes to a supplier or a sponsor when Joe has not written anything.

export function defaultBrief(eventName: string, date: string, place: string, headcount: number, forWhat: string): string {
  return `We are organising ${eventName} on ${date}${place ? ` at ${place}` : ""}, for about ${headcount} people.\n\nWe are looking for ${forWhat || "your help"}.\n\nCould you let us know what you can offer, what it would cost, and whether you are available on the date? A rough figure is fine for now. We will confirm numbers closer to the time.`;
}

export function sponsorBrief(eventName: string, date: string, place: string, headcount: number, purpose: string, forWhat: string): string {
  return `We are organising ${eventName} on ${date}${place ? ` at ${place}` : ""}, and we expect about ${headcount} people.\n\n${purpose ? `${purpose}\n\n` : ""}We are asking local businesses to help. ${forWhat ? `From you, we would love ${forWhat}.` : "A prize for the raffle, a voucher, something for the day, or a cash contribution would all help."}\n\nIn return your name goes on the poster and the event page, we thank you on the day in front of everyone, and we send you a note afterwards with what the money did.\n\nCould you let us know if you can help, and with what? A rough idea is fine. We will come and collect.`;
}
