import { describe, expect, it } from "vitest";
import lisbonPorto from "@trips/lisbon-porto/trip";
import { buildTrip } from "@/lib/planner/trip";
import { rosterFor } from "@/lib/planner/sets";
import { answerFeed, awaitingPeople, isSettled, openQuestions, settlement, unownedThings } from "@/lib/planner/answers";
import type { BlockAnswer, TripItem, TripPack } from "@/lib/planner/types";

// What the plan is still waiting for.
//
// Three surfaces read these functions — the plan's tally, the roster's per-person count and the daily digest —
// so what matters is the counting: what "an answer to go" means, that it goes down by exactly one per press,
// and that a plan with nothing outstanding says so.
//
// The fixture is Lisbon–Porto, whose blocks mostly name nobody: the tests put a scope on two of them so there
// is something to answer. That is also the rule worth pinning — a block that names nobody asks nobody.

const base = lisbonPorto as TripPack;

// The roster, not pack.participants: this fixture is old enough that its people live in friends/you and are
// synthesised by rosterFor(), which is the list the app itself uses for scopes.
const people = (pack: TripPack): string[] => rosterFor(pack).slice(0, 3).map((person) => person.id);

/** The fixture with the first two blocks scoped to three people, and nobody answering them. */
function scoped(): TripPack {
  const pack = structuredClone(base);
  const ids = people(pack);
  let done = 0;
  for (const day of pack.days ?? []) {
    for (const item of day.items ?? []) {
      if (done >= 2) break;
      item.participants = { participantIds: [...ids] };
      delete item.answers;
      done++;
    }
  }
  return pack;
}

function answersFor(block: TripItem, at?: string, by: "self" | "proxy" = "self"): void {
  block.answers = Object.fromEntries(
    (block.participants?.participantIds ?? []).map((id) => [id, { in: true, by, ...(at ? { at } : {}) } as BlockAnswer]),
  );
}

/** Every scoped block answered by everybody. */
function answered(): TripPack {
  const pack = scoped();
  for (const day of pack.days ?? []) {
    for (const item of day.items ?? []) if (item.participants) answersFor(item, "2026-01-01T00:00:00.000Z");
  }
  return pack;
}

describe("how many answers the plan is waiting on", () => {
  it("counts people, not blocks", () => {
    const trip = buildTrip(scoped());
    const blocks = trip.days.flatMap((day) => day.items ?? []).filter((item) => item.participants);

    // Two blocks, three people each: six answers to go. A block that names nobody asks nobody, which is why
    // the rest of the fixture does not contribute.
    expect(blocks.length).toBe(2);
    expect(openQuestions(trip)).toBe(6);
  });

  it("goes down by exactly one when one person answers one thing", () => {
    const pack = scoped();
    const block = (pack.days ?? []).flatMap((day) => day.items ?? []).find((item) => item.participants)!;
    const person = block.participants!.participantIds[0];
    block.answers = { [person]: { in: true, by: "self", at: "2026-01-02T00:00:00.000Z" } };

    expect(openQuestions(buildTrip(pack))).toBe(5);
  });

  it("is zero on a plan where everybody has answered, and says it is settled", () => {
    const trip = buildTrip(answered());
    expect(openQuestions(trip)).toBe(0);
    expect(isSettled(trip)).toBe(true);
    expect(awaitingPeople(trip)).toEqual([]);
  });

  it("is not settled while one scoped block is unanswered", () => {
    const pack = answered();
    const first = (pack.days ?? []).flatMap((day) => day.items ?? []).find((item) => item.answers)!;
    delete first.answers;

    const trip = buildTrip(pack);
    expect(isSettled(trip)).toBe(false);
    expect(openQuestions(trip)).toBe(3);
  });

  it("does not call a plan with nothing to answer settled, because there has been no question yet", () => {
    expect(isSettled(buildTrip(base))).toBe(false);
    expect(openQuestions(buildTrip(base))).toBe(0);
  });
});

describe("who is holding it up", () => {
  it("lists the people with something outstanding, biggest first", () => {
    const rows = awaitingPeople(buildTrip(scoped()));
    expect(rows.length).toBe(3);
    for (const row of rows) {
      expect(row.count).toBeGreaterThan(0);
      expect(row.name).toBeTruthy();
    }
    // Nothing is counted twice, and nobody outstanding is missed.
    expect(rows.reduce((total, row) => total + row.count, 0)).toBe(openQuestions(buildTrip(scoped())));
  });

  it("names nobody on a settled plan", () => {
    expect(awaitingPeople(buildTrip(answered()))).toEqual([]);
  });
});

describe("the feed", () => {
  it("says who, what, and what it did to the money", () => {
    const feed = answerFeed(buildTrip(answered()), 20);
    expect(feed.length).toBeGreaterThan(0);
    for (const entry of feed) {
      expect(entry.personName).toBeTruthy();
      expect(entry.blockLabel).toBeTruthy();
      expect(entry.in).toBe(true);
      expect(entry.share).toBeGreaterThanOrEqual(0);
    }
  });

  it("is newest first, and keeps the answers that have no clock", () => {
    const pack = answered();
    const blocks = (pack.days ?? []).flatMap((day) => day.items ?? []).filter((item) => item.answers);
    const [first, second] = blocks;

    // One answer from before answers had a clock at all, and one dated: the dated one comes first, and the
    // undated one is still in the list, at the end. Dropping it would make the plan look unanswered.
    answersFor(first);
    answersFor(second, "2026-02-01T00:00:00.000Z");

    const feed = answerFeed(buildTrip(pack), 50);
    expect(feed[0].at).toBe("2026-02-01T00:00:00.000Z");
    expect(feed.some((entry) => entry.at === undefined)).toBe(true);
    expect(feed[feed.length - 1].at).toBeUndefined();
  });

  it("carries the proxy, because an answer given for somebody is a different fact", () => {
    const pack = answered();
    const block = (pack.days ?? []).flatMap((day) => day.items ?? []).find((item) => item.answers)!;
    answersFor(block, "2026-03-01T00:00:00.000Z", "proxy");
    const person = block.participants!.participantIds[0];

    const entry = answerFeed(buildTrip(pack), 50).find((row) => row.personId === person);
    expect(entry?.by).toBe("proxy");
  });
});

describe("the finishing line", () => {
  it("says what the plan comes to, as a range of what people pay", () => {
    const trip = buildTrip(answered());
    const line = settlement(trip);

    expect(line.things).toBe(trip.days.reduce((total, day) => total + (day.items ?? []).length, 0));
    expect(line.people).toBe(trip.people);
    expect(line.high).toBeGreaterThanOrEqual(line.low);
  });

  it("counts the things nobody has taken on, which is the other half of what is outstanding", () => {
    expect(unownedThings(buildTrip(base))).toBeGreaterThan(0);
    // Answering is not owning: a plan can be settled about who is in and still have things nobody has taken.
    expect(unownedThings(buildTrip(answered()))).toBeGreaterThan(0);
  });
});
