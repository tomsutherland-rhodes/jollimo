# Handover — for the agent on the cofounder's machine

You are an AI agent working on a computer that is **not** the project owner's. Your job is to get the new Jollimo
prototype building, on a branch, and pushed to a remote — and to stop before anything touches the live site.

Read all of it before running anything. Then work through the phases in order. **Every phase ends with a gate:
you either satisfy the expected output or you stop and report.** Do not proceed past a failed gate by trying
something else; a stuck phase reported honestly is worth more than a working prototype built on a guess.

---

## 0. Rules that override everything else

These are not preferences. Violating any one of them turns a prototype into an incident.

1. **Never push to `main`.** Not a merge, not a commit, not a force. `main` is the live site.
2. **Never force-push anything, anywhere.** If a push is rejected, report it. Do not "fix" it with `--force`.
3. **Never commit a secret.** `.env*` is gitignored. Before every commit run `git status --porcelain` and
   confirm no `.env` file is listed.
4. **Never change the deployment's production settings.** Do not touch Vercel → Settings → Git → Production
   Branch, and do not click "Promote to Production". The owner decides when the domain moves.
5. **Never run database migrations against the live project.** The live schema is deliberately behind the code
   (see §5). Report it; do not repair it.
6. **Never delete or rotate a key you did not create in this session.** One purpose-made key may be created and
   deleted (§4). Everything else is the owner's.
7. **Never invent a secret.** If a value is missing, stop and ask for it. A guessed key hides the real problem
   behind an authentication error two phases later.
8. **Do not touch the branch `archive/app-v1`.** It is the retired application, kept whole on purpose.
9. **Report, do not improvise.** If a command's outcome is not in the "expected" column, stop at that phase.

## 1. What this project is, and where it stands

* **Jollimo** plans events for a small group: days, blocks of time, costs per person, who is in on what, and
  who is looking after it. It is in the middle of a rebuild.
* **`main` = a holding page.** One page, no database, no auth. This is what jollimo.com currently serves.
* **`archive/app-v1` = the retired application**, complete (planning engine, four modules, board, budget, people,
  guests, calendar export, tests, spec). Keep it; do not deploy it.
* **The new prototype** is what you are here to move. It may be a fork, a branch, or a folder that is not yet a
  repository — Phase 2 decides which.

The owner's repository is `git@github.com:tomsutherland-rhodes/jollimo.git`.

## 2. Phase 1 — find out what exists (no changes)

Run these where the new work lives and record every line of output:

```bash
pwd
ls -a
git status -sb 2>&1
git branch -a 2>&1
git remote -v 2>&1
git log --oneline -3 2>&1
node -v; npm -v
```

**Gate 1.** You can state:

* whether there is a git repository here at all;
* the current branch and its tip commit;
* which remote it pushes to;
* the Node version (Next 15 needs **Node 20 or newer**).

If there is no repository, stop and report — the owner's instructions for starting one ("git init, commit,
add the fork remote") depend on which fork exists, and guessing the remote URL is how code ends up in the wrong
account.

## 3. Phase 2 — the branch and the identity

**If the new work is already on a branch:** rename it if it is called anything other than a plain,
unmistakable name.

```bash
git branch -m prototype        # from whatever it was
```

**If it is a detached HEAD or on `main`:** make a branch before writing anything.

```bash
git switch -c prototype
```

**Identity.** The commits must not be authored as the machine's owner by accident. Set the repository-local
identity to the person doing the work, or to a name that says what it is:

```bash
git config user.name  "Tom Sutherland-Rhodes"
git config user.email "tom.sutherland.rhodes@gmail.com"
```

If the repository is a **fork** pushed on the cofounder's own account, leave their identity alone and say so in
the report — mixed authorship in one history is worse than either.

**Gate 2.** `git status -sb` shows a branch called `prototype`, and `git config user.email` is what you intend
it to be.

## 4. Phase 3 — build it before anybody sees it

```bash
npm ci || npm install
npm run build
```

**Gate 3.** `npm run build` exits 0.

