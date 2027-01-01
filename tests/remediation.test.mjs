import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const gateway = read("lib/gateway.mjs");
const store = read("lib/store.mjs");
const views = read("lib/views.mjs");

test("account erasure covers every table that survives a plain account delete", () => {
  const sql = read("scripts/migrations/2026-12-30-erase-account.sql");
  for (const table of ["events", "room_events", "notifications", "definitions", "enrolment_tokens", "notes", "reading", "messages", "room_messages", "votes", "sessions", "devices", "push_subscriptions", "data_requests", "accounts"]) {
    assert.ok(sql.includes(`door.${table}`), `erase function must touch ${table}`);
  }
  assert.match(sql, /revoke all on function door\.erase_account\(uuid\) from public/);
  assert.match(sql, /grant execute on function door\.erase_account\(uuid\) to service_role/);
  assert.match(store, /restCall\("\/rpc\/erase_account"/);
  assert.doesNotMatch(store, /deleteAllFor/);
});

test("both deletion flows call the transactional erasure and stop reporting a partial delete", () => {
  assert.match(gateway, /await store\.eraseAccount\(target\.id\)/);
  assert.match(gateway, /The deletion did not complete/);
  const operator = read("lib/operator.mjs");
  assert.match(operator, /store\.eraseAccount\(accountId\)/);
  assert.match(operator, /The account could not be erased/);
});

test("checkpoint draft events carry the pupil's account id so erasure can find them", () => {
  const checkpoints = read("lib/checkpoints.mjs");
  assert.match(checkpoints, /saveDraft\(checkpointId, draft, accountId = null\)/);
  assert.match(checkpoints, /account_id: accountId, meta: \{ checkpoint: checkpointId/);
  assert.match(gateway, /saveDraft\(checkpoint\.id, draft, checkpoint\.account_id\)/);
  const sql = read("scripts/migrations/2026-12-30-erase-account.sql");
  assert.match(sql, /update door\.events e[\s\S]*?e\.meta->>'checkpoint' = n\.id::text/);
});

test("privacy notice matches the implemented AI, visibility, retention and deletion behaviour", () => {
  const start = views.indexOf("export function privacyView()");
  const privacy = views.slice(start, views.indexOf("/** WHAT WAS DELETED", start));
  assert.match(privacy, /external AI safety provider/);
  assert.match(privacy, /only when the teacher clicks/);
  assert.match(privacy, /does not currently run an automatic one-school-year purge/);
  assert.match(privacy, /removes the account itself/);
  assert.match(privacy, /not hidden/);
  assert.doesNotMatch(privacy, /Annotations are shared with your Club by default/);
  assert.doesNotMatch(privacy, /keep your records for one school year/);
});

test("every class-visible free-text writer passes through the shared moderation door", () => {
  for (const file of ["lib/claims.mjs", "lib/gloss-debate.mjs", "lib/field-game.mjs", "lib/board.mjs"]) {
    assert.match(read(file), /screenVisibleText/, `${file} must screen visible text`);
  }
  for (const marker of ["/intertext-create", "/handout-note", "/definitions"]) {
    const start = gateway.indexOf(`if (url.pathname === "${marker}" && req.method === "POST")`);
    assert.ok(start > 0, `missing ${marker}`);
    const end = gateway.indexOf('if (url.pathname ===', start + 10);
    assert.match(gateway.slice(start, end), /screenVisibleText/, `${marker} must screen visible text`);
  }
  const review = read("lib/review.mjs");
  assert.match(review, /export async function screenVisibleText/);
  assert.match(review, /The one moderation door/);
});

test("enrolment tokens are filtered by expiry and spent conditionally", () => {
  assert.match(store, /findEnrolmentToken[\s\S]*?expires_at=gt\./);
  assert.match(store, /useEnrolmentToken[\s\S]*?used_at=is\.null[\s\S]*?return=representation/);
  assert.match(gateway, /token has expired/);
  assert.match(gateway, /if \(!\(await store\.useEnrolmentToken/);
});

test("returning-reader password checks are database-throttled and prefixed pen names cannot skip the rules", () => {
  assert.match(gateway, /join-returning:/);
  assert.match(gateway, /const validName = penName\.length >= 2/);
  assert.match(gateway, /reserved\.has\(penName\.toLowerCase\(\)\)/);
});

test("email links never trust an arbitrary Host header", () => {
  const start = gateway.indexOf("function baseUrlFor(req)");
  const fn = gateway.slice(start, start + 900);
  assert.match(fn, /jollimo\.com/);
  assert.match(fn, /www\.jollimo\.com/);
  assert.match(fn, /JOLLIMO_PUBLIC_URL/);
  assert.match(fn, /return "https:\/\/jollimo\.com"/);
});

test("operator sign-in is password-only: no TOTP requirement, route or enrollment page", () => {
  assert.doesNotMatch(gateway, /two-factor|operator-2fa|operatorTotp|consume_operator_totp|form\.totp/);
  assert.doesNotMatch(read("lib/views.mjs"), /operator2fa|Authenticator code/);
  assert.doesNotMatch(read("lib/auth-views.mjs"), /operatorTotpEnrollPage/);
  const rewrites = JSON.parse(read("vercel.json")).rewrites || [];
  assert.ok(!rewrites.some((row) => row.source === "/operator-2fa"));
});

test("deploy waits for production to report the audited commit", () => {
  const deploy = read("scripts/deploy.mjs");
  assert.match(deploy, /deployed SHA verified/);
  assert.match(deploy, /data\?\.sha/);
  assert.match(gateway, /VERCEL_GIT_COMMIT_SHA/);
  const health = read(".github/workflows/health.yml");
  assert.match(health, /audit:release/);
});

test("client access fixes are mirrored to the served copies", () => {
  const support = read("rebuild-src/public/reader-support.js");
  assert.match(support, /listenAbort\.abort\(\)/);
  assert.match(support, /if \(listen\.state !== "preparing" \|\| controller\.signal\.aborted\) return/);
  assert.equal(support, read("reader-support.js"));
  const outbox = read("rebuild-src/public/reader-outbox.js");
  assert.match(outbox, /item\.owner === owner/);
  assert.match(outbox, /if \(!owner\) return false/);
  assert.equal(outbox, read("reader-outbox.js"));
  assert.equal(read("rebuild-src/public/reader-app.js"), read("reader-app.js"));
});

test("quote search keeps stop-word gaps and has a literal fallback for all-stop-word phrases", () => {
  const search = read("lib/quote-search.mjs");
  assert.match(search, /gap === 1 \? " <-> " : ` <\$\{gap\}> `/);
  assert.match(search, /quote_corpus\?text=ilike/);
  const tests = read("tests/class-room.test.mjs");
  assert.match(tests, /storm:\* <2> grief:\*/);
});

test("held messages stay out of previews and unread counts; annotations fail closed without the model", () => {
  const messages = read("lib/messages.mjs");
  const lastStart = messages.indexOf("export async function lastMessages");
  const last = messages.slice(lastStart, messages.indexOf("export async function unreadCount", lastStart));
  assert.match(last, /held=eq\.false/);
  const unreadStart = messages.indexOf("export async function unreadCount");
  const unread = messages.slice(unreadStart, messages.indexOf("export async function sendMessage", unreadStart));
  assert.match(unread, /held=eq\.false/);
  assert.match(gateway, /isPupil && audit\.source !== "rules\+qwen"/);
});

test("safety anchors are unique valid notes and deletion cannot target a teacher", () => {
  const review = read("lib/review.mjs");
  assert.match(review, /tag: "moderation-anchor"/);
  assert.match(review, /::anchor::\$\{anchorId\}/);
  assert.match(read("lib/class-room.mjs"), /tag: "moderation-anchor"/);
  assert.match(read("lib/class-room.mjs"), /safety\/\$\{meta\.kind \|\| "message"\}::\$\{noteId\}/);
  assert.match(gateway, /Only a reader account can be erased/);
  const tagTest = read("tests/tag-allowlist.test.mjs");
  assert.match(tagTest, /readdirSync/);
});

test("class-room snapshot reads its cursor first, includes deep-link roots and throttles reads", () => {
  const room = read("lib/class-room.mjs");
  const load = room.slice(room.indexOf("export async function loadRoom"), room.indexOf("const present =", room.indexOf("export async function loadRoom")));
  assert.ok(load.indexOf("await latestRoomSeq") < load.indexOf("const baseRoots"), "seq must be read before the snapshot queries");
  assert.match(load, /threadId/);
  assert.match(load, /extraRoot/);
  assert.match(gateway, /authRateExceeded\(`room-data:/);
  assert.match(gateway, /authRateExceeded\(`room-events:/);
  assert.match(gateway, /thread: url\.searchParams\.get\("thread"\)/);
});

test("class-room client preserves composers during live updates, retries polls with one client id, and restores a failed section switch", () => {
  const client = read("rebuild-src/public/class-room-client.js");
  assert.equal(client, read("class-room-client.js"));
  assert.match(client, /pendingFeedRender/);
  assert.match(client, /compositionstart/);
  assert.match(client, /state\.lastPollAttempt/);
  assert.match(client, /const previousSection = state\.sectionId/);
  assert.match(client, /state\.sectionId = previousSection/);
});

test("reader word numbering keeps underscore-only tokens while displayed text strips them", () => {
  const reader = read("rebuild-src/public/reader-app.js");
  assert.equal(reader, read("reader-app.js"));
  assert.match(reader, /data-lazy-words\], \[data-word-mode="window"/);
  assert.match(reader, /tokenText: String\(element\.textContent\)/);
  assert.match(reader, /unit\.tokenText\.split/);
});

test("period minutes come from beat events rather than cumulative unit totals", () => {
  assert.match(gateway, /weekBeatEvents/);
  assert.match(gateway, /weekSecondsByAccount/);
  const habits = read("lib/habits.mjs");
  assert.match(habits, /person\.secondsNow \+= Number\(event\.seconds \|\| 0\)/);
  assert.doesNotMatch(habits, /reading\?account_id=in/);
});

test("reader-live fallback renders note text, and the legacy upload ignores local reports and env files", () => {
  const live = read("rebuild-src/public/reader-live.js");
  assert.equal(live, read("reader-live.js"));
  assert.match(live, /window\.__jollimoMentionHtml \|\| escapeHtml/);
  const ignore = read(".vercelignore");
  assert.match(ignore, /^reports\/$/m);
  assert.match(ignore, /^\.env$/m);
  assert.match(ignore, /^\.env\.\*$/m);
});

test("frontend accessibility and account-scoping fixes are shipped", () => {
  assert.match(read("rebuild-src/public/reader-app.js"), /event\.target === card/);
  assert.match(gateway, /id: who\.account\.id, role: who\.account\.role/);
  const support = read("rebuild-src/public/reader-support.js");
  assert.match(support, /jollimo\.checkpoint\.\$\{scope\}/);
  assert.match(support, /if \(!panel\.hidden\) panel\.querySelector\("\[data-setting\]"\)\?\.focus\(\)/);
  assert.equal(support, read("reader-support.js"));
  assert.equal(read("rebuild-src/public/reader-app.js"), read("reader-app.js"));
  const preflight = read("print-preflight.js");
  assert.match(preflight, /onPanelKey/);
  assert.match(preflight, /event\.key === "Escape"/);
});

test("work-read completion is evaluated before the reading upsert and inserts idempotently", () => {
  const beatStart = gateway.indexOf('if (url.pathname === "/beat" && req.method === "POST")');
  const beatEnd = gateway.indexOf('if (url.pathname === "/beat-offline"', beatStart);
  const beat = gateway.slice(beatStart, beatEnd);
  assert.ok(beat.indexOf("readBookFor(work, nextRows") < beat.indexOf("await store.upsertReading"), "completion must be computed before the upsert");
  assert.match(beat, /kind: "work-read"/);
  assert.match(beat, /store\.restCall\("\/events"/);
  assert.match(read("scripts/backfill-work-reads.mjs"), /on conflict do nothing/);
  const migration = read("scripts/migrations/2026-12-30-work-read-unique.sql");
  assert.match(migration, /events_one_work_read/);
});

test("assignment creation stores a stable unit key and link/legacy key resolution stays canonical", () => {
  assert.match(gateway, /const unitKey = `\$\{work\.slug\}::\$\{chosenOrdinal\}`/);
  assert.match(gateway, /unit_key: unitKey/);
  assert.match(gateway, /assignmentReaderHref\(book, unit, unitKey\)/);
  assert.match(gateway, /results\.push\(\{ value: `\$\{book\.slug\}::\$\{unit\.index \|\| unitIndex \+ 1\}::\$\{unit\.title\}`/);
  assert.match(gateway, /function unitLocation\(unitKey\)/);
  assert.match(gateway, /const \{ book, chapter, unitTitle \} = unitLocation\(note\.unit\)/);
  assert.match(read("scripts/migrations/2026-12-30-assignment-unit-key.sql"), /coalesce\(unit_key, unit\)/);
});

test("duplicate-title assignments stay distinct and legacy rows are only matched when unique", () => {
  assert.match(gateway, /\$\{row\.book\}\|\$\{row\.unit_key \|\| row\.unit\}/);
  assert.match(gateway, /\$\{item\.section\}\|\$\{item\.book\}\|\$\{item\.unit_key \|\| item\.unit\}/);
  assert.match(gateway, /const titleCount = work\.units\.filter/);
  assert.match(gateway, /titleCount === 1/);
  const views = read("lib/views.mjs");
  assert.match(views, /function catalogueReaderHref\(catalogue, book, unit, unitKey = ""\)/);
  assert.match(views, /catalogueReaderHref\(context\.catalogue \|\| \[\], row\.book, row\.unit, row\.unit_key\)/);
  assert.match(read("lib/store.mjs"), /invalidateSectionMembers\(sectionId\)/);
});

test("operator 2FA schema objects are removed and the baseline applies to a fresh schema", () => {
  const baseline = read("db/schema-baseline.sql");
  assert.doesNotMatch(baseline, /operator_totp_uses|consume_operator_totp/);
  assert.doesNotMatch(read("scripts/test-schema-baseline.mjs"), /consume_operator_totp/);
  assert.match(read("scripts/test-schema-baseline.mjs"), /rollback/);
});

test("club score snapshots fail closed and paginate every input read", () => {
  const scores = read("lib/club-scores.mjs");
  const start = scores.indexOf("export async function computeSnapshot");
  const snapshot = scores.slice(start, scores.indexOf("export async function latestBoard", start));
  assert.doesNotMatch(snapshot, /\.catch\(\(\) => \[\]\)/);
  assert.match(snapshot, /store\.restAll\(`\/notes\?/);
  assert.match(snapshot, /store\.restAll\(`\/lifts\?/);
});

test("reputation standing reads propagate errors instead of caching partial results", () => {
  const reputation = read("lib/reputation.mjs");
  assert.match(reputation, /const restAll = \(path\) => store\.restAll\(path\)/);
  assert.doesNotMatch(reputation.slice(0, reputation.indexOf("export function startOfWeek")), /restCall\([^)]*\)\.catch\(\(\) => \[\]\)/);
  assert.match(reputation, /order=created_at\.asc,id\.asc/);
});

test("dynamic HTML responses are private and never cached", () => {
  assert.match(gateway, /"Cache-Control": "private, no-store"/);
});

test("structure marks require a Club and only their author or an operator may delete them", () => {
  assert.match(gateway, /ownedSections\.length && !isOperator\(who\.account\)/);
  assert.match(gateway, /owned\[0\]\.account_id !== who\.account\.id && !isOperator\(who\.account\)/);
});

test("resolving a safeguarding flag dismisses its alert once no urgent flags remain for that pupil", () => {
  const review = read("lib/review.mjs");
  assert.match(review, /async function dismissResolvedSafeguardAlerts\(accountId\)/);
  assert.match(review, /kind=eq\.safeguard&actor_id=eq\.\$\{enc\(accountId\)\}&dismissed_at=is\.null/);
  assert.match(review, /dismissResolvedSafeguardAlerts\(notes\[0\]\.account_id\)/);
  const action = review.slice(review.indexOf("export async function flagAction"), review.indexOf("/** Raise a flag"));
  assert.ok(action.indexOf("dismissResolvedSafeguardAlerts") > action.indexOf("method: \"PATCH\""));
  const helper = review.slice(review.indexOf("async function dismissResolvedSafeguardAlerts"), review.indexOf("async function teacherMemberIds"));
  assert.match(helper, /body: \{ dismissed_at: new Date\(\)\.toISOString\(\) \}/);
  assert.match(helper, /flag\.urgent \|\| \(Array\.isArray\(flag\.categories\) && flag\.categories\.includes\("self_harm"\)\)/);
});

test("claim awards are reversed when status drops and can be re-earned in a later cycle", () => {
  const claims = read("lib/claims.mjs");
  assert.match(claims, /const revokeAward = async/);
  assert.match(claims, /reversal:\$\{role\}/);
  assert.match(claims, /allowed\.set\("claim"/);
  assert.match(claims, /meta->>claim=eq/);
  assert.match(claims, /roleNet\(rows, claimId, role\) > 0/);
  assert.match(claims, /order=at\.asc,id\.asc/);
  assert.doesNotMatch(claims, /awardRowsFor =[\s\S]{0,300}\.catch\(\(\) => \[\]\)/);
  const reputation = read("lib/reputation.mjs");
  assert.match(reputation, /netAwards/);
  assert.match(reputation, /entry\.points > 0/);
});

test("every account receives a pen name and admin identity is code-first", () => {
  assert.match(gateway, /penName: await generatePenName\(\)/);
  const script = read("scripts/issue-pen-names.mjs");
  assert.match(script, /missingPenNames/);
  assert.match(script, /update door\.accounts set pen_name/);
  assert.match(read("scripts/migrations/2026-12-30-pen-name-required.sql"), /accounts_pen_name_required/);
  const operator = read("lib/operator.mjs");
  assert.match(operator, /code: openCode\(account\.code_sealed\) \|\| ""/);
  assert.match(operator, /const expected = code \|\| name/);
  const view = read("lib/operator-view.mjs");
  assert.match(view, /codeOrName/);
  assert.match(view, /placeholder="type code"/);
  assert.match(gateway, /const expected = String\(openCode\(target\.code_sealed\) \|\| target\.pen_name/);
  assert.match(read("lib/reader-view.mjs"), /Type the reader's user code to confirm/);
  assert.match(read("lib/data-requests.mjs"), /code: codes\.get/);
});

test("failed class-room switches restore drafts, threads and URL with a stale-switch guard", () => {
  const client = read("class-room-client.js");
  assert.match(client, /previousDrafts/);
  assert.match(client, /state\.switchToken !== switchToken/);
  assert.match(client, /history\.replaceState\(\{\}, "", previousUrl\)/);
  const room = read("lib/class-room.mjs");
  assert.match(room, /root = ""/);
  assert.match(room, /UUID_RE\.test\(String\(root/);
  assert.match(class_room_notification_source(), /root=\$\{enc\(row\.id/);
});

function class_room_notification_source() {
  return read("lib/class-room.mjs");
}

test("reader word lookups use the raw token list, not stripped display text", () => {
  const reader = read("rebuild-src/public/reader-app.js");
  assert.match(reader, /const tokenList = \(unit\) => unit\.tokenText\.split/);
  assert.match(reader, /tokenText, tokenList, firstIndexWhere/);
  assert.match(reader, /WordRegistry\.tokenList\(unit\)/);
  assert.match(reader, /for \(const unit of lookup\) if \(!unit\.hydrated\) unit\.el\.textContent = unit\.text/);
});
