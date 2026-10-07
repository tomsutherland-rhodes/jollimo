import type { CoreSeatKey, SeatKey } from "@/lib/types";
import type { SeatDescription } from "./types";

export const SEATS: Record<CoreSeatKey, SeatDescription> = {
  chair: {
    key: "chair",
    name: "Chair",
    short: "Runs the whole thing",
    job: "The chair is the person the event belongs to. You decide what it is, when it is, and how much it costs. You fill the other seats and you make the calls nobody else wants to make. On the day you are the one people look for when they do not know what to do.",
    onTheDay: "Welcomes people, keeps to the running order, and is the person everyone looks for.",
  },
  secretary: {
    key: "secretary",
    name: "Secretary",
    short: "Writes it all down, stands in for the chair",
    job: "The secretary keeps the record. Before each meeting they send the agenda. After it they write the minutes and note who promised to do what. They stand in for the chair when the chair is not there. On the day they stand at the door with the list.",
    onTheDay: "Stands at the door with the {person} list and counts people in.",
  },
  treasurer: {
    key: "treasurer",
    name: "Treasurer",
    short: "Looks after the money",
    job: "The treasurer knows where every cent is. They keep the budget honest, record what is spent and what comes in, chase anyone who owes, and hand over a report at the end that adds up. On the day they hold the float and the cash tin.",
    onTheDay: "Holds the float, takes money at the door, and counts it at the end.",
  },
  safety: {
    key: "safety",
    name: "Safety",
    short: "Thinks about what could go wrong",
    job: "Safety asks the awkward questions. What if it rains. Where is the first aid kit. Who is sober enough to drive someone to hospital. Where do the children go if the pool is open. They keep the what-goes-wrong list and make sure every item on it has a spare and a person.",
    onTheDay: "Walks the site before people arrive and deals with anything that goes wrong.",
  },
  ops: {
    key: "ops",
    name: "Ops",
    short: "Sets it up and packs it down",
    job: "Ops turns a place into a venue. Tables, chairs, gazebos, power, lights, loos, signage, rubbish. They talk to the hire companies and the venue, they run the setup crew in the morning and the pack down crew at night, and they get the deposits back.",
    onTheDay: "Runs setup in the morning and pack down at the end.",
  },
  comms: {
    key: "comms",
    name: "Communications",
    short: "Talks to the {people}",
    job: "Communications owns everyone who is coming. The {person} list, the invitations, the replies, the reminders, the announcements on the day, and the thank-yous afterwards. On a bigger event they also do the poster and the social media.",
    onTheDay: "Makes the announcements and keeps {people} informed.",
  },
  catering: {
    key: "catering",
    name: "Catering",
    short: "Food and drink",
    job: "Catering feeds everyone. The menu, the quotes, the shopping list, the ice, the cooking timeline. They work out the quantities from the headcount and buy a bit more than that. They are the reason nobody goes home hungry or thirsty.",
    onTheDay: "Runs the kitchen or the fire and keeps the drinks cold.",
  },
  programme: {
    key: "programme",
    name: "Programme",
    short: "What happens when",
    job: "Programme owns the running order. When the speeches are, when the cake comes out, who is the MC, what music is playing, what the children are doing at four o'clock. They stand at the front on the day and keep it moving.",
    onTheDay: "Stands at the front and keeps the running order moving.",
  },
  sponsorship: {
    key: "sponsorship",
    name: "Sponsorship",
    short: "Asks for money and prizes",
    job: "Sponsorship asks local businesses for money, prizes and help in kind, keeps track of who promised what, makes sure sponsors are seen on the day, and thanks them properly afterwards so they say yes next year.",
    onTheDay: "Looks after the sponsors who turn up.",
  },
  volunteers: {
    key: "volunteers",
    name: "Volunteers",
    short: "Looks after the helpers",
    job: "Volunteers finds helpers, puts them on a roster, briefs them before the day, and tells them where to stand and when they can have a break. Happy helpers come back.",
    onTheDay: "Briefs the helpers and moves them where they are needed.",
  },
};

/** True for the ten Jollimo names itself, as opposed to one a committee made up. */
export function isCoreSeat(key: SeatKey): key is CoreSeatKey {
  return Object.prototype.hasOwnProperty.call(SEATS, key);
}

/**
 * Jollimo's own description of a role, whichever kind it is.
 *
 * A role the committee made up has no words of Jollimo's: everything it says lives on its own seat
 * row. Anything that needs a label, a line or a brief asks lib/seats.ts, which looks at the row
 * first and only lands here when there is nothing of the committee's either — so the empty
 * description below is for a custom seat with a name that was cleared, not for an ordinary one.
 */
export function seatDescription(key: SeatKey): SeatDescription {
  return isCoreSeat(key) ? SEATS[key] : { key, name: "", short: "", job: "", onTheDay: "" };
}

export function seatName(key: SeatKey): string {
  return seatDescription(key).name;
}
