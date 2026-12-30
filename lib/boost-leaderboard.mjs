// Reading Boost scoring. The board rewards completed close-reading stages,
// never speed. A clean run (no wrong lines) adds a 20% close-reading bonus;
// mistakes never subtract points.
import * as store from "./store.mjs";
import { startOfWeek } from "./reputation.mjs";
import { GAME_REGISTRY } from "./game-registry.mjs";

export const BOOST_STAGE_POINTS = 10;
export const BOOST_CLEAN_BONUS_RATE = 0.2;

export function scoreCompletion(stages, wrongCount = null) {
  const count = Math.max(0, Number(stages) || 0);
  const base = count * BOOST_STAGE_POINTS;
  const clean = wrongCount !== null && wrongCount !== undefined && Number.isFinite(Number(wrongCount)) && Number(wrongCount) === 0;
  const bonus = clean ? Math.round(base * BOOST_CLEAN_BONUS_RATE) : 0;
  return { stages: count, base, clean, bonus, points: base + bonus, wrongCount: clean || wrongCount == null ? wrongCount : Number(wrongCount) };
}

function metaOf(event) {
  if (!event?.meta) return {};
  if (typeof event.meta === "string") {
    try { return JSON.parse(event.meta); } catch { return {}; }
  }
  return event.meta;
}

export function scoreGameEvent(event) {
  const meta = metaOf(event);
  const game = String(meta.game || event.unit || "");
  const fallback = GAME_REGISTRY[game];
  const stages = Number(meta.stages) || fallback?.stages || 0;
  const wrong = meta.wrongCount === undefined || meta.wrongCount === null ? null : Number(meta.wrongCount);
  const score = scoreCompletion(stages, Number.isFinite(wrong) ? wrong : null);
  return { game, stages: score.stages, points: score.points, clean: score.clean, bonus: score.bonus, at: event.at, seconds: Number(event.seconds) || 0 };
}

export function aggregateBoostScores(accountIds, events, since = startOfWeek()) {
  const wanted = new Set(accountIds);
  const rows = new Map(accountIds.map((id) => [id, {
    id, weekPoints: 0, weekGames: 0, weekStages: 0, weekClean: 0, weekSeconds: 0, weekWorks: new Set(),
    lifetimePoints: 0, lifetimeGames: 0, lifetimeStages: 0, lifetimeClean: 0, lifetimeSeconds: 0, lifetimeWorks: new Set(),
  }]));
  const sinceMs = Date.parse(since);
  const weekKey = (value) => {
    const time = Date.parse(value || "");
    if (!Number.isFinite(time)) return "";
    const local = new Date(time + 8 * 3600000);
    const mondayOffset = (local.getUTCDay() + 6) % 7;
    return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - mondayOffset)).toISOString().slice(0, 10);
  };
  // Contract: the board counts the first completed session per game per week.
  // Duplicate rows (retries or concurrent submissions) must not multiply points.
  const seenWeekGames = new Set();
  for (const event of events) {
    if (!wanted.has(event.account_id)) continue;
    const score = scoreGameEvent(event);
    if (!score.stages) continue;
    const dedupeKey = `${event.account_id}|${score.game}|${weekKey(event.at)}`;
    if (seenWeekGames.has(dedupeKey)) continue;
    seenWeekGames.add(dedupeKey);
    const row = rows.get(event.account_id);
    row.lifetimePoints += score.points;
    row.lifetimeGames += 1;
    row.lifetimeStages += score.stages;
    row.lifetimeClean += score.clean ? 1 : 0;
    row.lifetimeSeconds += score.seconds;
    row.lifetimeWorks.add(score.game);
    if (Number.isFinite(sinceMs) && Date.parse(event.at) >= sinceMs) {
      row.weekPoints += score.points;
      row.weekGames += 1;
      row.weekStages += score.stages;
      row.weekClean += score.clean ? 1 : 0;
      row.weekSeconds += score.seconds;
      row.weekWorks.add(score.game);
    }
  }
  return [...rows.values()].map((row) => ({
    ...row,
    weekWorks: row.weekWorks.size,
    lifetimeWorks: row.lifetimeWorks.size,
    weekSeconds: Math.round(row.weekSeconds),
    lifetimeSeconds: Math.round(row.lifetimeSeconds),
    weekMinutes: Math.round(row.weekSeconds / 60),
    lifetimeMinutes: Math.round(row.lifetimeSeconds / 60),
  }));
}

async function restAll(path, pageSize = 1000) {
  const rows = [];
  const joiner = path.includes("?") ? "&" : "?";
  const fetchPage = (offset) => store.restCall(`${path}${joiner}limit=${pageSize}&offset=${offset}`).catch(() => []);
  const first = await fetchPage(0);
  rows.push(...first);
  if (first.length < pageSize) return rows;
  for (let base = pageSize; ; base += pageSize) {
    const pageRows = await fetchPage(base);
    rows.push(...pageRows);
    if (pageRows.length < pageSize) break;
  }
  return rows;
}

export async function boostRowsFor(accountIds) {
  if (!accountIds.length) return [];
  const ids = accountIds.map(encodeURIComponent).join(",");
  const events = await restAll(`/events?kind=eq.game-session&account_id=in.(${ids})&select=account_id,at,seconds,unit,meta&order=at.asc,id.asc`);
  return aggregateBoostScores(accountIds, events);
}

export function boostStandingOrder(rows, range = "week") {
  const points = range === "all" ? "lifetimePoints" : "weekPoints";
  const games = range === "all" ? "lifetimeGames" : "weekGames";
  return [...rows].sort((a, b) => Number(b[points]) - Number(a[points]) || Number(b[games]) - Number(a[games]) || String(a.penName || "").localeCompare(String(b.penName || "")) || String(a.id).localeCompare(String(b.id)));
}
