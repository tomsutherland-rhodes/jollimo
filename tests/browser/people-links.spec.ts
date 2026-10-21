import { expect, test } from "@playwright/test";
import { PEOPLE, reset } from "./board";

// TWO LINKS, FOR TWO DIFFERENT PEOPLE.
//
// The People page offered one link per person and called it "their link": a signed /you address that opens
// one page with that person's own answers. For somebody who is coming along that is exactly right — no
// account, no plan, just "are you in".
//
// For a CO-ORGANISER it is a dead end. That page asks about blocks, and a planner is on no blocks, so it
// says "nothing waiting on you" and offers nothing else; what they needed was the join link, which was on
// the Planners card further down the page and labelled for a different purpose. Reported as "Sage's join
// link doesn't work", and it was the right page for the wrong person.

test.beforeEach(async ({ page }) => {
  await reset(page);
});

test("a planner's row offers the link that opens the plan", async ({ page }) => {
  await page.goto(PEOPLE);

  // The reported shape: somebody on the roster whose address is also on the event. The fixture's Sage has
  // no address, so it is put there the way an organiser does it — type it on her row and save.
  await page.getByLabel("Person 1, email").fill("sage@jollimo.test");
  await page.getByRole("button", { name: "Save who is coming" }).click();
  await page.waitForLoadState("load");

  const plannerLink = page.locator('[data-planner-link="sage@jollimo.test"]');
  await expect(plannerLink).toHaveCount(1);

  await plannerLink.locator("summary").click();
  const code = plannerLink.locator("code");
  await expect(code).toContainText("/login?next=");
  await expect(code).toContainText("for=sage%40jollimo.test");
  // And it says what it does, in the words of what the person is.
  await expect(plannerLink).toContainText("opens the whole plan");
});

test("somebody who is only coming along still gets the answer link, and not a planner's", async ({ page }) => {
  await page.goto(PEOPLE);

  // Tom is on the roster and not on the event, so the answer link is the right one — and there is no
  // planner link for his address, because a join link to an address nobody added would only explain that
  // it failed.
  const answer = page.locator('[data-person="Tom"]');
  await expect(answer).toHaveCount(1);
  await expect(answer.locator("summary")).toHaveText(/Their answer link — Tom/);
  await expect(page.locator('[data-planner-link="board@jollimo.test"]')).toHaveCount(0);
});

test("each link names the person it is for", async ({ page }) => {
  // The failure this label exists for: copying the row above. Every row offers a link, and the person who
  // receives the wrong one is the one who finds out.
  await page.goto(PEOPLE);
  for (const name of ["Tom", "Sage", "Ada"]) {
    const row = page.locator(`[data-person="${name}"]`);
    await expect(row.locator("summary")).toContainText(name);
  }
});
