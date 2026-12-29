// Copy the old class-board prompts/answers/comments and the legacy class chat
// into the new class room. The old notes/chat_messages rows are never deleted:
// they remain the archive. Idempotent; dry-run unless --apply is supplied.
import { withProductionClient } from "./pg-pooler.mjs";

const apply = process.argv.includes("--apply");
const enc = encodeURIComponent;

const sectionOfUnit = (unit) => {
  const parts = String(unit || "").split("::");
  return parts[0] === "discourse" ? parts[1] || "" : "";
};
const asText = (body) => [{ type: "text", text: String(body || "").replace(/\r\n?/g, "\n") }];

await withProductionClient(async (client) => {
  const prompts = await client.query("select id::text, account_id::text, unit, body, created_at, paste_meta from door.notes where tag='discourse_prompt' and deleted_at is null order by created_at asc");
  const answers = await client.query("select id::text, account_id::text, unit, body, thread_id::text, parent_id::text, created_at, paste_meta from door.notes where tag='board_answer' and deleted_at is null order by created_at asc");
  const comments = await client.query("select id::text, account_id::text, unit, body, thread_id::text, parent_id::text, created_at, paste_meta from door.notes where tag='board_comment' and deleted_at is null order by created_at asc");
  const chats = await client.query("select id::text, account_id::text, section_id::text, book, body, created_at from door.chat_messages where deleted_at is null order by created_at asc");
  const pollEvents = await client.query("select meta, at, account_id::text from door.events where kind='board-poll' order by at asc").catch(() => ({ rows: [] }));
  const voteEvents = await client.query("select meta, at, account_id::text from door.events where kind='board-poll-vote' order by at asc").catch(() => ({ rows: [] }));
  const endorseEvents = await client.query("select meta, at, account_id::text from door.events where kind='board-endorse' order by at asc").catch(() => ({ rows: [] }));

  const sectionIds = new Set();
  for (const row of prompts.rows) sectionIds.add(sectionOfUnit(row.unit));
  for (const row of answers.rows) sectionIds.add(sectionOfUnit(row.unit));
  for (const row of comments.rows) sectionIds.add(sectionOfUnit(row.unit));
  for (const row of chats.rows) sectionIds.add(row.section_id);
  sectionIds.delete("");

  const existingSections = sectionIds.size
    ? (await client.query("select id::text, name from door.sections where id = any($1::uuid[])", [[...sectionIds]])).rows
    : [];
  const knownSections = new Set(existingSections.map((row) => row.id));

  // Latest poll definition per prompt. Old board polls lived in event metadata.
  const polls = new Map();
  for (const row of pollEvents.rows) {
    const prompt = String(row.meta?.prompt || "");
    const options = Array.isArray(row.meta?.options) ? row.meta.options.map(String).filter(Boolean) : [];
    if (prompt && options.length >= 2) polls.set(prompt, options);
  }
  // Endorsements: the last event per (answer, teacher) decides the state.
  const endorsements = new Map();
  for (const row of endorseEvents.rows) {
    const answer = String(row.meta?.answer || "");
    const teacher = row.account_id;
    if (!answer || !teacher) continue;
    endorsements.set(`${answer}:${teacher}`, { answer, teacher, endorsed: row.meta?.endorsed === true, at: row.at });
  }

  const answerRoot = new Map();
  for (const row of answers.rows) {
    const section = sectionOfUnit(row.unit);
    if (!knownSections.has(section)) continue;
    answerRoot.set(row.id, row.thread_id);
  }
  const promptIds = new Set(prompts.rows.map((row) => row.id).filter((id) => knownSections.has(sectionOfUnit(prompts.rows.find((p) => p.id === id)?.unit))));
  const rowsToInsert = [];

  for (const row of prompts.rows) {
    const section = sectionOfUnit(row.unit);
    if (!knownSections.has(section)) continue;
    const options = polls.get(row.id);
    rowsToInsert.push({
      id: row.id,
      section_id: section,
      author_id: row.account_id,
      parent_id: null,
      client_id: `legacy:note:${row.id}`,
      kind: options ? "poll" : "message",
      body: row.body,
      segments: asText(row.body),
      poll: options ? { options } : null,
      paste_meta: row.paste_meta || null,
      pinned: false,
      locked: false,
      created_at: row.created_at,
    });
  }
  for (const row of answers.rows) {
    const section = sectionOfUnit(row.unit);
    const parent = row.thread_id && promptIds.has(row.thread_id) ? row.thread_id : "";
    if (!knownSections.has(section) || !parent) continue;
    rowsToInsert.push({
      id: row.id,
      section_id: section,
      author_id: row.account_id,
      parent_id: parent,
      client_id: `legacy:note:${row.id}`,
      kind: "message",
      body: row.body,
      segments: asText(row.body),
      poll: null,
      paste_meta: row.paste_meta || null,
      pinned: false,
      locked: false,
      created_at: row.created_at,
    });
  }
  for (const row of comments.rows) {
    const section = sectionOfUnit(row.unit);
    const answer = row.thread_id ? answerRoot.get(row.thread_id) : "";
    const rootId = answer && promptIds.has(answer) ? answer : "";
    if (!knownSections.has(section) || !rootId) continue;
    rowsToInsert.push({
      id: row.id,
      section_id: section,
      author_id: row.account_id,
      parent_id: rootId,
      client_id: `legacy:note:${row.id}`,
      kind: "message",
      body: row.body,
      segments: asText(row.body),
      poll: null,
      paste_meta: row.paste_meta || null,
      pinned: false,
      locked: false,
      created_at: row.created_at,
    });
  }
  for (const row of chats.rows) {
    if (!knownSections.has(row.section_id)) continue;
    rowsToInsert.push({
      id: row.id,
      section_id: row.section_id,
      author_id: row.account_id,
      parent_id: null,
      client_id: `legacy:chat:${row.id}`,
      kind: "message",
      body: row.body,
      segments: asText(row.body),
      poll: null,
      paste_meta: null,
      pinned: false,
      locked: false,
      created_at: row.created_at,
    });
  }

  const pollVotes = new Map();
  for (const row of voteEvents.rows) {
    const prompt = String(row.meta?.prompt || "");
    const option = String(row.meta?.option || "");
    const account = row.account_id;
    const options = polls.get(prompt);
    const index = options ? options.indexOf(option) : -1;
    if (!account || index < 0 || !promptIds.has(prompt)) continue;
    pollVotes.set(`${prompt}:${account}`, { message_id: prompt, account_id: account, option_index: index, created_at: row.at });
  }
  const endorsementsToInsert = [...endorsements.values()].filter((row) =>
    row.endorsed && rowsToInsert.some((item) => item.id === row.answer && item.parent_id) && rowsToInsert.some((item) => item.id === row.answer),
  );

  const summary = {
    sections: existingSections.map((row) => ({ id: row.id, name: row.name })),
    oldPrompts: prompts.rows.length,
    oldAnswers: answers.rows.length,
    oldComments: comments.rows.length,
    oldChat: chats.rows.length,
    oldPolls: polls.size,
    oldPollVotes: pollVotes.size,
    oldEndorsements: endorsementsToInsert.length,
    readyToMigrate: rowsToInsert.length,
    skippedUnknownSection: (prompts.rows.length + answers.rows.length + comments.rows.length + chats.rows.length) - rowsToInsert.length,
    note: "Old notes and chat_messages rows are left untouched as the archive. Existing room rows with the same id are not overwritten.",
  };
  if (!apply) {
    console.log(JSON.stringify({ ok: true, dryRun: true, ...summary, applyWith: "--apply" }, null, 2));
    return;
  }
  await client.query("begin");
  try {
    let inserted = 0;
    for (const row of rowsToInsert) {
      const result = await client.query(
        `insert into door.room_messages
           (id, section_id, author_id, parent_id, client_id, kind, body, segments, poll, paste_meta, pinned, locked, created_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb,false,false,$11)
         on conflict (id) do nothing`,
        [row.id, row.section_id, row.author_id, row.parent_id, row.client_id, row.kind, row.body, JSON.stringify(row.segments), row.poll ? JSON.stringify(row.poll) : null, row.paste_meta ? JSON.stringify(row.paste_meta) : null, row.created_at],
      );
      inserted += result.rowCount;
    }
    let votesInserted = 0;
    for (const row of pollVotes.values()) {
      const result = await client.query(
        `insert into door.room_poll_votes (message_id, account_id, option_index, created_at)
         values ($1,$2,$3,$4)
         on conflict (message_id, account_id) do nothing`,
        [row.message_id, row.account_id, row.option_index, row.created_at],
      );
      votesInserted += result.rowCount;
    }
    let endorsementsInserted = 0;
    for (const row of endorsementsToInsert) {
      const result = await client.query(
        `insert into door.room_endorsements (message_id, teacher_id, created_at)
         values ($1,$2,$3)
         on conflict (message_id, teacher_id) do nothing`,
        [row.answer, row.teacher, row.at],
      );
      endorsementsInserted += result.rowCount;
    }
    // A migration changes what rooms show, so notify live-polling clients.
    for (const sectionId of existingSections.map((row) => row.id)) {
      await client.query(
        "insert into door.room_events (section_id, actor_id, kind) values ($1, null, 'legacy-migration')",
        [sectionId],
      );
    }
    await client.query("commit");
    console.log(JSON.stringify({ ok: true, applied: true, ...summary, insertedMessages: inserted, insertedPollVotes: votesInserted, insertedEndorsements: endorsementsInserted }, null, 2));
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
});
