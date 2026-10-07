import type { EventTypeKey } from "@/lib/types";

// The words that change with the gathering.
//
// Jollimo was built for a committee running an event, and it said so in every sentence: guests, the
// committee, the seats. That is right for a school fair and wrong for a holiday. A trip has travellers
// and no committee at all, a conference has delegates, a fun run has runners.
//
// The engine is the same for all of them - a date, a plan, money, people, the day - so the words are
// the only thing that has to change, and they change here rather than in forty pages. The knowledge
// stays specific: a trip's jobs are about transport and deposits and a braai's are about ice. Nothing
// in this file makes the advice generic. It only stops the app calling a holiday a party.

export interface GatheringWords {
  /** One of them. "Guest" rather than "guests", because the app writes "Guest list" and "Add a guest". */
  one: string;
  /** More than one, for counts and headings: "24 travellers". */
  many: string;
  /** What the people running it are called, until they name themselves in Change the basics. */
  group?: string;
}

const GATHERING_WORDS: Record<EventTypeKey, GatheringWords> = {
  birthday: { one: "guest", many: "guests", group: "your group" },
  braai: { one: "guest", many: "guests", group: "your group" },
  fundraiser: { one: "visitor", many: "visitors" },
  reunion: { one: "guest", many: "guests" },
  wedding: { one: "guest", many: "guests" },
  competition: { one: "competitor", many: "competitors" },
  trip: { one: "traveller", many: "travellers", group: "your group" },
  conference: { one: "delegate", many: "delegates" },
  show: { one: "attendee", many: "attendees" },
  corporate: { one: "guest", many: "guests", group: "the team" },
  festival: { one: "visitor", many: "visitors" },
  market: { one: "visitor", many: "visitors" },
  gala: { one: "guest", many: "guests" },
  funrun: { one: "runner", many: "runners" },
  retreat: { one: "attendee", many: "attendees", group: "your group" },
  openday: { one: "visitor", many: "visitors", group: "the team" },
  anniversary: { one: "guest", many: "guests", group: "your group" },
  babyshower: { one: "guest", many: "guests", group: "your group" },
};

/** What this kind of gathering calls the people who come, and the people running it. */
export function wordsFor(type: EventTypeKey): GatheringWords {
  return GATHERING_WORDS[type] ?? { one: "guest", many: "guests" };
}

/** What the people running it are called. Jollimo's own word unless the gathering says otherwise. */
export function groupFor(type: EventTypeKey): string {
  return wordsFor(type).group ?? "the committee";
}

/** For the start of a sentence, or the top of a page. */
export function cap(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * Fill {people} and {person} in a piece of Jollimo's own copy with this gathering's word.
 *
 * The knowledge is written once with the placeholder in it, so a wedding reads "Build the guest list"
 * and a trip reads "Build the travellers list" from the same line of template. That is the whole trick
 * behind keeping the advice specific while the words change: the steps stay about ice and deposits, and
 * only the noun moves.
 */
export function fillPeople(text: string, type: EventTypeKey): string {
  const w = wordsFor(type);
  return text.replaceAll("{people}", w.many).replaceAll("{person}", w.one);
}
