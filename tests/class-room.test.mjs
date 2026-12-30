import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  quoteTsQuery,
  quotePhraseTsQuery,
  queryUsable,
  passageFromHeadline,
  passageByTerms,
  shapeSearchRows,
} from "../lib/quote-search.mjs";
import {
  cleanText,
  mergeRoomSections,
  normalizeSegments,
  parseColleagueTeacherIds,
  segmentsToPlain,
  trimSegments,
  validatePollInput,
  accountName,
} from "../lib/class-room.mjs";
import { classRoomPage, classRoomUnavailable } from "../lib/class-room-view.mjs";
import { homeView } from "../lib/home-view.mjs";

test("a reader without a pen name is never displayed by their sign-in code", () => {
  assert.equal(accountName({ id: "p1", pen_name: "", code_sealed: "sealed-six-digits" }), "A reader");
  assert.equal(accountName({ id: "p2", pen_name: "Quiet Heron" }), "Quiet Heron");
  const source = ["../lib/clubs.mjs", "../lib/field-game.mjs"].map((path) => readFileSync(new URL(path, import.meta.url), "utf8"));
  for (const file of source) assert.doesNotMatch(file, /pen_name \|\| openCode|openCode\([^)]*code_sealed[^)]*\) \|\| "a reader"/);
});

const root = join(import.meta.dirname, "..");
const read = (path) => readFileSync(join(root, path), "utf8");

test("quote queries strip stop words for AND search but keep their distance in phrases", () => {
  assert.equal(quoteTsQuery("The storm of grief had spent itself"), "storm:* & grief:* & spent:* & itself:*");
  assert.equal(quoteTsQuery("the of and"), "");
  assert.equal(queryUsable("the"), true);
  assert.equal(quotePhraseTsQuery("storm of grief"), "storm:* <2> grief:*");
  assert.equal(quotePhraseTsQuery("grief"), "");
  assert.equal(quotePhraseTsQuery("to be or not to be"), "");
  assert.equal(quoteTsQuery("to be or not to be"), "");
  assert.equal(queryUsable("to be or not to be"), true);
});

test("quote search keeps the server's canonical passage and global word range", () => {
  const text = "She wept with the storm of grief had spent itself and then sat still in the room. Later she opened the window.";
  const local = passageFromHeadline(text, "⟦storm⟧ of ⟦grief⟧ had spent itself", "storm of grief");
  assert.deepEqual(local, { startWord: 4, endWord: 9, text: "storm of grief had spent itself", source: "headline" });
  const rows = shapeSearchRows([{
    chunk_key: "unit::1", unit_key: "unit::1", word_start: 7000,
    book_slug: "unit", chapter: "1", unit_title: "A unit", book_title: "A Book", author: "An Author",
    genre: "prose", text, headline: "⟦storm⟧ of ⟦grief⟧ had spent itself",
  }], "storm of grief");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].startWord, 7004);
  assert.equal(rows[0].endWord, 7009);
  assert.equal(rows[0].href, "/book/unit/1/?quote=7004-7009");
  assert.equal(rows[0].text, "storm of grief had spent itself");
});

test("quote fallback window still returns words from the corpus", () => {
  const tokens = "one two three storm four grief five".split(" ");
  const passage = passageByTerms(tokens, "storm grief", 5);
  assert.match(passage.text, /storm four grief/);
  assert.equal(passage.source, "terms");
});

test("poll input enforces 2–6 unique options and bounded text", () => {
  assert.equal(validatePollInput({ question: "", options: ["A", "B"] }).ok, false);
  assert.equal(validatePollInput({ question: "Which?", options: ["A"] }).ok, false);
  assert.equal(validatePollInput({ question: "Which?", options: ["A", "a"] }).ok, false);
  assert.equal(validatePollInput({ question: "Which?", options: ["A", "B", "C", "D", "E", "F", "G"] }).ok, false);
  const good = validatePollInput({ question: "  Which passage?  ", options: [" One ", "Two", "one", ""] });
  assert.deepEqual(good, { ok: true, question: "Which passage?", options: ["One", "Two"] });
  assert.equal(validatePollInput({ question: "x".repeat(301), options: ["A", "B"] }).ok, false);
});

test("segments resolve mentions and quotes on the server and ignore browser text", async () => {
  const members = new Map([["m1", { id: "m1", name: "Maya", role: "pupil" }]]);
  const resolved = [];
  const result = await normalizeSegments([
    { type: "text", text: "  Look at " },
    { type: "quote", unitKey: "story::1", startWord: 4, endWord: 9, text: "FORGED BY BROWSER" },
    { type: "text", text: " and ask " },
    { type: "mention", accountId: "m1", label: "Fake Name" },
    { type: "text", text: " about it.  " },
  ], {
    memberById: members,
    resolveQuote: async (input) => {
      resolved.push(input);
      return { type: "quote", unitKey: input.unitKey, start: 4, end: 9, text: "storm of grief", book: "story", chapter: "1", bookTitle: "Story", unitTitle: "Story", author: "A", href: "/book/story/1/?quote=4-9" };
    },
  });
  assert.equal(result.ok, true);
  assert.deepEqual(resolved, [{ unitKey: "story::1", startWord: 4, endWord: 9 }]);
  assert.equal(result.segments[1].text, "storm of grief");
  assert.equal(result.segments[3].label, "Maya");
  assert.equal(result.body, "Look at “storm of grief” and ask @Maya about it.");
  assert.equal(result.segments[0].text, "Look at ");
  assert.equal(result.segments.at(-1).text, " about it.");
});

