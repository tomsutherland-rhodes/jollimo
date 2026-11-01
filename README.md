# Jollimo

**A holding page.** The planning app this repository used to serve is retired while its replacement is built:
the whole site is one page that says so, and it is served at every address.

| | |
|---|---|
| Live | https://jollimo.com |
| What it is now | One page — `src/app/page.tsx` — plus a catch-all that shows it everywhere |
| What it runs on | Next.js 15, React 19, two fonts, no database, no auth, no mail |
| Deployed | Vercel, from `main` |

## Moving to another machine

Three documents, for three readers:

| Read | If you are |
|---|---|
| [`HANDOVER — for the agent on the cofounder's machine.md`](<HANDOVER — for the agent on the cofounder's machine.md>) | an AI agent executing the switchover: numbered phases, a gate at the end of each, nine rules to refuse |
| [`SWITCHOVER.md`](SWITCHOVER.md) | a person doing it: the two shapes, the preview route, promotion, rollback |
| [`KEYS.md`](KEYS.md) | whoever needs the credentials: what exists, why to reissue rather than copy, and the order to revoke in |

## The old app is not lost

Everything that was Jollimo — the planning engine, the four modules, the board, the budget, the people page,
press links, calendar export, the spec, the tests — is kept at:

```
branch  archive/app-v1
tag     archive/app-v1
```

To get it back in front of you:

```bash
git switch archive/app-v1      # a checkout of the app, exactly as it was
# or, to bring it back as the site:
git switch main
git checkout archive/app-v1 -- .
```

The branch is on GitHub, so it survives this repository being recreated around a new fork. If the new fork
replaces this repo wholesale, add the old history first:

```bash
git remote add archives git@github.com:tomsutherland-rhodes/jollimo.git
git fetch archives archive/app-v1
```

## What is still here on purpose

* `SPEC.md` — the specification of the retired app. It is the clearest description of what Jollimo is for,
  and the new build should either follow it or say why not.
* `public/` — the icons, kept because they are the brand and the holding page references one.
* `src/app/api/version` — says which commit and deployment is live. It is how a deploy is verified from
  outside without a dashboard.

## Working on it

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # what Vercel runs
```

There is no test suite here by design: one static page is verified by looking at it and by `/api/version`.
When the new fork lands, it brings its own tests, and the old suite is on the archive branch to borrow from.
