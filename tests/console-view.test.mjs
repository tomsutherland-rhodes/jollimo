import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { consoleView } from "../lib/views.mjs";
import { CONSOLE_DESK_CSS } from "../lib/console-desk.mjs";

const catalogue = [
  { slug: "test-garden", title: "The Test Garden", author: "A. Poet", units: [{ index: 1, title: "The Test Garden", words: 120 }] },
  { slug: "test-bermudas", title: "Test Bermudas", author: "A. Poet", units: [{ index: 1, title: "Test Bermudas", words: 90 }] },
];
const sections = [
  { id: "sec-1", name: "Year 12 · Section A" },
  { id: "sec-2", name: "Year 10 · Wednesday" },
];
const rows = [
  { id: "r1", penName: "ambrose", code: "402 117", flag: "reading now", live: true, now: "The Test Garden", nowUnit: "test-garden::The Test Garden", minutesLabel: "18 min", notes: 3, books: 2, lastSeen: "now" },
  { id: "r2", penName: "juniper", code: "774 216", flag: "read, no note", minutesLabel: "31 min", notes: 0, books: 3, lastSeen: "today" },
  { id: "r3", penName: "hollis", code: "661 742", flag: "has read", minutesLabel: "9 min", notes: 2, books: 1, lastSeen: "yesterday", held: true },
  { id: "r4", penName: "clove", code: "203 558", flag: "not started", minutesLabel: "—", notes: 0, books: 0, lastSeen: "Mon" },
];
const assignments = [
  { id: "hw1", book: "test-garden", unit: "The Test Garden", due_on: "2027-01-08", started: 4, total: 6, noted: 3 },
  { id: "hw2", book: "test-bermudas", unit: "Test Bermudas", due_on: "2027-01-15", started: 2, total: 6, noted: 1 },
];
const days = Array.from({ length: 14 }, (_, i) => ({ beats: i + 1, notes: i % 4 }));
const base = {
  sections, chosen: sections[0], view: "today", show: "all",
  reviews: { checkpoints: 2, claims: 1, readNoNote: 1 },
  classCode: "B7K2Q9",
  assignments,
  pendingDeletions: [],
  habitGroup: { minutesNow: 86, notesNow: 12, days, group: {} },
  claimActivity: {
    claims: [{ tag: "like.claim:sec-1:metaphor", body: "the garden is a mind thinking itself", unit: "test-garden::The Test Garden" }],
    challenges: [{ tag: "like.challenge:sec-1:claim", body: "does retreat become refusal?", unit: "test-garden::The Test Garden" }],
  },
  catalogue,
  preset: "",
  passage: "",
  operator: true,
};

test("the first-Club console is a branded, illustrated welcome card with the create-Club form", () => {
  const html = consoleView([], 0, { ...base, sections: [], chosen: null, assignments: [], habitGroup: null, reviews: {}, claimActivity: { claims: [], challenges: [] }, classCode: "" });
  assert.match(html, /<div id="console-desk">/);
  assert.match(html, /class="console-masthead"/);
  assert.match(html, /class="console-masthead-side"><span class="console-masthead-tag">Club lead desk<\/span><div class="console-masthead-tools"><\/div><\/div>/);
  assert.match(html, /class="brand-bar" href="\/" aria-label="Jollimo home"/);
  assert.match(html, /class="console-empty console-welcome"/);
  assert.match(html, /class="console-welcome-art"/);
  assert.match(html, /<svg viewBox="0 0 360 300"/);
  assert.match(html, /<h1>Make the Club\.<\/h1>/);
  assert.match(html, /action="\/sections" class="console-first-form"/);
  assert.match(html, /name="name" placeholder="Year 12 · Section A" maxlength="60" required/);
  assert.match(html, /<button type="submit">Create Club<\/button>/);
});

test("the real notifications script mounts Alerts in the console masthead slot on every view", () => {
  const js = readFileSync(new URL("../notifications.js", import.meta.url), "utf8");
  const host = js.slice(js.indexOf("function host()"), js.indexOf("function style()"));
  assert.match(host, /\.console-masthead-tools/);
  assert.ok(host.indexOf(".console-masthead-tools") < host.indexOf(".console-hero-side"), "the masthead slot must win over the old hero-side fallback");
  assert.ok(host.indexOf(".console-masthead-tools") < host.indexOf('querySelector("header")'), "the dedicated slot must win over the first-header fallback");
  const welcome = consoleView([], 0, { ...base, sections: [], chosen: null, assignments: [], habitGroup: null, reviews: {}, claimActivity: { claims: [], challenges: [] }, classCode: "" });
  const today = consoleView(rows, 1, base);
  for (const html of [welcome, today]) assert.match(html, /<div class="console-masthead-tools"><\/div>/);
});

