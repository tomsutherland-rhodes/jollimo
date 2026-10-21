import { expect, test, type Page } from "@playwright/test";
import { PEOPLE, reset } from "./board";

// Roles, driven the way a person drives them.
//
// A role is one person and one area for the whole event, and the thing that makes it a role rather
// than a note is that BOTH ENDS can see it: the People page says who is on what, and the person
// themselves is told on the page their press link opens. A role nobody knows they have is not a
// role, so the second half of that is the half worth driving.
//
// Four claims, and none of them can be made by rendering markup:
//
//   a press on the People page writes the area, and the page that comes back says so;
//   somebody can be on two areas at once, because a person is not a category — which is the claim a
//   picker cannot make, and the reason the control is a tick per area;
//   somebody's own words survive the save that comes after them;
//   and their own link — copied out of the page the way an organiser copies it — opens a page that
//   says what they are on, above what they are being asked to answer.
//
// Every wait is for an OUTCOME, never for a load state: the writes answer with a redirect back to the
// card, and `load` belongs to the page being left.

const roles = (page: Page) => page.locator("#roles");

/** One of the thirteen, as the "Who's on what" card draws it. */
const area = (page: Page, role: string) => roles(page).locator(`[data-role="${role}"]`);

/**
 * One of the thirteen ticks on somebody's row, and the box for their own words.
 *
 * ADDRESSED BY ATTRIBUTE RATHER THAN BY LABEL, and that is not fussiness: Playwright's getByLabel
 * looks the control up through the accessibility tree, and a `details` that is closed has nothing in
 * the tree — so a tick nobody has opened cannot be found to be ticked, and a test that reached for it
 * by label would sit there until it timed out. A person meets the same thing, which is why the row is
 * opened first. The attribute is the one the form posts under, so this is also the field the write
 * reads.
 */
const tick = (page: Page, id: string, role: string) => page.locator(`input[name="role-${id}"][value="${role}"]`);
const ownWords = (page: Page, id: string) => page.locator(`input[name="roleOther-${id}"]`);

/**
 * Open somebody's areas.
 *
 * The thirteen ticks sit behind a disclosure on that person's roster row, closed by default — fifty
 * people's worth of thirteen boxes is not a page. The summary is what a person reads to know what
 * they are on without opening it.
 *
 * The row is opened only if it is shut, because this is called after a save as well as before one:
 * clicking a disclosure that is already open is how a test shuts the panel it just opened and then
 * waits five seconds for a control that is behind a collapsed line.
 */
async function openAreas(page: Page, participantId: string): Promise<void> {
  const row = page.locator(`[data-roles-of="${participantId}"]`);
  const panel = ownWords(page, participantId);
  if (!(await panel.isVisible())) await row.locator("summary").first().click();
  await expect(panel).toBeVisible();
}

/** Tick an area for somebody, on their own row, and press the card's own Save. */
async function giveRole(page: Page, id: string, role: string): Promise<void> {
  await openAreas(page, id);
  await tick(page, id, role).check();
  await page.getByRole("button", { name: "Save who is coming" }).click();
}

/** The press link the People page offers for one person, as the organiser would copy it. */
async function theirLink(page: Page, name: string): Promise<string> {
  await page.goto(PEOPLE);
  const details = page.locator(`[data-person="${name}"]`);
  await details.locator("summary", { hasText: "Their answer link" }).click();
  return (await details.locator("code").first().innerText()).trim();
}

test.beforeEach(async ({ page }) => {
  await reset(page);
});

test("giving somebody an area shows it on the page, and takes it off nobody", async ({ page }) => {
  await page.goto(PEOPLE);

  // Nothing is on anything to start with, and every one of the thirteen says so — which is the state
  // a plan that has never had roles is in, and it has to read as a gap rather than as an empty page.
  await expect(roles(page).locator("[data-role]")).toHaveCount(13);
  await expect(roles(page).locator('[data-on="nobody"]')).toHaveCount(13);

  // The control lives on the person's own row, closed until it is wanted, and the closed line says
  // what they are on: nobody yet.
  const row = page.locator('[data-roles-of="p1"]');
  await expect(row.locator("summary")).toHaveText("Not on anything yet");

  await openAreas(page, "p1");
  await expect(tick(page, "p1", "Money")).not.toBeChecked();
  await tick(page, "p1", "Money").check();
  await page.getByRole("button", { name: "Save who is coming" }).click();

  // The card says who is on what, by name.
  await expect(area(page, "Money")).toHaveText(/Money\s*Sage/);
  await expect(roles(page).locator('[data-on="nobody"]')).toHaveCount(12);

  // And the row came back with the area still ticked and the line above it saying so, because the
  // save writes what the form held rather than clearing what the page was drawn with.
  await expect(row.locator("summary")).toHaveText("On Money");
  await openAreas(page, "p1");
  await expect(tick(page, "p1", "Money")).toBeChecked();
});

