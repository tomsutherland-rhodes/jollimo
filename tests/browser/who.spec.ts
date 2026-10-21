import { expect, test, type Page } from "@playwright/test";
import { BOARD, blockIn, dragNameOnto, openTile, PEOPLE, reset } from "./board";

// Who is on a block, in a browser — and, at the bottom, who is on the event.
//
// The lego half of the idea, and the reason it is one field: not everybody does every activity, so a
// block names the people it is for and the money follows them. Two ways to say it — a form on the card
// that works with no scripts, and a name dragged onto it — and both go through the same action.
//
// THE PEOPLE PAGE'S OWN PRESSES ARE HERE TOO, because they are the same question asked about the
// other list: a block names who is in on it, and the roster names who the money divides between. The
// beforeEach lands on the board, so those tests walk to the People page themselves.

test.beforeEach(async ({ page }) => {
  await reset(page);
  await page.goto(BOARD);
});

test("a name dragged onto a block puts them on it", async ({ page }) => {
  // The wine tasting is the two of them to start with, which is what makes it worth watching.
  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toContainText("2 of 4");

  await dragNameOnto(page, "Dev", "Wine tasting");

  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toContainText("3 of 4");
  // And it is the plan that changed rather than the page.
  await page.reload();
  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toContainText("3 of 4");
});

test("widening a shared cost lowers what each of them pays", async ({ page }) => {
  // The wine tasting is 300 however many of them are on it. Between two that is 150 each; between
  // three, 100. The old rule spread the 300 across the whole party as well, so the price per head never
  // moved and three people who were not at the tasting were counted as paying for it — which is the
  // model this test used to assert and no longer does.
  const card = () => blockIn(page, 1, "afternoon", "Wine tasting");
  await expect(card().locator(".pl-block-money > summary")).toHaveText("R150");

  await dragNameOnto(page, "Dev", "Wine tasting");
  await expect(card()).toContainText("3 of 4");

  await expect(card().locator(".pl-block-money > summary")).toHaveText("R100");
});

test("a name dropped on a block that is already everybody is refused, and says why", async ({ page }) => {
  // "Everybody plus one" is not something a plan can say, so it is refused rather than quietly turning
  // a whole-group braai into a two-person one.
  const braai = blockIn(page, 1, "evening", "Braai");
  await expect(braai).not.toContainText("of 4");

  await dragNameOnto(page, "Dev", "Braai");

  await expect(page.locator(".pl-board-status")).toContainText("Everybody is already on that one");
  await page.reload();
  await expect(blockIn(page, 1, "evening", "Braai")).not.toContainText("of 4");
});

test("the card's own form does the same thing without a drag, and can take somebody off", async ({ page }) => {
  // Who is in it is one of the questions in the panel, not a disclosure on the card.
  await openTile(page, "Wine tasting");
  const card = page.locator(".pl-block-sheet:target");
  await card.locator("summary", { hasText: "Who" }).click();

  // Sage and Tom are ticked because they are the two on it.
  const boxes = card.locator('input[name="whoId"]');
  await expect(boxes).toHaveCount(4);
  await expect(card.locator('input[value="p1"]')).toBeChecked();
  await expect(card.locator('input[value="p3"]')).not.toBeChecked();

  await card.locator('input[value="p3"]').check();
  await card.getByRole("button", { name: "Save who is in" }).click();
  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toContainText("3 of 4");

  // And off again, which a drag cannot do: a drag adds, a form decides.
  // The save reloaded the plan, so the panel is shut again: open the same tile and take somebody off.
  await openTile(page, "Wine tasting");
  const again = page.locator(".pl-block-sheet:target");
  await again.locator("summary", { hasText: "Who" }).click();
  await again.locator('input[value="p1"]').uncheck();
  await again.getByRole("button", { name: "Save who is in" }).click();
  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toContainText("2 of 4");
});

