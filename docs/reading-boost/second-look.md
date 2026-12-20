# Second look

A missed Reading Boost prompt can come back once, quietly, after the run is complete.

## What the reader sees

- Wrong line selections are recorded by stage in the run state (`missedStages`).
- At the reflection, if any prompt was missed, a small **A second look** block offers another try. It says how many prompts are waiting and uses no score or grade language.
- **Second look →** clears that stage's found line and reopens its prompt. Other missed stages are cleared too, so the normal Next flow visits each without a separate quiz mode.
- A correct retry removes the offer. Missing it again leaves the offer in place for one more attempt.
- **Read again** still resets the whole run.

The offer survives reload. The replay does not create a new game-session submission; the existing submitted flag stays set.

## Evidence

![Reading Boost reflection with a Second look offer](../second-look-reflection.png)

![Second look replaying a missed prompt](../second-look-playing.png)

![Second look on a phone](../second-look-mobile.png)

Local Playwright and the live QA flow both cover:

1. pick a wrong line on the first prompt;
2. finish the run;
3. see **A second look** and the one-prompt wording;
4. reload and still see the offer;
5. start the replay: the prompt returns, the missed target is un-found, the old miss clears;
6. miss it again, finish, and still see the offer;
7. take the Second look cleanly: the offer disappears, all lines are found, no page errors.

Full live QA passed: **38/38 games**, direct-unit deep link, Second look, phone, reduced motion and site glow. Unit suite: **114/114**.
