// READING HABITS OVER TIME — this week against last week, plus the last fourteen days.
//
// Time comes from reading rows (their last beat puts them in a week); rhythm comes from beat events. A reader with no
// prior activity is marked new, never shown a fake percentage.
import * as store from "./store.mjs";

const DAY = 24 * 60 * 60 * 1000;
const enc = encodeURIComponent;
const dayKey = (value) => new Date(value).toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" });

export async function habitTrend(sectionId) {
  const accounts = await store.accountsInSection(sectionId);
  const ids = accounts.map((account) => account.id);
  if (!ids.length) return { people: new Map(), group: null };
  const since = new Date(Date.now() - 14 * DAY).toISOString();
  const inIds = ids.join(",");
  const [reading, notes, events] = await Promise.all([
    store.restCall(`/reading?account_id=in.(${inIds})&select=account_id,seconds,last_beat&limit=5000`).catch(() => []),
    store.restCall(`/notes?account_id=in.(${inIds})&deleted_at=is.null&created_at=gte.${encodeURIComponent(since)}&select=account_id,created_at&limit=5000`).catch(() => []),
    store.restCall(`/events?account_id=in.(${inIds})&kind=eq.beat&at=gte.${encodeURIComponent(since)}&select=account_id,at&limit=10000`).catch(() => []),
  ]);

  const now = Date.now();
  const weekAgo = now - 7 * DAY;
  const twoWeeksAgo = now - 14 * DAY;
  const days = Array.from({ length: 14 }, (_, index) => dayKey(now - (13 - index) * DAY));

  const people = new Map();
  for (const account of accounts) {
    people.set(account.id, {
      days: days.map((day) => ({ day, beats: 0, notes: 0 })),
      secondsNow: 0, secondsPrev: 0,
      notesNow: 0, notesPrev: 0,
      activeNow: new Set(), activePrev: new Set(),
      beatsNow: 0, beatsPrev: 0,
    });
  }

  for (const row of reading) {
    const person = people.get(row.account_id);
    if (!person || !row.last_beat) continue;
    const at = new Date(row.last_beat).getTime();
    if (at >= weekAgo) person.secondsNow += Number(row.seconds || 0);
    else if (at >= twoWeeksAgo) person.secondsPrev += Number(row.seconds || 0);
  }
  for (const note of notes) {
    const person = people.get(note.account_id);
    if (!person) continue;
    const at = new Date(note.created_at).getTime();
    const day = days.indexOf(dayKey(note.created_at));
    if (day >= 0) person.days[day].notes += 1;
    if (at >= weekAgo) { person.notesNow += 1; person.activeNow.add(dayKey(note.created_at)); }
    else if (at >= twoWeeksAgo) { person.notesPrev += 1; person.activePrev.add(dayKey(note.created_at)); }
  }
  for (const event of events) {
    const person = people.get(event.account_id);
    if (!person) continue;
    const at = new Date(event.at).getTime();
    const day = days.indexOf(dayKey(event.at));
    if (day >= 0) person.days[day].beats += 1;
    if (at >= weekAgo) { person.beatsNow += 1; person.activeNow.add(dayKey(event.at)); }
    else if (at >= twoWeeksAgo) { person.beatsPrev += 1; person.activePrev.add(dayKey(event.at)); }
  }

  for (const person of people.values()) {
    const current = person.secondsNow + person.notesNow * 60 + person.beatsNow;
    const previous = person.secondsPrev + person.notesPrev * 60 + person.beatsPrev;
    person.minutesNow = Math.round(person.secondsNow / 60);
    person.minutesPrev = Math.round(person.secondsPrev / 60);
    person.minutesDelta = person.minutesNow - person.minutesPrev;
    person.notesDelta = person.notesNow - person.notesPrev;
    person.activeDaysNow = person.activeNow.size;
    person.activeDaysPrev = person.activePrev.size;
    person.baseline = previous > 0 ? "known" : current > 0 ? "new" : "none";
    person.spark = person.days.map((day) => day.beats + day.notes);
    delete person.activeNow;
    delete person.activePrev;
  }

  const groupDays = days.map((day) => ({ day, beats: 0, notes: 0 }));
  let secondsNow = 0, secondsPrev = 0, notesNow = 0, notesPrev = 0;
  for (const person of people.values()) {
    secondsNow += person.secondsNow;
    secondsPrev += person.secondsPrev;
    notesNow += person.notesNow;
    notesPrev += person.notesPrev;
    person.days.forEach((entry, index) => {
      groupDays[index].beats += entry.beats;
      groupDays[index].notes += entry.notes;
    });
  }
  return {
    people,
    group: {
      minutesNow: Math.round(secondsNow / 60),
      minutesPrev: Math.round(secondsPrev / 60),
      minutesDelta: Math.round(secondsNow / 60) - Math.round(secondsPrev / 60),
      notesNow, notesPrev, notesDelta: notesNow - notesPrev,
      baseline: secondsPrev + notesPrev > 0 ? "known" : secondsNow + notesNow > 0 ? "new" : "none",
      days: groupDays,
    },
  };
}