test("the review page gives Alerts its own top-right slot and the panel stays inside the viewport", () => {
  const js = readFileSync(new URL("../notifications.js", import.meta.url), "utf8");
  const host = js.slice(js.indexOf("function host()"), js.indexOf("function style()"));
  assert.match(host, /\.review-top-tools/);
  assert.ok(host.indexOf(".review-top-tools") < host.indexOf('querySelector("header")'), "the review slot must win over the first-header fallback");
  assert.match(js, /function placePanel\(\)/);
  assert.match(js, /wrapRect\.right - width < margin/);
  assert.match(js, /window\.addEventListener\("resize", placePanel\)/);
  const review = readFileSync(new URL("../lib/review-page.mjs", import.meta.url), "utf8");
  assert.match(review, /<header class="review-top">/);
  assert.match(review, /<div class="review-top-tools"><\/div>/);
  const css = readFileSync(new URL("../lib/door.css", import.meta.url), "utf8");
  assert.match(css, /\.review-top \{ display:grid; grid-template-columns:minmax\(0,1fr\) auto;/);
});

test("the today console keeps the club tabs, view links, code ticket, reading card and queues", () => {
  const html = consoleView(rows, 1, base);
  assert.match(html, /class="club-tab is-active" href="\/console\?section=sec-1" aria-current="page">Year 12 · Section A<\/a>/);
  assert.match(html, /class="club-tab " href="\/console\?section=sec-2" ?>Year 10 · Wednesday<\/a>/);
  for (const view of ["reading", "people"]) assert.match(html, new RegExp(`href="/console\\?section=sec-1&amp;view=${view}"|href="/console\\?section=sec-1&view=${view}"`));
  assert.match(html, /href="\/class-room\?section=sec-1"/);
  assert.match(html, /href="\/console\/reports\?section=sec-1"/);
  assert.match(html, /href="\/operator"/);
  assert.match(html, /class="console-tabs console-desk-nav"/);
  assert.match(html, /<details class="console-manage"><summary>Manage<\/summary><div class="console-manage-menu">/);
  assert.match(html, /action="\/sections" class="new-group-form"/);
  assert.match(html, /action="\/api\/sections-delete" class="new-group-form delete-group-form"/);
  assert.match(html, /Archive Club<\/button>/);
  assert.match(html, /class="console-code"><span>Club code<\/span><strong>B7K2Q9<\/strong>/);
  assert.match(html, /class="console-hero"/);
  assert.match(html, /<h1>One is reading now\.<\/h1>/);
  assert.match(html, /class="console-pulse"/);
  assert.match(html, /class="console-habit"/);
  assert.match(html, /class="console-current"/);
  assert.match(html, /<h2>The Test Garden<\/h2>/);
  assert.match(html, /href="\/book\/test-garden\/1\/" target="_blank" rel="noopener">Open the text ↗<\/a>/);
  assert.match(html, /class="console-review" id="review"/);
  assert.equal((html.match(/class="review-row"/g) || []).length, 3);
  assert.match(html, /href="\/console\/checkpoints\?section=sec-1"/);
  assert.match(html, /href="#claims"/);
  assert.match(html, /class="console-claims" id="claims"/);
  assert.match(html, /class="console-now" id="reading-now"/);
  assert.match(html, /class="live-dot" aria-hidden="true"><\/span><span class="now-name">ambrose<\/span>/);
});

test("the reading view keeps the searchable set-reading form while adding the plan and set-card structure", () => {
  const html = consoleView(rows, 1, { ...base, view: "reading" });
  assert.match(html, /class="console-view-head"/);
  assert.match(html, /<h1>The reading plan\.<\/h1>/);
  assert.match(html, /class="card console-set-card homework-set"|class="card homework-set console-set-card"/);
  assert.match(html, /class="console-panel-head"><div><p class="k">Next reading<\/p><h2>Set reading<\/h2><\/div><\/div>/);
  assert.match(html, /id="homework-search"/);
  assert.match(html, /id="homework-target"/);
  assert.match(html, /name="target" id="homework-target"/);
  assert.match(html, /name="section" value="sec-1"/);
  assert.match(html, /action="\/api\/assign" class="form homework-form"/);
  assert.match(html, /class="act door-submit" type="submit">Set it for this Club<\/button>/);
  assert.match(html, /class="card console-plan-card"/);
  assert.match(html, /<h2>What the Club is reading\.<\/h2>/);
  assert.match(html, /data-label="Due"/);
  assert.match(html, /data-label="Reading"/);
  assert.match(html, /data-label="Noted"/);
  assert.match(html, /<th><span class="sr-only">Actions<\/span><\/th>/);
  assert.match(html, /action="\/api\/assign-archive"/);
  assert.match(html, /fetch\("\/api\/catalogue-search\?q="/);
  const empty = consoleView(rows, 1, { ...base, view: "reading", assignments: [] });
  assert.match(empty, /class="card console-plan-card console-plan-empty"/);
  assert.match(empty, /<h2>No text is set yet\.<\/h2>/);
});

test("the people view marks readers with avatars, normalised status flags and mobile data labels", () => {
  const html = consoleView(rows, 1, { ...base, view: "people" });
  assert.match(html, /class="console-roster"/);
  assert.match(html, /<p class="k">the roster<\/p><h2>Readers<\/h2>/);
  assert.match(html, /class="reader-avatar" aria-hidden="true">4<\/span><span class="code">402 117<\/span><span class="name">ambrose<\/span>/);
  assert.match(html, /class="reader-avatar" aria-hidden="true">7<\/span><span class="code">774 216<\/span><span class="name">juniper<\/span>/);
  assert.match(html, /class="flag reading-now">reading now<\/span>/);
  assert.match(html, /class="flag read-no-note">read, no note<\/span>/);
  assert.match(html, /class="flag has-read">has read<\/span>/);
  assert.match(html, /class="flag not-started">not started<\/span>/);
  assert.match(html, /data-label="Reading now"/);
  assert.match(html, /data-label="This week"/);
  assert.match(html, /data-label="Last seen"/);
  assert.match(html, /data-label="State"/);
  assert.match(html, /class="msg-jump" href="\/messages\?reader=r1&amp;section=sec-1"|class="msg-jump" href="\/messages\?reader=r1&section=sec-1"/);
  assert.match(html, /class="ghost" type="submit">release device<\/button>/);
  assert.match(html, /class="console-filter" aria-label="Filter readers"/);
  for (const flag of ["all", "reading now", "read, no note", "not started"]) assert.match(html, new RegExp(`class="[^"]*" data-filter="${flag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`));
});

test("the console CSS carries the paper-warm system, responsive table cards and motion/focus safeguards", () => {
  assert.match(CONSOLE_DESK_CSS, /--brass: #855925;/);
  assert.match(CONSOLE_DESK_CSS, /--faint: #6f6658;/);
  assert.match(CONSOLE_DESK_CSS, /\.flag\.not-started \{ color: #6f6658 !important/);
  assert.match(CONSOLE_DESK_CSS, /--console-serif:/);
  assert.match(CONSOLE_DESK_CSS, /--console-shadow:/);
  assert.match(CONSOLE_DESK_CSS, /\.console-hero \{[\s\S]*border-radius: 30px/);
  assert.match(CONSOLE_DESK_CSS, /\.console-habit \{[\s\S]*linear-gradient\(145deg, #33203f/);
  assert.match(CONSOLE_DESK_CSS, /\.console-welcome \{[\s\S]*grid-template-columns: minmax\(0, 1\.08fr\) minmax\(260px, \.72fr\)/);
  assert.match(CONSOLE_DESK_CSS, /\.console-manage-menu \.new-group-form \{[\s\S]*position: static/);
  assert.match(CONSOLE_DESK_CSS, /\.console-tabs \{[^}]*overflow: visible !important/);
  assert.match(CONSOLE_DESK_CSS, /body:has\(#console-desk\) \.doorfoot \{[\s\S]*?padding: 0 32px 34px;/);
  assert.match(CONSOLE_DESK_CSS, /\.doorfoot-legal \{[^}]*color: var\(--muted\) !important/);
  assert.match(CONSOLE_DESK_CSS, /@media \(max-width: 900px\) \{[\s\S]*?body:has\(#console-desk\) \.doorfoot \{ padding: 0 20px 34px; \}/);
  assert.match(CONSOLE_DESK_CSS, /@media \(max-width: 480px\) \{[\s\S]*?body:has\(#console-desk\) \.doorfoot \{ padding: 0 14px 30px; \}/);
  assert.match(CONSOLE_DESK_CSS, /#console-desk \{[\s\S]*?overflow-wrap: anywhere;/);
  assert.match(CONSOLE_DESK_CSS, /\.console-masthead-tools \.notif-bell \{/);
  assert.match(CONSOLE_DESK_CSS, /#console-desk \.console-masthead-tools \.notif-bell \{ min-height: 44px; \}/);
  assert.match(CONSOLE_DESK_CSS, /@media \(max-width: 640px\) \{\s*#console-desk \.notif-panel \{ left: auto; right: 12px; \}/);
  assert.match(CONSOLE_DESK_CSS, /#console-desk input::placeholder \{ color: var\(--faint\); opacity: 1; \}/);
  assert.match(CONSOLE_DESK_CSS, /\.console-hero > \* \{[^}]*min-width: 0;/);
  assert.match(CONSOLE_DESK_CSS, /\.console-welcome > \*,\s*#console-desk \.console-ready > \* \{[^}]*min-width: 0;/);
  assert.match(CONSOLE_DESK_CSS, /\.reader-link \{[^}]*flex-wrap: wrap;[^}]*max-width: 100%/);
  assert.match(CONSOLE_DESK_CSS, /\.msg-jump \{[^}]*opacity: 1;/);
  assert.match(CONSOLE_DESK_CSS, /\.reader-avatar \{/);
  assert.match(CONSOLE_DESK_CSS, /table\.grid td::before \{ content: attr\(data-label\)/);
  assert.match(CONSOLE_DESK_CSS, /@media \(max-width: 760px\)/);
  assert.match(CONSOLE_DESK_CSS, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(CONSOLE_DESK_CSS, /#console-desk :focus-visible/);
  assert.ok(!/font-size:\s*(?:[0-9]|10)px/.test(CONSOLE_DESK_CSS), "console CSS must keep the 11px floor");
});
