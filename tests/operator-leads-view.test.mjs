import test from "node:test";
import assert from "node:assert/strict";
import { operatorLeadsView } from "../lib/operator-leads-view.mjs";

test("operator club-lead view shows activity counts without message bodies", () => {
  const html = operatorLeadsView({
    data: {
      rangeDays: 30,
      leads: [{
        id: "lead-1",
        name: "Alder",
        email: "lead@example.com",
        active: true,
        provenance: "steward",
        created: "2026-12-15T00:00:00Z",
        lastLogin: "2026-12-15T08:00:00Z",
        lastActive: "2026-12-15T08:00:00Z",
        activeSessions: 1,
        rooms: [{ id: "room-1", name: "Room One", readers: 3 }],
        readers: 3,
        counts: { logins: 2, assignments: 1, messagesSent: 4, messagesReceived: 5, heldMessages: 1, urgentMessages: 0, reviews: 2, notes: 6, sharedNotes: 1 },
        recent: [{ kind: "section-created", at: "2026-12-15T08:00:00Z", unit: "" }],
      }],
    },
  });
  assert.match(html, /Who is in/);
  assert.match(html, /Alder/);
  assert.match(html, /Room One/);
  assert.match(html, /messages sent/);
  assert.match(html, /created a room/);
  assert.match(html, /Inspect messages/);
  assert.doesNotMatch(html, /private message body/i);
});