test("one person can be on two areas, and an area can move to somebody else", async ({ page }) => {
  await page.goto(PEOPLE);
  await giveRole(page, "p1", "Drinks");
  await expect(area(page, "Drinks")).toContainText("Sage");

  // A SECOND area for the same person, chosen without touching the first. This is the claim a single
  // picker cannot make: with one select there is room for one of the thirteen, and the area chosen
  // first would come back either showing or gone.
  await openAreas(page, "p1");
  await tick(page, "p1", "Photos").check();
  await page.getByRole("button", { name: "Save who is coming" }).click();

  await expect(page.locator('[data-roles-of="p1"] summary')).toHaveText("On Drinks, Photos");
  await openAreas(page, "p1");
  await expect(tick(page, "p1", "Drinks")).toBeChecked();
  await expect(tick(page, "p1", "Photos")).toBeChecked();
  await expect(area(page, "Drinks")).toContainText("Sage");
  await expect(area(page, "Photos")).toContainText("Sage");

  // And there is one person per area: giving Drinks to Tom takes it off Sage, and Tom's row is the
  // one that changes — not the first row on the page.
  await giveRole(page, "p2", "Drinks");
  await expect(area(page, "Drinks")).toContainText("Tom");
  await expect(area(page, "Drinks")).not.toContainText("Sage");
  await expect(page.locator('[data-roles-of="p2"] summary')).toHaveText("On Drinks");
  await openAreas(page, "p1");
  await expect(tick(page, "p1", "Drinks")).not.toBeChecked();
  await expect(area(page, "Photos")).toContainText("Sage");
});

test("somebody's own words are kept, on their row and on the card", async ({ page }) => {
  await page.goto(PEOPLE);

  // The escape hatch: a family really does have a Chief of the tongs, and the box is the door left
  // open beside the thirteen the app knows about.
  await openAreas(page, "p4");
  await ownWords(page, "p4").fill("Chief of the tongs");
  await page.getByRole("button", { name: "Save who is coming" }).click();

  await expect(area(page, "Chief of the tongs")).toContainText("Ada");
  // Drawn after the thirteen and marked as theirs, rather than passed off as one of the app's words.
  await expect(area(page, "Chief of the tongs")).toContainText("their own words");
  await expect(roles(page).locator("[data-role]")).toHaveCount(14);

  // And it came back in the box, which is what stops the next save wiping it.
  await expect(page.locator('[data-roles-of="p4"] summary')).toHaveText("On Chief of the tongs");
  await openAreas(page, "p4");
  await expect(ownWords(page, "p4")).toHaveValue("Chief of the tongs");
});

test("taking somebody off takes their area off with them", async ({ page }) => {
  await page.goto(PEOPLE);
  await giveRole(page, "p3", "Lifts");
  await expect(area(page, "Lifts")).toContainText("Dev");

  await page.getByRole("button", { name: "Take Dev off the event" }).click();

  // The row goes, and so does the area: a role pointing at somebody who is not on the roster is the
  // one thing the plan refuses, so the two cannot come apart.
  await expect(tick(page, "p3", "Lifts")).toHaveCount(0);
  await expect(area(page, "Lifts")).toContainText("Nobody looking after it yet");
  await expect(roles(page).locator('[data-on="nobody"]')).toHaveCount(13);
});

test("the person themselves is told what they are on, from their own link", async ({ page }) => {
  await page.goto(PEOPLE);
  await giveRole(page, "p1", "Drinks");

  // The link an organiser copies out of the People page, opened with no account and no session.
  await page.goto(await theirLink(page, "Sage"));

  await expect(page.getByRole("heading", { name: /Hello Sage/ })).toBeVisible();
  const onWhat = page.locator("[data-on-what]");
  await expect(onWhat).toContainText("You're on Drinks");
  await expect(onWhat).toContainText("that is your area");
  // And nothing of the twelve areas nobody has, or of anybody else's: this page is one person's.
  await expect(page.getByText("The fire", { exact: false })).toHaveCount(0);
});