/* ------------------------------------------------------------- who is coming
 *
 * The roster and the two lists it bridges to. Every one of these is an outcome assertion — the row
 * is gone, the person is on the event, the other rows are untouched — and none of them waits for a
 * load state: a server action answers with a redirect, and "load" belongs to the page being left.
 */

const rosterNames = (page: Page) => page.locator('#who input[name="participantName"]');

/**
 * The roster, as a reader sees it: the names on the rows, in the order the page drew them.
 *
 * Value by value rather than one `toHaveText`, because these ARE input values — an input has no text
 * — and because each one retries on its own, which is what "wait for the outcome" means here. The
 * count goes first so that a row appearing or going is waited for before its neighbours are read.
 */
async function expectRoster(page: Page, names: string[]): Promise<void> {
  const rows = rosterNames(page);
  await expect(rows).toHaveCount(names.length);
  for (const [i, name] of names.entries()) await expect(rows.nth(i)).toHaveValue(name);
}

const accessCard = (page: Page) =>
  page.locator("section.card").filter({ has: page.getByRole("heading", { name: "Planners" }) });

test("a roster row's Remove takes that person off, and only that person", async ({ page }) => {
  await page.goto(PEOPLE);
  await expectRoster(page, ["Sage", "Tom", "Dev", "Ada"]);

  // Dev is the third row, so this is the press that says the marker found the row it was on rather
  // than the first row, the last row, or no row at all.
  await page.getByLabel("Take Dev off the event").click();

  await expectRoster(page, ["Sage", "Tom", "Ada"]);
  // And it is the plan that changed rather than the page.
  await page.reload();
  await expectRoster(page, ["Sage", "Tom", "Ada"]);
});

test("a person's way in can be taken off without touching the owner's own row", async ({ page }) => {
  await page.goto(PEOPLE);
  const access = accessCard(page);
  // One member, counted by the only control that names one now. The row used to offer "Show their
  // link" as well; that link was a Supabase sign-in credential, and it is gone — which is the change
  // this count is written against.
  const removals = access.getByRole("button", { name: "Remove" });
  await expect(removals).toHaveCount(1);

  await removals.first().click();

  await expect(removals).toHaveCount(0);
  await expect(access).toContainText("It is just you");
  // The owner is not a membership and has no Remove of their own; the same card still names them.
  await expect(access).toContainText("Owner");
});

test("a roster row's own press puts that person on the event, and leaves the roster alone", async ({ page }) => {
  await page.goto(PEOPLE);

  // Tom is the one row with an address that is not on the event yet, which is the one row the bridge
  // is offered for — and so the one row with a form of its own behind its button.
  const put = page.getByRole("button", { name: "Add as a planner" });
  await expect(put).toHaveCount(1);

  await put.click();

  // He is on the event, with the address his row already carried. This is the press that did nothing
  // at all once: the button named its row with `name="invite" value={person.id}`, React rewrote the
  // name to encode the action, and the action was handed no invite.
  await expect(page.getByRole("heading", { name: "Tom is on the event" })).toBeVisible();

  // The card names him and says how he gets in — and offers NOTHING to hand over. This page used to
  // print a sign-in link and a square code here, which meant anybody on the event could mint a session
  // for any address they typed. Member rows are counted by their Remove buttons now.
  const access = accessCard(page);
  await expect(access.getByRole("button", { name: "Remove" })).toHaveCount(2);
  await expect(page.getByRole("link", { name: "Show their link" })).toHaveCount(0);

  // And the money still divides between the same four: putting somebody on the event is about their
  // way in, not about who is coming.
  await expectRoster(page, ["Sage", "Tom", "Dev", "Ada"]);
});

