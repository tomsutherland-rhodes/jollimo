// Live DB verification of the f8e4404bf5 claim fixes.
// Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment, plus explicit approval for disposable writes.
// Every row is created with a unique prefix and hard-deleted in finally.
import { randomUUID } from "node:crypto";
import * as store from "../lib/store.mjs";
import * as claims from "../lib/claims.mjs";

const { restCall } = store;
const prefix = `zzrev_${Date.now().toString(36)}_${randomUUID().slice(0, 6)}`;
const U = "araby::1::Araby";
const bodyText = "This is a deliberately long test reason for a disposable claim anchor.";
const results = [];
const record = (name, pass, detail) => {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"} | ${name} | ${detail}`);
};

const accounts = [];
const sections = [];
const noteIds = [];

const mkAccount = async (role, label) => {
  const a = await store.createAccount({
    identifier: `${prefix}-${label}@example.invalid`,
    codeSealed: `${prefix}-${label}-code`,
    passwordHash: `${prefix}-${label}-hash`,
    role,
    penName: `${prefix}-${label}`,
  });
  accounts.push(a.id);
  return a;
};

const mkSection = async (teacherId, label) => {
  const s = await store.createSection({ teacherId, name: `${prefix}-${label}` });
  sections.push(s.id);
  return s;
};

const mkNote = async (note) => {
  const id = randomUUID();
  noteIds.push(id);
  await restCall("/notes", { method: "POST", body: { id, ...note }, prefer: "return=minimal" });
  return id;
};

const inList = (ids) => encodeURIComponent(ids.join(","));
const view = async (account, sectionId) =>
  (await claims.claimsFor({ viewer: account, sectionId, book: "araby", chapter: "1", unit: U })).find((c) => c.id === claimA?.id || c.id === claimB?.id) || null;

let claimA = null;
let claimB = null;