test("two areas read as two, and the plan says who to ask without saying who is not", async ({ page }) => {
  await page.goto(PEOPLE);
  await giveRole(page, "p1", "Money");
  await openAreas(page, "p1");
  await tick(page, "p1", "Invites").check();
  await page.getByRole("button", { name: "Save who is coming" }).click();
  await expect(area(page, "Invites")).toContainText("Sage");

  // The whole point of naming somebody is that everybody can see who to ask, so the areas somebody
  // has taken are on the plan as well — and only those: the gaps are in full on the People page, and
  // thirteen lines of nobody in the middle of the board would be a wall.
  await page.goto("/e/22222222-2222-4222-8222-222222222222/board");
  const onPlan = page.locator("[data-roles]");
  await expect(onPlan).toContainText("Sage");
  await expect(onPlan.locator('[data-role="Money"]')).toContainText("Money");
  await expect(onPlan.locator('[data-role="Invites"]')).toContainText("Invites");
  await expect(onPlan.locator('[data-role="Money"]')).not.toContainText("The fire");
  await expect(onPlan).not.toContainText("Nobody looking after it yet");

  // And their own page says both, in the plural.
  await page.goto(await theirLink(page, "Sage"));
  await expect(page.locator("[data-on-what]")).toContainText("You're on Money and Invites");
  await expect(page.locator("[data-on-what]")).toContainText("those are your areas");
});

test("a role is one press from being undone, like everything else on the plan", async ({ page }) => {
  // The way back is what makes a tool safe to use, and the roles ride the roster's own write, so they
  // are covered by the same press as everything else without a line of code about undo.
  await page.goto(PEOPLE);
  await giveRole(page, "p1", "Money");

  await page.goto("/e/22222222-2222-4222-8222-222222222222/board");
  await page.getByRole("button", { name: "Undo the last change" }).click();

  await page.goto(PEOPLE);
  await expect(area(page, "Money")).toContainText("Nobody looking after it yet");
  await expect(roles(page).locator('[data-on="nobody"]')).toHaveCount(13);
  await expect(page.locator('[data-roles-of="p1"] summary')).toHaveText("Not on anything yet");
});

test("the row the control sits on is the row it writes", async ({ page }) => {
  // The ticks are addressed by the person's id rather than by position, so a press on the fourth row
  // cannot put an area on the first — which is the failure a list-wide form would make possible.
  await page.goto(PEOPLE);
  await giveRole(page, "p4", "The kids");

  await expect(page.locator('[data-roles-of="p4"] summary')).toHaveText("On The kids");
  await expect(area(page, "The kids")).toContainText("Ada");
  await expect(page.locator('[data-roles-of="p1"] summary')).toHaveText("Not on anything yet");
  await expect(page.locator('[data-roles-of="p2"] summary')).toHaveText("Not on anything yet");
  await expect(page.locator('[data-roles-of="p3"] summary')).toHaveText("Not on anything yet");
});

test("an area can be renamed and one taken off, and everything that draws areas follows", async ({ page }) => {
  // A RECEPTION HAS NO FIRE AND NO KIDS. The thirteen are a starting point, and the point of this test
  // is that the decision sticks: the card, the ticks and the plan all read the event's own list, so a
  // removed area does not come back on the next page load and a renamed one is not drawn twice.
  await reset(page);
  await page.goto(PEOPLE);

  // The card is a disclosure now, and the areas editor lives inside it: open the card first.
  await roles(page).locator("> summary").click();
  const editor = roles(page).locator("[data-areas]");
  await editor.locator("> summary").click();

  await editor.locator('[data-area-row="The fire"] input[name^="areaName-"]').fill("The braai");
  await editor.locator('[data-area-row="The kids"] input[type="checkbox"]').check();
  await editor.getByRole("button", { name: "Save the areas" }).click();

  // The card, after the save: the new name is there, the two the event dropped are not.
  await expect(area(page, "The braai")).toHaveCount(1);
  await expect(area(page, "The fire")).toHaveCount(0);
  await expect(area(page, "The kids")).toHaveCount(0);

  // And the ticks are the event's areas rather than the app's vocabulary — a tick for an area the
  // event does not have would put it back on the next roster save.
  await page.locator('[data-roles-of="p1"] > summary').click();
  await expect(page.locator('input[name="role-p1"][value="The braai"]')).toHaveCount(1);
  await expect(page.locator('input[name="role-p1"][value="The kids"]')).toHaveCount(0);
  await expect(page.locator('input[name="role-p1"][value="The fire"]')).toHaveCount(0);
});
