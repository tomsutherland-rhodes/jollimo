// TELEMETRY — an append-only record of what happened, in its own module so it can never take the door down with it.
//
// Every call is best-effort. If the events table is missing or the network blinks, the function returns and the lesson
// carries on; a console without a timeline is better than a class that cannot read.

import { restCall } from "./store.mjs";

const q = encodeURIComponent;

export async function logEvent({ kind, accountId = null, unit = null, leaf = null, seconds = null, meta = null }) {
  try {
    await restCall("/events", {
      method: "POST",
      body: { kind, account_id: accountId, unit, leaf, seconds, meta },
      prefer: "return=minimal",
    });
  } catch {
    // telemetry must never break a lesson
  }
}

export async function eventsSince(iso, limit = 5000) {
  try {
    return await restCall(`/events?at=gte.${q(iso)}&select=at,kind,account_id,unit,leaf,seconds,meta&order=at.desc&limit=${limit}`);
  } catch {
    return [];
  }
}

export async function eventsFor(accountId, iso, limit = 400) {
  try {
    return await restCall(
      `/events?account_id=eq.${q(accountId)}&at=gte.${q(iso)}&select=at,kind,unit,leaf,seconds,meta&order=at.desc&limit=${limit}`,
    );
  } catch {
    return [];
  }
}