try {
  // Sanity: the service role and schema are reachable.
  const probe = await restCall("/sections?select=id&limit=1");
  record("service role reachable", Array.isArray(probe), `sections probe returned ${Array.isArray(probe) ? probe.length : "non-array"}`);

  const teacher = await mkAccount("teacher", "teacher");
  const pA = await mkAccount("pupil", "pupila");
  const pD = await mkAccount("pupil", "pupild");
  const pE = await mkAccount("pupil", "pupile");
  const pF = await mkAccount("pupil", "pupilf");
  const pB = await mkAccount("pupil", "pupilb");
  const pC = await mkAccount("pupil", "pupilc");

  const secA = await mkSection(teacher.id, "section-a");
  const secB = await mkSection(teacher.id, "section-b");
  for (const account of [pA, pD, pE, pF]) await store.addMembership({ sectionId: secA.id, accountId: account.id });
  for (const account of [pB, pC]) await store.addMembership({ sectionId: secB.id, accountId: account.id });

  const madeB = await claims.createClaim(pB, {
    sectionId: secB.id, book: "araby", chapter: "1", unit: U,
    element: "climax", from: 10, to: 12, quote: `${prefix} anchor b`, body: bodyText,
  });
  claimB = madeB.ok ? (await claims.claimsFor({ viewer: pB, sectionId: secB.id, book: "araby", chapter: "1", unit: U })).find((c) => c.id === madeB.id) : null;
  record("claim created in section B", Boolean(claimB), madeB.ok ? `id ${madeB.id}` : JSON.stringify(madeB));

  // B2 — cross-section vote and challenge must be refused.
  const xVote = await claims.voteOnClaim(pA, { claimId: claimB.id, sectionId: secA.id, unit: U, value: 1 });
  record("cross-section vote refused", xVote.ok === false, JSON.stringify(xVote));

  const xChallenge = await claims.createChallenge(pA, {
    claimId: claimB.id, sectionId: secA.id, unit: U,
    from: 30, to: 32, quote: `${prefix} foreign passage`, body: bodyText,
  });
  record("cross-section challenge refused", xChallenge.ok === false, JSON.stringify(xChallenge));

  // B1 read-side — forged verdict notes must not be honoured.
  const forgedId = await mkNote({
    account_id: pA.id, unit: U, from_word: 99, to_word: 99, quote: "",
    body: "confirmed", tag: `claim-verdict:${secB.id}:${claimB.id}`,
    shared: false, parent_id: null, thread_id: claimB.id,
  });
  const forgedView = await claims.claimsFor({ viewer: pC, sectionId: secB.id, book: "araby", chapter: "1", unit: U });
  const forgedClaim = forgedView.find((c) => c.id === claimB.id);
  record("pupil-authored verdict ignored", forgedClaim?.verdict == null && forgedClaim?.status !== "super",
    `verdict=${forgedClaim?.verdict} status=${forgedClaim?.status}`);

  // settleClaim must produce a teacher-authored verdict even when a forged row exists.
  const settled = await claims.settleClaim(teacher, { claimId: claimB.id, sectionId: secB.id, unit: U, outcome: "confirmed" });
  const afterSettle = (await claims.claimsFor({ viewer: pC, sectionId: secB.id, book: "araby", chapter: "1", unit: U })).find((c) => c.id === claimB.id);
  record("genuine verdict effective with forged row present", settled.ok && afterSettle?.verdict === "confirmed",
    `settled=${JSON.stringify(settled)} verdict=${afterSettle?.verdict} forgedRow=${forgedId.slice(0, 8)}`);

  const forgedAfter = await restCall(`/notes?id=eq.${encodeURIComponent(forgedId)}&select=account_id,body,shared,tag&limit=1`);
  record("settleClaim did not repair forged verdict row", forgedAfter[0]?.account_id === pA.id,
    `account_id=${forgedAfter[0]?.account_id === pA.id ? "pupil" : "teacher"} body=${forgedAfter[0]?.body}`);

  // Closed-claim guard on a claim with no forged row: control case.
  const madeC = await claims.createClaim(pC, {
    sectionId: secB.id, book: "araby", chapter: "1", unit: U,
    element: "theme", from: 60, to: 62, quote: `${prefix} anchor c`, body: bodyText,
  });
  const claimC = madeC.ok ? (await claims.claimsFor({ viewer: pC, sectionId: secB.id, book: "araby", chapter: "1", unit: U })).find((c) => c.id === madeC.id) : null;
  const settledC = await claims.settleClaim(teacher, { claimId: madeC.id, sectionId: secB.id, unit: U, outcome: "confirmed" });
  const afterC = (await claims.claimsFor({ viewer: pC, sectionId: secB.id, book: "araby", chapter: "1", unit: U })).find((c) => c.id === madeC.id);
  record("control verdict effective without forged row", settledC.ok && afterC?.verdict === "confirmed", `verdict=${afterC?.verdict}`);

  const closedChallengeControl = await claims.createChallenge(pB, {
    claimId: madeC.id, sectionId: secB.id, unit: U,
    from: 70, to: 72, quote: `${prefix} late passage control`, body: bodyText,
  });
  record("closed claim challenge refused (control)", closedChallengeControl.ok === false, JSON.stringify(closedChallengeControl));

  // Same guard on a claim whose verdict was swallowed by a forged row.
  const closedChallenge = await claims.createChallenge(pC, {
    claimId: claimB.id, sectionId: secB.id, unit: U,
    from: 40, to: 42, quote: `${prefix} late passage forged`, body: bodyText,
  });
  record("closed claim challenge refused (forged row present)", closedChallenge.ok === false, JSON.stringify(closedChallenge));

  // Direct database idempotency: same deterministic id inserted twice must leave one row.
  try {
    const directId = claims.awardIdFor({ accountId: pB.id, unit: U, claimId: madeC.id, role: "verifier-direct" });
    const directBody = {
      id: directId,
      kind: "claim-award",
      account_id: pB.id,
      unit: U,
      meta: { claim: madeC.id, role: "verifier-direct", points: 1, boost: false },
    };
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await restCall("/events", {
        method: "POST",
        body: directBody,
        prefer: "resolution=ignore-duplicates,return=minimal",
      });
    }
    const directRows = await restCall(`/events?id=eq.${directId}&select=id,meta`);
    record("deterministic id accepted and duplicate insert ignored", directRows.length === 1 && String(directRows[0].id) === String(directId),
      `rows=${directRows.length} storedId=${directRows[0]?.id} expectedId=${directId}`);
  } catch (error) {
    record("deterministic id accepted and duplicate insert ignored", false, String(error?.stack || error));
  }

  // Open claim in section A for anchor and award tests.
  const madeA = await claims.createClaim(pA, {
    sectionId: secA.id, book: "araby", chapter: "1", unit: U,
    element: "setting", from: 12, to: 14, quote: `${prefix} anchor a`, body: bodyText,
  });
  claimA = madeA.ok ? (await claims.claimsFor({ viewer: pA, sectionId: secA.id, book: "araby", chapter: "1", unit: U })).find((c) => c.id === madeA.id) : null;
  record("claim created in section A", Boolean(claimA), madeA.ok ? `id ${madeA.id}` : JSON.stringify(madeA));

  const sameAnchor = await claims.createChallenge(pD, {
    claimId: claimA.id, sectionId: secA.id, unit: U,
    from: 12, to: 14, quote: `${prefix} identical anchor`, body: bodyText,
  });
  record("identical-anchor challenge refused", sameAnchor.ok === false, JSON.stringify(sameAnchor));

  const goodChallenge = await claims.createChallenge(pD, {
    claimId: claimA.id, sectionId: secA.id, unit: U,
    from: 20, to: 22, quote: `${prefix} real alternative`, body: bodyText,
  });
  record("valid different-anchor challenge accepted", goodChallenge.ok === true, JSON.stringify(goodChallenge));

  const filingAwards = await restCall(
    `/events?kind=eq.claim-award&account_id=eq.${encodeURIComponent(pD.id)}&select=meta&limit=50`,
  ).catch(() => []);
  const challengeFilingAwards = filingAwards.filter((e) => e.meta?.claim === claimA.id && e.meta?.role === "challenge");
  record("no award paid at challenge filing", challengeFilingAwards.length === 0, `challenge-role awards=${challengeFilingAwards.length}`);

  // Award idempotency under concurrent claims-page settlement, on an unchallenged claim.
  const madeD = await claims.createClaim(pE, {
    sectionId: secA.id, book: "araby", chapter: "1", unit: U,
    element: "pacing", from: 80, to: 82, quote: `${prefix} anchor d`, body: bodyText,
  });
  for (const voter of [pA, pD, pF]) {
    const v = await claims.voteOnClaim(voter, { claimId: madeD.id, sectionId: secA.id, unit: U, value: 1 });
    record(`vote from ${voter.pen_name.slice(-7)} accepted`, v.ok === true, JSON.stringify(v));
  }
  const before = (await claims.claimsFor({ viewer: pE, sectionId: secA.id, book: "araby", chapter: "1", unit: U })).find((c) => c.id === madeD.id);
  record("claim reached super status", before?.status === "super", `status=${before?.status} score=${before?.score} voters=${before?.voters}`);

  await Promise.all(Array.from({ length: 5 }, () => claims.settleClaimAwards({ sectionId: secA.id, unit: U, claim: before })));
  const awardRows = await restCall(
    `/events?kind=eq.claim-award&account_id=eq.${encodeURIComponent(pE.id)}&select=meta&limit=50`,
  ).catch(() => []);
  const claimAwards = awardRows.filter((e) => e.meta?.claim === madeD.id && e.meta?.role === "claim");
  record("claim award idempotent under 5 concurrent settlements", claimAwards.length === 1, `claim-role awards=${claimAwards.length}`);
} catch (error) {
  record("script completed without exception", false, String(error?.stack || error));
} finally {
  const failures = [];
  const cleanup = async (label, fn) => {
    try { await fn(); console.log(`CLEANUP_OK ${label}`); }
    catch (e) { failures.push(`${label}: ${e.message}`); console.log(`CLEANUP_FAIL ${label}: ${e.message}`); }
  };

  if (accounts.length) {
    await cleanup("votes", () => restCall(`/votes?voter_id=in.(${inList(accounts)})`, { method: "DELETE", prefer: "return=minimal" }));
    await cleanup("notifications", () => restCall(`/notifications?account_id=in.(${inList(accounts)})`, { method: "DELETE", prefer: "return=minimal" }));
    await cleanup("events", () => restCall(`/events?account_id=in.(${inList(accounts)})`, { method: "DELETE", prefer: "return=minimal" }));
    await cleanup("notes by account", () => restCall(`/notes?account_id=in.(${inList(accounts)})`, { method: "DELETE", prefer: "return=minimal" }));
  }
  if (noteIds.length) {
    await cleanup("notes", () => restCall(`/notes?id=in.(${inList(noteIds)})`, { method: "DELETE", prefer: "return=minimal" }));
  }
  if (accounts.length) {
    await cleanup("memberships", () => restCall(`/section_memberships?account_id=in.(${inList(accounts)})`, { method: "DELETE", prefer: "return=minimal" }));
  }
  if (sections.length) {
    await cleanup("memberships by section", () => restCall(`/section_memberships?section_id=in.(${inList(sections)})`, { method: "DELETE", prefer: "return=minimal" }));
    await cleanup("sections", () => restCall(`/sections?id=in.(${inList(sections)})`, { method: "DELETE", prefer: "return=minimal" }));
  }
  if (accounts.length) {
    await cleanup("accounts", () => restCall(`/accounts?id=in.(${inList(accounts)})`, { method: "DELETE", prefer: "return=minimal" }));
  }

  const leftoverAccounts = accounts.length ? await restCall(`/accounts?id=in.(${inList(accounts)})&select=id`).catch(() => []) : [];
  const leftoverSections = sections.length ? await restCall(`/sections?id=in.(${inList(sections)})&select=id`).catch(() => []) : [];
  const leftoverNotes = accounts.length ? await restCall(`/notes?account_id=in.(${inList(accounts)})&select=id`).catch(() => []) : [];
  const leftoverEvents = accounts.length ? await restCall(`/events?account_id=in.(${inList(accounts)})&select=id`).catch(() => []) : [];
  const leftoverVotes = accounts.length ? await restCall(`/votes?voter_id=in.(${inList(accounts)})&select=id`).catch(() => []) : [];
  const leftoverNotifications = accounts.length ? await restCall(`/notifications?account_id=in.(${inList(accounts)})&select=id`).catch(() => []) : [];
  const leftoverMemberships = accounts.length ? await restCall(`/section_memberships?account_id=in.(${inList(accounts)})&select=account_id,section_id`).catch(() => []) : [];
  console.log(`CLEANUP_VERIFY accounts=${leftoverAccounts.length} sections=${leftoverSections.length} notes=${leftoverNotes.length} events=${leftoverEvents.length} votes=${leftoverVotes.length} notifications=${leftoverNotifications.length} memberships=${leftoverMemberships.length} errors=${failures.length}`);
  console.log(`PREFIX ${prefix}`);
  const failed = results.filter((r) => !r.pass);
  console.log(`SUMMARY total=${results.length} passed=${results.length - failed.length} failed=${failed.length}`);
  if (failed.length || failures.length || leftoverAccounts.length || leftoverSections.length || leftoverNotes.length || leftoverEvents.length || leftoverVotes.length || leftoverNotifications.length || leftoverMemberships.length) process.exitCode = 1;
}
