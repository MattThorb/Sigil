# Sigil setup guide

Follow these steps in order. Allow about 30–40 minutes.

- **Part A** puts the code on your PCs.
- **Part B** puts the app online on Cloudflare, behind a login.
- **Part C** puts the app on your iPhone.
- **Part D** covers editing the app day to day.

---

## Part A — Get the code into VS Code (work PC, then home PC)

You only do this once per PC.

### A1. Install three tools

- **Git for Windows**: https://git-scm.com/download/win. Accept all the defaults.
- **Node.js LTS**: https://nodejs.org. Use the big "LTS" button and accept the defaults.
- **VS Code**: you already have it.

Then close and reopen VS Code so it picks up the new tools.

### A2. Clone the repo

1. In VS Code press **Ctrl+Shift+P**, type **Git: Clone** and press Enter.
2. Paste `https://github.com/MattThorb/Sigil.git` and press Enter.
3. Pick a parent folder, for example `C:\Dev`. Sigil creates `C:\Dev\Sigil` inside it.
4. If GitHub asks you to sign in, sign in in the browser window that appears.
5. Click **Open** when VS Code asks.

> **Important (home PC):** don't put the repo inside a OneDrive, Dropbox or Google Drive synced folder.
> Git *is* your sync: you push from one PC and pull on the other.
> Cloud sync tools and Git both writing to the same `.git` folder is the usual way repos get corrupted.
> Use a normal folder such as `C:\Dev` on both PCs.

### A3. Install the project's packages

1. In VS Code open a terminal: **Terminal → New Terminal** (or press Ctrl+\`).
2. Run:

```
npm install
```

It takes a minute. Warnings are fine.

---

## Part B — Put it online (Cloudflare)

### B1. Create the database

1. Go to https://dash.cloudflare.com and log in.
2. In the left menu click **Storage & databases → D1 SQL database**.
3. Click **Create database**.
4. Name it exactly `sigil-db`, then click **Create**.
5. On the database's page, copy the **Database ID**. It's a long code like `3f9c1a2e-....`.

### B2. Tell the app which database to use

1. In VS Code open the file `wrangler.toml` (it's in the left file list).
2. Find this line:

   ```
   database_id = "PASTE-YOUR-D1-DATABASE-ID-HERE"
   ```

   Replace the placeholder text with your Database ID, keeping the quote marks.
3. Save with **Ctrl+S**.

### B3. Create the tables

In the VS Code terminal, run these two commands, one at a time:

```
npx wrangler login
```

A browser window opens. Click **Allow**.

```
npm run db:migrate:remote
```

Type **y** if it asks to confirm. You should see `0001_init.sql ✅`.

### B4. Push that change to GitHub

1. Click the **Source Control** icon in VS Code's left bar (it looks like a branch).
2. Type the message `Add D1 database ID` in the box.
3. Click **Commit**, then **Sync Changes**.

### B5. Create the Pages site

1. In the Cloudflare dashboard go to **Workers & Pages → Create**.
2. Choose the **Pages** tab, then **Import an existing Git repository**.
   If the screen has changed, look for "Pages" and "Connect to Git".
3. Connect your GitHub account if asked. Give it access to the **Sigil** repo only.
4. Select **Sigil** and click **Begin setup**.
5. Fill in:
   - **Project name:** `sigil`. Your address becomes `sigil.pages.dev`. If that name is taken, Cloudflare gives you something like `sigil-abc.pages.dev`; that's fine, just note it down.
   - **Production branch:** `main`
   - **Framework preset:** `None`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
6. Click **Save and Deploy** and wait about a minute.
7. Note your address, e.g. `https://sigil.pages.dev`.

From now on, every time you push to GitHub the site redeploys automatically.

If you open the site now, the app loads but the top-right dot is red with "Login not set up". That's expected: the API stays locked until you finish B6–B7.

### B6. Add the login (Cloudflare Access)

1. Go to https://one.dash.cloudflare.com (Zero Trust).
   - **First time only:** choose a **team name**, e.g. `mattthor`, and pick the **Free** plan. Cloudflare may ask for a card for the free plan; it isn't charged.
2. Go to **Access → Applications → Add an application → Self-hosted**.
3. Fill in:
   - **Application name:** `Sigil`
   - **Session duration:** `1 month`, so you're rarely asked to log in again.
   - **Public hostname:** enter your Pages address without `https://`, e.g. `sigil.pages.dev`.
   - Click **Add domain** and add a second one: `*.sigil.pages.dev`. This also locks the preview builds.
4. **Policy:**
   - Name: `Just me`
   - Action: **Allow**
   - Include → **Emails** → `mattthor86@gmail.com`
5. **Login methods:** make sure **One-time PIN** is ticked.
6. Click **Save**. If there are several screens, click Next through them and Save on the last one.

### B7. Connect the login to the app

You need two values from Zero Trust:

1. **AUD tag:** go to **Access → Applications**, click **Sigil**, then **Edit** or **Overview**. Copy the **Application Audience (AUD) Tag**, a long hex string.
2. **Team domain:** go to **Settings → Custom pages** (or look at the top of the Zero Trust dashboard). It looks like `mattthor.cloudflareaccess.com`.

Then in VS Code open `wrangler.toml` and fill them in:

```
ACCESS_TEAM_DOMAIN = "mattthor.cloudflareaccess.com"
ACCESS_AUD = "paste-the-long-aud-tag-here"
```

Save, then **Commit** with the message `Add Access settings` and **Sync Changes**. Wait a minute for the redeploy.

### B8. Test it on your PC

1. Open your Sigil address in a browser.
2. You should see a Cloudflare login page. Enter your email, then type the code that arrives by email.
3. The app opens. The top-right dot should go **green** within a few seconds, which means it's synced.

---

## Part C — Put it on your iPhone

1. Open **Safari** (it must be Safari) and go to your Sigil address.
2. Log in with the email code.
3. Tap the **Share** button (the square with the arrow), then **Add to Home Screen**, then **Add**.
4. Open Sigil from the new home-screen icon.
   It may ask for the email code once more, because the home-screen app keeps its own login, separate from Safari.

The app works offline and syncs when you're back online.

When you add a place, iOS asks for location permission once. This is only used to rank nearby suggestions.

---

## Part D — Day to day

### Editing on two PCs

Before you start:

- **Source Control → … → Pull** (or click **Sync Changes**).

When you're done:

1. Type a message.
2. Click **Commit**, then **Sync Changes**.

Cloudflare redeploys automatically after each push. Your phone picks up the new version the next time you open the app; close and reopen it if needed.

### Running it locally (optional)

Do this to try changes before pushing. You only need the first step once per PC.

1. Create a file named `.dev.vars` in the project folder containing this single line:

   ```
   DEV_BYPASS=1
   ```

   This skips the login on your own PC only. It's never uploaded, because it's in `.gitignore`.
2. Run:

```
npm run db:migrate:local
npm run cf:dev
```

3. Open http://localhost:8788.

The local copy uses its own test database, so it never touches your real data.

### Where to tweak things

| What | File |
|---|---|
| XP numbers, levels, bonuses | `src/xp.ts` |
| Keystone tiers and their XP | `src/types.ts` (`TIERS`) |
| Starter areas | `src/db.ts` (`DEFAULT_AREAS`) |
| Colours and animations | `src/styles.css` |
| Web (tree) layout | `src/components/WebView.tsx` |

### Sync dot colours

| Colour | Meaning |
|---|---|
| Green | Synced |
| Gold (pulsing) | Syncing now |
| Grey | Offline. Changes are saved on the device and sync later. |
| Red | Tap it. Usually your login expired; reloading fixes it. |