If it fails, **stop and report the first error line**, with the file and line number. Do not attempt a fix that
changes application behaviour. You may fix only: a missing dependency (`npm install <pkg>` when the error is a
module resolution), or a Node-version complaint (report it — do not upgrade the machine's Node).

**Two traps this project has already hit:**

* **A byte-order mark in `vercel.json` fails the deployment before the build starts**, with `Couldn't parse JSON
  file`. It cannot happen locally, because `next build` never reads that file. Check it now:

  ```bash
  head -c 3 vercel.json | od -An -tx1     # must NOT be  ef bb bf
  ```

  If it is, rewrite the file without a BOM (`printf` it, or have an editor save as UTF-8 without BOM) and
  rebuild.

* **Never run `npm run build` while a dev server is running in the same directory.** Both write `.next/`, and the
  failure looks like a source error. Stop the dev server first.

## 5. Phase 4 — environment, without borrowing the owner's keys

The prototype will not render without its environment. Three rules:

1. **Create, do not copy.** A new Supabase **secret** key for this session, named `prototype-cofounder`
   (Supabase → project → Settings → API Keys). It is deleted in Phase 7.
2. **Server-only.** The secret key must never reach client code or a `NEXT_PUBLIC_` variable. The publishable key
   (`sb_publishable_…`) is the one that may.
3. **`.env.local` never leaves the machine** and is never committed. Confirm `.env*` is in `.gitignore` before
   you trust that.

Write the file, then **report the names of the variables you set and nothing about their values**:

```bash
cp .env.example .env.local 2>/dev/null || touch .env.local
grep -o '^[A-Z_]*=' .env.local | tr -d '='
```

Known facts about this project's mail, so you do not misdiagnose a 422:

* The key may be named **`MAIL_API_KEY` or `RESEND_API_KEY`**; the app reads either.
* `MAIL_FROM` must be an address on a **domain verified by the provider**, or every send is refused with a 422.
* With no key configured, invitations fail as `not-configured` — that is a configuration state, not a bug.

**Gate 4.** `npm run dev` serves the app, and the names you report match the branch's own `.env.example` (or the
owner has confirmed the list).

## 6. Phase 5 — push the branch

```bash
git push -u origin prototype        # if origin is the owner's repo and you have access
git push -u fork prototype          # if you are working through a fork
```

**Gate 5.** The push succeeds and `git status -sb` shows the branch tracked, ahead by 0.

If it is **rejected**, stop. Do not force. Report the exact rejection: no access, non-fast-forward, protected
branch.

## 7. Phase 6 — let the preview exist, and stop there

Vercel makes a preview deployment for any branch that is not `main`; there is nothing to configure. What you
may do:

* **Find** the preview URL: Vercel → project → Deployments → the row whose branch is `prototype`.
* **Add environment variables for Preview** if the preview is missing them (Settings → Environment Variables,
  tick **Preview**), then redeploy the branch — environment is baked at build time, so an existing deployment
  keeps the old values.
* **Turn on Deployment Protection** (Settings → Deployment Protection → Vercel Authentication) if previews are
  public and should not be.

What you must not do: promote, change the production branch, or otherwise point jollimo.com at this.

**Gate 6.** You have a preview URL, and jollimo.com still serves the holding page.

## 8. Phase 7 — report, and clean up

Report to the owner in this shape, filled in, nothing omitted:

```text
REPO        <remote url>            <fork or owner's repo>
BRANCH      prototype
TIP         <short sha> <subject>
IDENTITY    <user.name> <user.email>
NODE        <version>
BUILD       pass | fail — <first error line if fail>
ENV NAMES   <comma-separated variable names, no values>
VERCEL.JSON <no BOM | BOM found and fixed>
PUSH        ok | refused — <reason>
PREVIEW     <url> | none
LIVE        jollimo.com serving the holding page: yes
REFUSED     <anything you were asked to do and did not, and why>
```

Then clean up, and say that you did:

1. Supabase → Settings → API Keys → **delete `prototype-cofounder`**.
2. If a throwaway SSH key was added for this session → GitHub → Settings → SSH and GPG keys → delete it.
3. If the owner signed in to Vercel on this machine → Account → Sessions → revoke.
4. `rm .env.local` on this machine.
5. Leave the branch, the commits and the preview deployment. They cost nothing.

## 9. Things you will see that are expected, not broken

| Symptom | What it is |
|---|---|
| Schema warnings about missing `rev`, `seated`, `ticketed`, `pass_fee_on`, `paid_at`, `fee_*` | Migrations 0035–0037 were never applied to the live database. Deliberate. Report, do not fix |
| Invitations say *"mail is not set up on this deployment"* | No mail key configured. Configuration state, not a bug |
| A `422` from the mail provider | `MAIL_FROM`'s domain is not verified with the provider |
| Sign-in email fails with `over_email_send_rate_limit` | Supabase's built-in SMTP has a handful of sends per hour for the whole project |
| `/events?notyours=<id>` appears in a URL | The plan is not on the signed-in account — the notice is intentional |
| A giant red deploy log about `vercel.json` | A byte-order mark. See Phase 3 |
| A browser test or unit test suite fails to start | Those suites live on `archive/app-v1`, not on `main`; they need `JOLLIMO_DEV_LOGIN` and an in-memory store |

## 10. Where the deeper context is

* `SPEC.md` — what the product is and the rules it will not break. Read it before changing behaviour.
* `SWITCHOVER.md` — the same switchover for a human: the two shapes, promotion, rollback.
* `KEYS.md` — every credential, where it lives, and the order to revoke things in.
* `README.md` — the current state of the repository, and how to restore the retired app.

If this document and the code disagree, the code is right and this document is out of date: say so in the
report rather than acting on the document.
