# Switching the work to another machine

For prototyping the new deployment on somebody else's computer and pushing from there. Read this once, then
follow section 3 in order — it is written to be run top to bottom on that machine.

The one decision that matters before anything else: **does jollimo.com change today?** My advice is no. Keep
the holding page live on `main` and prototype on a **preview deployment** (Vercel gives every branch its own
URL). Swap the domain when the new thing is signed off, not before. Everything below is written that way, with
the swap in section 7 for when you want it.

---

## 1. What we know about the current state

| | |
|---|---|
| Repo | `git@github.com:tomsutherland-rhodes/jollimo.git` |
| `main` | The holding page. **This is what jollimo.com serves.** |
| `archive/app-v1` | The retired app, whole, as built |
| The new branch | **Not on this remote.** It exists on the cofounder's side — see 3.1 |
| A stray local branch, `surgery` | An abandoned 8 October experiment: 114 commits behind, tip `707a2f5`. Not the new work. Ignore it, or delete it |

## 2. The two shapes this can take

Pick one before touching git. They differ in whose credentials end up on whose machine.

**Shape A — fork (recommended for somebody else's machine).** The cofounder forks the repo, the new work lives
in the fork, and a pull request brings it back to `tomsutherland-rhodes/jollimo`. Nothing of yours is on their
computer and nothing of theirs is on your account.

**Shape B — your account on their machine.** You add a *throwaway* SSH key to your GitHub account, cloned on
their machine, commits authored as you. Simpler, and it means a key of yours lives on a computer you do not
control — so it must be deleted from GitHub the moment the session is over (section 8).

Either is fine for a prototype. Shape A costs one extra step and no cleanup risk.

## 3. On the cofounder's machine, in order

### 3.1 Find out what actually exists there

Run these in the directory that holds the new work and keep the output — it decides everything after:

```bash
git status -sb          # branch, and how far it is from its remote
git branch -a           # local and remote branches
git remote -v           # which repo it pushes to
git log --oneline -3    # what the tip is
node -v && npm -v       # needs Node 20+ for Next 15
```

**If there is no repository yet** (a folder of files, no `.git`), say so and we start it properly:

```bash
cd path/to/new/work
git init -b prototype
git add -A
git commit -m "The new prototype, as it stands"
git remote add origin git@github.com:<cofounder-or-you>/jollimo.git   # the fork from Shape A
git push -u origin prototype
```

If it is already a clone of the Jollimo repo with the new work on a branch, skip to 3.3.

### 3.2 Get the repository (if the work is not in a repo)

```bash
git clone git@github.com:tomsutherland-rhodes/jollimo.git
cd jollimo
git remote add fork git@github.com:<cofounder>/jollimo.git   # Shape A only
```

For Shape B, add the throwaway key first and confirm it with `ssh -T git@github.com`.

### 3.3 Put the new work on a branch with an honest name

```bash
git switch -c prototype        # or rename whatever it is called:
                                # git branch -m prototype
```

The name matters for one reason: Vercel shows it in the deployment list, and a branch called `prototype`
cannot be mistaken for `main`.

### 3.4 Set the commit identity — do not commit as your cofounder

Their machine, their global git config. Set this repository's identity to yours so the history says who wrote
it:

```bash
git config user.name  "Tom Sutherland-Rhodes"
git config user.email "tom.sutherland.rhodes@gmail.com"
```

For Shape A where the cofounder pushes on their own account, leave their identity and say so in the PR — mixing
the two in one history is worse than either.

### 3.5 Get it building before it goes anywhere

```bash
npm ci || npm install
npm run build
npm run dev        # http://localhost:3000
```

A prototype that has never been built will not deploy, and Vercel will fail on the same line your machine
fails on. Fix that here, not in a deployment log.

### 3.6 Environment, without lending your keys to their machine

The new app will not render without its environment. Two rules:

* **Never a production secret on a machine you do not own.** Create a **new** Supabase secret key for this
  session, named `prototype-cofounder`, and delete it in section 8.
* **`.env.local` stays local.** It is gitignored here (`.env*`); check with `git status` before every commit
  that it is not staged.

```bash
cp .env.example .env.local     # if the branch has one; fill in from the dashboard
```

### 3.7 Push

```bash
git push -u origin prototype        # Shape B
git push -u fork prototype          # Shape A
```

## 4. The preview deployment

Vercel deploys every branch that is not `main` as a **preview** automatically — nothing to configure. To find
the URL: Vercel → the project → **Deployments** → the row whose branch is `prototype`. It looks like
`jollimo-git-prototype-<team>.vercel.app`.

If the preview needs its own environment (it will, if the new app talks to Supabase or mail):

1. Vercel → project → **Settings → Environment Variables**
2. Add each key with **Preview** ticked (and **Development** if you use `vercel dev`)
3. Redeploy the branch — environment is baked at build time, so an existing deployment keeps the old values

Protect the preview so it is not a public door: **Settings → Deployment Protection → Vercel Authentication**
(covers previews, leaves production public).

## 5. Working from two machines without fighting

* `git pull --rebase` before starting; the holding page and the prototype will not conflict, but two people in
  one branch will.
* Push small and often; a preview URL per push is the cheapest way to show somebody a change.
* Never `git push --force` a branch somebody else is on, and never at all to `main`.

## 6. Where the two histories meet

Shape A: open a pull request from `fork:prototype` into `tomsutherland-rhodes/jollimo:main`. Merge it when the
prototype is signed off — that merge *is* the switchover, and the preview URL already proved it works.

Shape B: the same thing from `origin/prototype` into `main`, locally or on GitHub.

## 7. Swapping jollimo.com onto the new app

Three ways, in order of how reversible they are:

| Way | How | Undo |
|---|---|---|
| **Promote a deployment** | Vercel → Deployments → the preview → **⋯ → Promote to Production** | Redeploy the previous one, or Instant Rollback |
| **Merge to `main`** | The PR from section 6 | `git revert` the merge, or Instant Rollback |
| **Move the production branch** | Settings → Git → Production Branch → `prototype` | Point it back at `main` |

The promotion route is the one to use: it puts a deployment you have already clicked through in front of the
domain, and it does not touch git history.

**Before you swap**, check the five things that bit this project already:

1. Every page renders with the scripts off, or at least does not white-screen.
2. `/api/version` (if the new app has one) reports the commit you think is live.
3. A sign-in works end to end — mail configured, sender verified.
4. The database is the one you meant: `check:schema` against the live project.
5. Old links land somewhere sensible — `/e/<id>`, `/you/<token>` — rather than a 404.

## 8. Closing the session (do not skip)

1. **Supabase** → Settings → API Keys → delete the `prototype-cofounder` key.
2. **GitHub** (Shape B) → Settings → SSH and GPG keys → delete the throwaway key.
3. **Vercel** → Account → Sessions → revoke the cofounder's machine if you signed in there.
4. Delete `.env.local` on their machine.
5. Leave the branch and the PR. History is cheap; credentials are not.

## 9. If jollimo.com ever needs to be the holding page again

```bash
git switch main
git log --oneline -1        # should be eacc709 or later, "Say where the keys are…"
```

Vercel → Deployments → the newest deployment built from `main` → **⋯ → Promote to Production**. That is the
whole rollback, and it works even if git is in a mess.