test("segments reject forged mentions and empty messages", async () => {
  const members = new Map([["m1", { id: "m1", name: "Maya" }]]);
  const bad = await normalizeSegments([{ type: "mention", accountId: "outsider" }], { memberById: members });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /not in this class/);
  const missingQuote = await normalizeSegments([{ type: "quote", unitKey: "missing" }], { memberById: members, resolveQuote: async () => null });
  assert.equal(missingQuote.ok, false);
  assert.match(missingQuote.error, /quotation is no longer available/);
  assert.equal((await normalizeSegments([{ type: "text", text: "   " }], { memberById: members })).ok, false);
  assert.equal(segmentsToPlain(trimSegments([{ type: "text", text: " hi " }, { type: "quote", text: "q" }])), "hi “q”");
  assert.equal(cleanText("a\r\nb\u0000c\u00a0d"), "a\nbc d");
});

test("the room shell embeds safe boot data and points at the staged client", () => {
  const injected = "</script><script>alert(1)</script>";
  const initial = {
    room: { section: { id: "s1", name: injected }, sections: [{ id: "s1", name: injected }], me: { id: "t1" } },
    members: [{ id: "t1", name: injected }], messages: [], seq: 0,
  };
  const html = classRoomPage({ initial, account: { role: "teacher" } });
  assert.match(html, /class-room-client\.js/);
  assert.match(html, /class="room-page"/);
  assert.match(html, /<dialog class="room-dialog"/);
  assert.ok(html.includes("\\u003c/script>"), "boot JSON must escape a closing script tag");
  assert.equal(html.split("</script><script>alert(1)</script>").length, 1);
  assert.ok(html.includes("&lt;/script&gt;"), "the visible room title is escaped");
  assert.match(classRoomUnavailable({ account: { role: "pupil" } }), /No class room yet/);
});

test("room client and reader deep-link code parse", () => {
  for (const file of [
    "rebuild-src/public/class-room-client.js",
    "rebuild-src/public/reader-app.js",
    "rebuild-src/public/paste-origin.js",
    "scripts/migrate-legacy-board-to-room.mjs",
    "scripts/import-quote-corpus.mjs",
  ]) {
    assert.doesNotThrow(() => execFileSync(process.execPath, ["--check", join(root, file)], { stdio: "pipe" }));
  }
});

test("room migration, reader target, and navigation are wired", () => {
  const gateway = read("lib/gateway.mjs");
  assert.match(gateway, /url\.pathname === "\/room-message"/);
  assert.match(gateway, /retiredBoardPaths/);
  assert.match(gateway, /Location: "\/class-room"/);
  assert.match(read("lib/views.mjs"), /href="\/class-room\$\{sectionQuery\}"/);
  assert.match(read("rebuild-src/src/pages/book/[slug]/[chapter].astro"), /class="reader-claim-link reader-room-link" href="\/class-room"/);
  assert.match(read("rebuild-src/public/reader-app.js"), /quote-target/);
  assert.match(read("rebuild-src/src/styles/global.css"), /\.word\.quote-target/);
  assert.match(read("vercel.json"), /"source": "\/class-room"/);
  assert.match(read("lib/notifications.mjs"), /room-endorse/);
  const navSource = read("rebuild-src/public/site-global-nav.js");
  assert.equal(read("site-global-nav.js"), navSource, "the served shared nav must match its rebuild source");
  assert.match(read("site-global-nav.js"), /\["Class room", "\/class-room", "room"\]/);
  assert.match(read("scripts/reader-client-assets.mjs"), /"site-global-nav\.js"/);
  assert.match(read("lib/home-view.mjs"), /href="\/class-room">Class room<\/a>/, "the reader home navigation must link to the class room");
  assert.match(homeView({}), /href="\/class-room">Class room<\/a>/);
});

test("operator room visibility is own classes plus configured colleague teachers, never every Club", () => {
  const tom = { id: "tom", name: "AP Lit and Comp" };
  const hs = { id: "hs", name: "HS English" };
  const grade9 = { id: "g9", name: "Grade 9 Literature" };
  const grade10 = { id: "g10", name: "Grade 10 Literature" };
  const testClub = { id: "probe", name: "Board Probe Class" };
  const merged = mergeRoomSections([tom, hs], [grade9, grade10, tom]);
  assert.deepEqual(merged.map((section) => section.name), ["AP Lit and Comp", "HS English", "Grade 9 Literature", "Grade 10 Literature"]);
  assert.ok(!merged.includes(testClub));
  const ids = parseColleagueTeacherIds(" 60573bcc-895c-4e1b-ab10-9590fc8a33db, 60573BCC-895C-4E1B-AB10-9590FC8A33DB; not-an-id ");
  assert.deepEqual(ids, ["60573bcc-895c-4e1b-ab10-9590fc8a33db"]);
  const source = readFileSync(new URL("../lib/class-room.mjs", import.meta.url), "utf8");
  assert.match(source, /ROOM_COLLEAGUE_SETTING = "room_colleague_teacher_ids"/);
  assert.doesNotMatch(source, /allActiveSections/, "operators must not list every Club in the class room");
  assert.match(source, /return mergeRoomSections\(own, shared\)/);
});
