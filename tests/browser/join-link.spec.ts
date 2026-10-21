import { expect, test } from "@playwright/test";
import { BOARD, EVENT, reset } from "./board";

// THE JOIN LINK, FOR THE PERSON WHO PRESSES IT.
//
// The address was the whole key and the page said nothing about it. Three ways that failed, and all three
// were silent: the invitee typed a different address; the invitee was already signed in as themselves; or
// the plan was simply not theirs, and /events showed an empty list with no explanation.
//
// So the link names the address it was made for, the sign-in page says whose link it is, and a plan that
// is not yours says so.

test.beforeEach(async ({ page }) => {
  await reset(page);
});

test("a planner's link names the address it was made for", async ({ page }) => {
  // Add somebody who has not signed in yet — the case the link exists for. A PLANNER is added by address
  // on Share; the People page only offers "Add as a planner" beside somebody already on the roster.
  await page.goto(`/e/${EVENT}/share`);
  await page.locator("#share-email").fill("co.planner@example.com");
  await page.getByRole("button", { name: "Add a planner", exact: true }).click();
  await expect(page.getByText("co.planner@example.com").first()).toBeVisible();

  // The share page hands over that person's own link — one per planner who has not signed in, each naming
  // their address. The fixture already has one waiting, so this asks for the one just added rather than for
  // whichever happens to be first.
  await page.goto(`/e/${EVENT}/share`);
  const perPerson = page.locator(
    `[data-join-links] a[href*="${encodeURIComponent("co.planner@example.com")}"]`,
  );
  await expect(perPerson).toHaveCount(1);
  const href = await perPerson.getAttribute("href");
  expect(href).toContain("/login?next=");

  // And the event-wide one is still offered underneath, for when there is no address to name.
  await expect(page.locator("[data-join-link-plain] a")).toHaveAttribute("href", /\/login\?next=/);
});

test("the sign-in page says whose link it is, and offers the switch when it is the wrong account", async ({ page }) => {
  // This harness signs every request in as board@jollimo.test, which makes it exactly the case that was
  // failing: the link is for somebody else, and the account is not them.
  await page.goto(`/login?next=${encodeURIComponent(`/e/${EVENT}`)}&for=co.planner%40example.com`);

  const notice = page.locator("[data-wrong-account]");
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("co.planner@example.com");
  await expect(notice).toContainText("board@jollimo.test");

  // The way out is a button, not just a sentence: sign out and come back as the right person.
  await expect(notice.getByRole("button", { name: "Sign in as co.planner@example.com" })).toBeVisible();
  await expect(notice.getByRole("link", { name: /Carry on as board@jollimo.test/ })).toBeVisible();

  // A link with no address behaves as it always did: straight through.
  await page.goto(`/login?next=${encodeURIComponent(`/e/${EVENT}`)}`);
  await expect(page).toHaveURL(new RegExp(`/e/${EVENT}$`));
});

test("a plan that is not yours says so instead of showing an empty list", async ({ page }) => {
  // What a planner's link does for an account the plan is not on. It used to land on a bare /events.
  await page.goto(`/events?notyours=${EVENT}`);
  const notice = page.locator("[data-not-yours]");
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("not on this account");
  // It names no address: this page is reachable by anybody holding an event id.
  await expect(notice).not.toContainText("@");

  // The ordinary list does not carry the notice.
  await page.goto("/events");
  await expect(page.locator("[data-not-yours]")).toHaveCount(0);
});

test("a link that is for you still goes straight through", async ({ page }) => {
  // board@jollimo.test owns the fixture event, so a link naming that address must not stop at the notice.
  await page.goto(`/login?next=${encodeURIComponent(`/e/${EVENT}`)}&for=board%40jollimo.test`);
  await expect(page).toHaveURL(new RegExp(`/e/${EVENT}$`));
  await expect(page.getByRole("heading", { name: "A weekend away" }).first()).toBeVisible();

  // And the plan behind it opens, which is the point of the link.
  await page.goto(BOARD);
  await expect(page.getByRole("heading", { name: "Plan", exact: true })).toBeVisible();
});