test("with JavaScript off, the same press still puts them on the event", async ({ browser }) => {  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL: "http://localhost:3210",
    viewport: { width: 1600, height: 1200 },
  });
  const page = await context.newPage();
  await page.goto(PEOPLE);

  // The button owns a form rather than carrying the row itself, so this path is the browser's own
  // form submission and has no React in it at all — which is the point of the shape: a press that
  // only works once a script has hydrated is a press that does nothing on a bad connection.
  await page.getByRole("button", { name: "Add as a planner" }).click();

  await expect(page.getByRole("heading", { name: /^Tom is on the event/ })).toBeVisible();
  await expectRoster(page, ["Sage", "Tom", "Dev", "Ada"]);
  await context.close();
});

test("an invitation can be sent, and the page says what happened", async ({ page }) => {
  await page.goto(PEOPLE);

  await page.locator("#email").fill("sam@example.com");
  await page.locator("#name").fill("Sam");
  await page.getByRole("button", { name: "Add them" }).click();

  // The card for whoever was just added offers the letter — and still says, in as many words, that the
  // page keeps no link to hand over.
  await expect(page.getByRole("heading", { name: "Sam is on the event" })).toBeVisible();
  await expect(page.locator("body")).toContainText("keeps no link to hand over");

  await page.getByRole("button", { name: "Send them the invitation" }).click();

  // The dev outbox answers "sent" in a test run, and the page reports the result the action came back
  // with rather than assuming it worked.
  await expect(page.locator('[data-sent="yes"]')).toBeVisible();

  // And the row is still only an invitation: the send is offered again for that address, because a
  // letter that landed in a spam folder is not rare and nothing in it expires. (Scoped to his row: the
  // fixture already has one member waiting, so "the page has one send button" would be a fixture fact.)
  const samsRow = page.locator("li", { hasText: "sam@example.com" });
  await expect(samsRow.getByRole("button", { name: "Resend email invitation" })).toHaveCount(1);
});

test("a committee seat can be filled, and one person holds one office", async ({ page }) => {
  await page.goto(PEOPLE);

  // The committee is optional, so its card is a disclosure: open it before reading a seat.
  await page.locator("#committee > summary").click();
  const committeeCard = page.locator("#committee");
  await expect(committeeCard).toBeVisible();
  // Five seats, all empty, waiting for the people the roster names.
  await expect(committeeCard.getByLabel("Chairman, who holds it")).toHaveValue("");
  await expect(committeeCard.getByLabel("Treasurer, who holds it")).toHaveValue("");

  const chair = page.getByLabel("Chairman, who holds it");
  const value = await chair.locator("option").nth(1).getAttribute("value");
  expect(value).toBeTruthy();

  await chair.selectOption(value as string);
  await chair.locator("xpath=ancestor::form").getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByLabel("Chairman, who holds it")).toHaveValue(value as string);

  // The same person in the treasurer's seat takes them out of the chair — one person, one office, which is
  // the rule a small committee needs rather than the one it asks for.
  const treasurer = page.getByLabel("Treasurer, who holds it");
  await treasurer.selectOption(value as string);
  await treasurer.locator("xpath=ancestor::form").getByRole("button", { name: "Save", exact: true }).click();

  await expect(page.getByLabel("Treasurer, who holds it")).toHaveValue(value as string);
  await expect(page.getByLabel("Chairman, who holds it")).toHaveValue("");
});

test("somebody can be coopted for a skill, and taken off again", async ({ page }) => {
  await page.goto(PEOPLE);

  // The committee is optional, so its card is a disclosure: open it before reading a seat.
  await page.locator("#committee > summary").click();
  await page.getByLabel("Their name").fill("Sam");
  await page.getByLabel("What for").fill("Sound and lighting");
  await page.getByRole("button", { name: "Coopt them" }).click();

  // On the committee, with what they were brought in for — and in no seat.
  await expect(page.locator("#committee")).toContainText("Sound and lighting");
  await expect(page.getByLabel("Treasurer, who holds it")).toHaveValue("");

  await page.getByRole("button", { name: "Take them off" }).click();
  await expect(page.locator("#committee")).not.toContainText("Sound and lighting");
});

