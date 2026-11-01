# Keys, and how to work from a second machine

Written for the handover of the Jollimo project to another computer. **No secret belongs in this file** — it
says where each one lives and how to get it onto the new machine, never what it is.

The short version: **do not copy keys. Issue new ones per machine and revoke the old ones.** Every service here
lets you hold several keys at once, and a key that only exists on the machine you are retiring is a key you
should have already revoked.

---

## 1. What this project actually needs

The site currently serves a holding page and needs **no credentials at all**. The list below is what the
archived app — `archive/app-v1` — needs to run, and what the next version will need again.

| Credential | Where it lives now | Secret? | Can it be reissued? | How the new machine gets it |
|---|---|---|---|---|
| **GitHub access** | SSH key `~/.ssh/id_ed25519` on this machine | Yes (private key) | Yes, per machine | Generate a **new** key on the new machine, add the `.pub` to GitHub → Settings → SSH and GPG keys |
| **Supabase URL** | `.env.local`, Vercel | No | — | Dashboard → project → **Connect**, or copy from `.env.local` |
| **Supabase publishable key** (`sb_publishable_…`) | `.env.local`, Vercel | No (safe to ship) | Yes | Same place |
| **Supabase secret key** (`sb_secret_…`) | `.env.local` **only** | **YES — bypasses RLS** | Yes, many at once | Dashboard → **Settings → API Keys → create secret key**, named for the machine |
| **Resend sending key** | Vercel env only | Yes | Yes | Resend → API Keys → create a new sending key |
| **Vercel access** | browser session on this machine | No key held | — | Log in on the new machine (or `npx vercel login`) |
| `SEED_EMAIL`, `JOLLIMO_COMP_CODES` | `.env.local` | No | — | Not secrets; copy or ignore |

`NEXT_PUBLIC_APP_URL` is in `.env.local` as `http://localhost:3000` — a setting, not a credential.

## 2. The recommended path: reissue, don't transfer

1. **GitHub.** On the new machine:

   ```powershell
   ssh-keygen -t ed25519 -C "new machine"      # ENTER for the default path
   Get-Content ~/.ssh/id_ed25519.pub | Set-Clipboard
   ```

   Paste it into GitHub → Settings → SSH and GPG keys → New SSH key. Then:

   ```powershell
   git clone git@github.com:tomsutherland-rhodes/jollimo.git
   cd jollimo
   npm install
   ```

   That is the whole of the code. The archive of the old app comes with it (`git switch archive/app-v1`).

2. **Supabase secret key.** Dashboard → project → **Settings → API Keys → Create new secret key**, name it after
   the machine (`laptop`, `desktop`). Copy it once — the dashboard will not show it again — into the new
   machine's `.env.local`. Keys are independent: revoking one does not break the other.

3. **Resend.** API Keys → Create → *Sending access*, restricted to the domain. Put it in Vercel as
   `RESEND_API_KEY` (or `MAIL_API_KEY`; the app reads either) — and in `.env.local` only if you want to send from
   the new machine.

4. **Vercel.** No key needed to deploy: the Git integration deploys from `main`. For CLI work, `npx vercel login`
   on the new machine.

5. **Vercel env vars** are per project, not per machine — nothing to move unless you are recreating the project.

## 3. If you must move the existing values instead

Only the Supabase secret key is worth moving, and only if you cannot create another. Pick a channel that does
not keep a copy:

* **A password manager's share link** (1Password/Bitwarden) with an expiry — the right answer.
* **A local encrypted archive**, sent over something you already trust:

  ```powershell
  # on this machine
  7z a -p -mhe=on secrets.7z .env.local
  ```

  The passphrase goes over a different channel from the file (one in the chat, one by voice). Never email it,
  never put it in WeChat, Drive or Notion.

What is *not* acceptable: email, chat, a screenshot, a PDF of the file, a shared drive folder, or committing
`.env.local` (which `.gitignore` already blocks: `.env*`).

## 4. When the old machine stops being yours

In this order, because each step removes a way in:

1. **Supabase** → Settings → API Keys → delete the secret key this machine used.
2. **Resend** → API Keys → delete the key this machine used (it is on Vercel, so this means rotating it there
   too).
3. **GitHub** → Settings → SSH and GPG keys → remove this machine's key.
4. **Vercel** → Account → Sessions → revoke this machine's session.
5. **Supabase/Vercel dashboards** → sign out, and change the account password if the browser saved it.
6. Delete `.env.local` here — `Remove-Item .env.local` — after step 1, so the deletion is not the only thing
   standing between somebody and the data.

## 5. Verifying a new machine

```powershell
ssh -T git@github.com                 # "Hi tomsutherland-rhodes! You've successfully authenticated"
git clone git@github.com:tomsutherland-rhodes/jollimo.git
cd jollimo; npm install; npm run build

# The archived app, with the Supabase keys in place:
git switch archive/app-v1
npm install
npm run check:schema                  # names any migration the live database is missing
npm run dev                           # http://localhost:3000
```

If `check:schema` reports missing columns, the database is behind the code — that is the state the old app was
retired in (migrations 0035–0037 were never applied).

## 6. Everything else on a machine

For any other project, the credentials worth knowing about are in these places and nowhere else:

| What | Where |
|---|---|
| SSH keys | `~/.ssh/` — per machine, never copied |
| Repo secrets | `.env*` files, gitignored — reissue per machine |
| `git` identity | `~/.gitconfig` (name and email only, no secret) |
| CLI logins (Vercel, GitHub, Supabase) | browser sessions and token files under `%APPDATA%` / `~`; log in fresh rather than copying |
| Cloud CLIs | `~/.aws/credentials`, `~/.config/gh/hosts.yml`, `~/.netrc` — none of these exist on this machine today |

Nothing else on this machine holds a project secret: the two dev folders have exactly one `.env` file
(Jollimo's), and there are no cloud CLI credential files.
