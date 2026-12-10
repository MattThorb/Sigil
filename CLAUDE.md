# CLAUDE.md — Sigil

Context for Claude Code. Read this first in every session.

## What Sigil is
Matt's personal, gamified task tracker, styled after the Path of Exile passive skill tree (dark, gold/bronze, glowing green when done).
It is single-user. Matt uses it mainly as a home-screen web app (PWA) on his iPhone, plus desktop browsers.

Goals: motivate finishing tasks, organise what's outstanding, reward productivity with XP, and visualise self-improvement.

## How Matt works (important)
- His coding ability is limited. When giving instructions, be **very specific**: exact file, exact place, exact commands. Assume Windows **Command Prompt** inside VS Code.
- He develops on two PCs (work + home), each with its own clone. Git is the only sync: **pull before starting, push when done**.
  The work PC clone is at `C:\Users\mjt\Desktop\Projects\Sigil`.
- He pushes to GitHub himself. Pushing to `main` auto-deploys to Cloudflare.
- Ask before big redesigns. Prefer subtle, smooth animation over flashy effects.
- Spelling: British English in UI copy. Currency: GBP (£). Weeks start on **Monday**.

## Live setup
| Thing | Value |
|---|---|
| GitHub | `MattThorb/Sigil` (private). Use the **MattThorb** account, not `mattthorburn`. |
| Hosting | Cloudflare **Pages** project `sigil`, live at https://sigil-cqw.pages.dev |
| Database | Cloudflare D1 `sigil-db`, binding `DB` (ID is in `wrangler.toml`) |
| Login | Cloudflare Access (Zero Trust team `hidden-cell-603e`). Self-hosted app covers `sigil-cqw.pages.dev` and `*.sigil-cqw.pages.dev`. Policy "Just me" allows `mattthor86@gmail.com` via One-time PIN. |
| Config | `wrangler.toml` is the source of truth for bindings and vars (`ALLOWED_EMAIL`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`). The dashboard shows them read-only. |

## Stack
- **Front end:** Vite 7, React 18, TypeScript.
- **Local data and offline:** Dexie (IndexedDB) plus vite-plugin-pwa 1.1 (Workbox service worker).
- **Tree view:** d3-zoom and d3-selection for pan and pinch on the SVG web.
- **Font:** Cinzel via @fontsource. Icons are hand-made SVG paths in `src/components/Icon.tsx`.
- **Back end:** Cloudflare Pages Functions in `functions/api/` and D1 (SQLite).

## Architecture
- **Offline-first.** The UI only reads and writes IndexedDB (`src/db.ts`). `src/sync.ts` syncs in the background on start-up, when going back online, 2s after a change, when the app becomes visible, and every 60s.
- **Sync protocol:** `POST /api/sync` with `{ lastRev, records[], events[] }`.
  - The server reserves a block of revision numbers from `meta.rev` and upserts records.
  - **Conflicts:** last-write-wins per record on `updatedAt`.
  - **Events:** insert-or-ignore, since they're append-only.
  - The server returns everything with `rev > lastRev`, paged with `hasMore`.
- **D1 tables** (`migrations/0001_init.sql`):
  - `records(id, type, data JSON, updated_at, deleted, rev)`, with type `task` / `area` / `setting` / `meal` / `food`
  - `events(id, task_id, type, at, xp, data, rev)`
  - `meta(k, v)`
- **History and XP live in events.** Total XP is the sum of `events.xp`. Undo actions write a negative-XP event; nothing is ever edited or removed.
- **Deletes are soft** (`deleted: true`).
- **Seeds:** default areas and three starter Keystones use fixed IDs and `updatedAt = 1`, so two devices seeding at once can't create duplicates.
- **Auth:** `functions/api/_middleware.ts` verifies the Cloudflare Access JWT (signature against team certs, AUD, issuer, expiry, email). It returns 503 if the Access vars are missing. `DEV_BYPASS=1` in `.dev.vars` skips the check, for local development only.
- **Shared server code** lives in `server/`. Never put helpers as `_file.ts` inside `functions/`: Pages treats every file there as a route.
- **Place autocomplete:** `GET /api/places` proxies Photon (komoot, OpenStreetMap, no API key). The client sends GPS when permission is granted.

## Data model (`src/types.ts`)
**Task fields:**
- **Basics:** title, notes, link
- **Filing:** `category` (null means the Inbox), areaId, tags[]
- **Planning:** cost (£), estMinutes, dueDate, importance 1–4
- **Place:** location `{name, detail, lat, lon}`
- **Keystone:** `keystone` tier (bucket list), plus `completionNote` (the "memory" written when it's done)
- **Recurring:** `recurrence {period: day|week|month, target}`
- **Progress:** subtasks[], status, completedAt
- **Timer:** timeSpentMs, timerStartedAt
- **Sync bookkeeping:** createdAt, updatedAt, deleted, dirty

**Categories:** `need_do`, `want_do`, `need_buy`, `want_buy`.

**Starter areas:** Health, Fitness, Home, Career, Finance, Travel, Social, Entertainment, Learning, Tech. They're shared across all four categories.

## Game rules (agreed with Matt; keep XP numbers small)
Normal tasks are worth roughly 5–15 XP. The formula lives in `src/xp.ts`:

```
XP = (2 + min(est, 240)/10) × importance × (1 + waiting + combo + streak) + purchase bonus
```

| Part | Value |
|---|---|
| Importance | ×1 / ×1.25 / ×1.5 / ×2 |
| Waiting | +5% per week open, up to +50% |
| Combo | +10% per completion in the last 60 min, up to +50% |
| Streak | Recurring tasks: +10% per consecutive period, up to +50% |
| Purchase bonus | `need_buy` only: +1 per £25, up to +3 |
| Subtask | +1 XP |
| Last subtask ticked | Auto-completes the task |

**Keystone tiers** (`TIERS` in `src/types.ts`):

| Tier | XP |
|---|---|
| Common | 25 |
| Rare | 50 |
| Epic | 100 |
| Legendary | 175 |
| Mythic | 300 |

**Levels:** going from L to L+1 needs `50 + 25×(L−1)` XP.

**Positive only:** no penalties or decay. "Needs attention" flags (overdue, due soon, critical and waiting, high importance and waiting) are reminders only.

**Points and rewards:** real-life rewards are planned but not defined yet. When they're added, spending points must **never** lower XP or level.

## UI map
**Screens** (`src/components/`):
- **Navigation (food first, Dec 2026):** the bottom nav is Today, Progress, +, Scan, More, and Today is the landing screen. + logs food (on task screens it opens quick capture instead). Scan opens the meal sheet with the barcode scanner already open (`MealSheet` `startScan`; closing it without a scan closes the sheet). Task screens (Web, List, Inbox, Task stats) are reached from More → Tasks; on them the top bar shows a back button, the level/XP bar and the Inbox. The theme stays dark and gold, a little brighter: `--gold-hi`, plus `--c-prot`, `--c-carb`, `--c-fat` and `--c-water`.
- `WebView`: the radial tree.
  - Quadrants: need_do top-right, want_do bottom-right, want_buy bottom-left, need_buy top-left.
  - Structure: centre (name, level, XP ring), segment ring, area hubs, tasks in rings, Keystones on the outer rim.
  - Done tasks show for 14 days, with a toggle to show all.
- `ListView`: search, category/area filters, attention items first, Keystones last.
- `InboxView` (More → Tasks → Inbox, or the tray icon in the top bar on task screens): the holding area for uncategorised quick captures. Each item shows a suggested category and area with Accept (and "Accept all"). Suggestions come from `src/suggest.ts`: a built-in UK word list plus learning from Matt's filed tasks. Offline, computed live, nothing stored.
- `CaptureSheet`: quick capture with shortcuts.
- `TaskSheet`: full editor with a sticky header and close button, swipe-down to close, history, timer, subtasks.
- `FoodView` (Today): the date and Mon–Sun day strip (swipe or the arrows for other weeks), a calories-left hero ring, protein/carbs/fat ring tiles, sugar and salt limit bars, the `NutrientWheel` card (12 segments from `src/food/wheel.ts`, green with a dot when hit; the centre shows targets hit; tap a segment for details), water and vitamin tiles, then one card per meal slot (round + button, meals, usual-meal chips), tips, Claude's notes and All nutrients. Logged meals show only their name (a usual meal's name, from `meal.name` or a matching preset, else the typed text with each food capitalised) and calories; tap to expand the items, notes and an Edit button. If the app is reopened on a new day while showing "today", it moves to the new day. A picked past day only sticks for 30 minutes (`STALE_DAY_MS` in `App.tsx`): after that, reopening the app or tapping + / Scan goes back to today. While a past day is shown, an amber bar says "Food you add now goes on …" with "Back to today", and the meal sheet shows which day the meal goes on (amber, with "Change to today", when it isn't today).
- `ProgressView`: week arrows, `FoodWeek` (wheel of the average logged day, a Mon–Sun strip of mini wheels, "on track / low on most days"), then `FoodStats` (streaks, a 4-week targets calendar, average day, trends via `TrendChart` over 28 days with a 7-day average line and dashed target, and alcohol units per week).
- `MoreView`: an expandable Tasks card (level, Skill web, List, Inbox, Task stats, Quick task; open state kept in localStorage), Diet settings, Add a food from a label, sync status and the data credits.
- `NutrientGuide`: the ⓘ in the top-right of the Day and Week wheel cards (or "More about …" under a tapped segment) opens a sheet listing every nutrient with its amount, a status ("Target hit", "Under limit", "Quite high" above the NHS daily safe level) and, when tapped, what it does, too little, too much and sources. The text lives in `src/food/guide.ts`.
- `MealSheet`, `FoodPicker`, `CustomFoodSheet`, `DietSettings`: log a meal, pick a food, add a food from a packet label, edit the diet profile.
- `StatsView` (Task stats, under More): level, metrics, 16-week heatmap, Keystones by tier, spend, area editor, CSV export, sync status.

**Quick-capture shortcuts** (`src/parse.ts`):

| Shortcut | Meaning |
|---|---|
| `£12` | Cost |
| `30m`, `1h30m` | Estimate |
| `#tag` | Tag |
| `@area` | Area |
| `!nd` `!wd` `!nb` `!wb` | Category |
| `*1`–`*4` | Importance |
| `^today`, `^fri`, `^YYYY-MM-DD` | Due date |

## Diet tracker (`src/food/`)
- **Matt's profile and preferences** are the `dietProfile` setting (defaults in `src/food/nutrients.ts`): 25, 180 cm, 70 kg, light activity, maintain weight. He avoids spicy food, seafood, heavy garlic and onion, and lactose (a little cheese is fine, and he drinks Alpro Soya). He is mildly gluten intolerant, so about 4 meals with gluten a week is fine. His water bottle is a 21 oz Hydro Flask (621 ml). Catered work lunches are Mon to Wed: Monday and Tuesday from the canteen, Wednesday ordered in from a restaurant menu (through &Dine).
- **Food data:** CoFID 2021 (McCance and Widdowson, Open Government Licence) in `public/data/cofid-2021.json`, generated by `scripts/build-foods.py` from the official xlsx. It is fetched at runtime and precached. `src/food/catalogue.ts` holds everyday foods with aliases, units and combos, and some have their own label values (Alpro, GF bread, drinks and so on). Custom foods from labels are `food` records.
- **Meals** are `meal` records: `{date, slot, text, items[{foodId, name, grams, per100?}], review}`. The typed text is parsed offline by `src/food/parse.ts`. Totals, targets and advice come from `src/food/analysis.ts`.
- **Usual meals** (presets) are the `savedMeals` setting: `[{id, name, slot, text, items}]`. Save one from the meal sheet ("Save as a usual meal"). They show as one-tap "+ name" buttons under their slot on the Food tab. In Diet settings, tap one to edit it: it opens in `MealSheet` with the `preset` prop (name field, no date or note; Save updates the preset and logs nothing; Delete removes it). Keep preset items free of `per100` for catalogue foods, so label updates carry through.
- **Barcode scanning:** the "Scan" chip on the meal sheet opens `BarcodeScanner` (camera via `@zxing/browser`, loaded only when opened; there's also a box to type the number). `src/food/barcode.ts` checks your foods first (id `bc-<barcode>`), then `GET /api/barcode` (`functions/api/barcode.ts`), which looks the product up in Open Food Facts (no key, cached a week at Cloudflare, generic user agent with no personal details) and returns per-100 values in Sigil's units, liquid or not, a serving, the pack size and gluten/milk flags (allergen tags plus an ingredients check, since tags are often missing). A found product is saved as a `food` record (`source: 'openfoodfacts'`, `barcode`, `pack`) and added as one serving. Not found, no nutrition or offline: the packet-label form opens with the barcode attached, so the next scan finds it. Open Food Facts rarely has vitamins, so scanned foods add little to those spokes. The Open Food Facts mapping lives in `server/off.ts`, shared with `GET /api/foodsearch?q=` (search by name through search.openfoodfacts.org, cached a day; it can't filter by country, so UK barcodes starting 50 are listed first). The food picker's "Search Open Food Facts" button uses it; picking a result fetches the full product through `/api/barcode` (for allergens) and saves it like a scan. The `BarcodeProduct` type exists in both `server/off.ts` and `src/food/barcode.ts` (separate TypeScript projects): keep them in step.
- **Filling gaps in your foods** (`fillMissing` in `src/food/foods.ts`, computed when the index is built, nothing stored): for each custom food missing several vitamins or minerals, the closest CoFID food (brand and label words like "GF" dropped; same liquid/solid; kcal, protein and fat close) supplies the missing ones (`FILL_KEYS`: fibre, omega-3, minerals, vitamins; never energy, macros or salt). The picker shows "vitamins estimated". No convincing match: nothing is filled (M&S GF Choco Pops has none).
- **Food memory** (`src/food/memory.ts`, like the task inbox: computed live from the last 6 months of meals, nothing stored). Words typed before give what that meal ended up with (Matt's fix or Claude's), shown as "as last time": the food(s), and the amount per unit typed ("bowl" of Choco Pops = 40 g, also when typed with other words). Milk and mixer context rules still win. Catered lunches teach the food, not the amount. Several foods under one phrase are only remembered for combos. Foods eaten often rank higher in search (only when every word matches), and the food picker lists "Your recent foods".
- **Daily vitamin:** the tick box on the Food view saves a meal with slot `supplement` (food id from `dietProfile.supplementId`, default `boots-az`). It adds vitamins and minerals only, and isn't counted as a meal. Supplement values are stored per 100 g as 100 × one tablet, with 1 tablet = 1 g.
- **Editing a record in D1 by hand** (as Claude did for the first breakfast): `UPDATE meta SET v = v + 1 WHERE k = 'rev';` then update the record with `rev = (SELECT v FROM meta WHERE k = 'rev')` and `updated_at`/`data.updatedAt` set to now, so devices pull it and last-write-wins accepts it.
- **Claude review (`/food-review`):** the project skill in `.claude/skills/food-review/SKILL.md` reviews every meal with `review: null`, fixes it automatically (Matt's choice), adds a note, and writes a note for the day plus, when a week ends, a week summary (setting `claudeNotes`: `{days: {date: {at, text}}, weeks: {monday: {at, text}}}`, read by `src/food/notes.ts`; the older single `claudeNote` is folded in under the day it was written). The Food tab shows only that day's note; Progress shows the week's summary and every day's note for the week shown. All D1 access goes through `node scripts/food-tool.mjs` (pull, pending, show, search, food, parse, analyse, push). Its working files go in `.food-review/` (git-ignored). The app clears `review` when a meal's items change, so edited meals come back for review. Needs `npx wrangler login` once on each PC.
- **Alcohol:** track units and suggest water; never penalise.
- **No XP for food.** Matt wants XP kept for tasks only (decided 6 Dec 2026).
- **Tags are worked out from names** (`src/food/tags.ts`). Match whole words: "chocolate" contains "cola" and "steak" contains "tea", which once made them count as drinks.

## Commands
```
npm install                 first time on a PC
npm run build               typecheck + production build (run before pushing)
npm run db:migrate:local    first time: create local test DB
npm run cf:dev              build + run locally with API at http://localhost:8788 (needs .dev.vars with DEV_BYPASS=1)
npm run db:migrate:remote   apply new migrations to the live D1 (after adding a file in migrations/)
```
To change the database schema, add a new numbered file such as `migrations/0002_*.sql`. Never edit `0001`.

## Gotchas
- **Do not run `npm audit fix --force`.** It upgrades Vite to a version the plugins don't support. The remaining moderate warnings (glob/minimatch inside workbox-build) are build-time only and accepted.
- If npm complains about install scripts: `npm approve-scripts esbuild workerd`.
- Git Credential Manager has two GitHub accounts on the work PC. The repo is pinned with `git config credential.https://github.com.username MattThorb`, and the remote URL is `https://MattThorb@github.com/MattThorb/Sigil.git`.
- After a deploy, the app shows a gold "A new version of Sigil is ready" bar with an **Update** button (`src/pwa.ts`, `registerType: 'prompt'`). It checks when the app is reopened or the window is focused (at most once a minute), and every 30 minutes. If the bar doesn't appear, close and reopen the iPhone PWA.
- iOS keyboard: Safari doesn't shrink the page when the keyboard opens, so `src/keyboard.ts` tracks the visible area (`--vv-h`, `--vv-top`, `html.kb-open`) and sheets, pickers and the scanner fit into it (CSS under "Keyboard up"). The toolbar above the keyboard (arrows and tick) belongs to iOS and can't be hidden from a web app.
- Every file on the site is behind Cloudflare Access, icons included, so iOS can't fetch `/apple-touch-icon.png` when adding to the home screen (it gets the login page and shows a plain "S"). `inlineTouchIcon` in `vite.config.ts` writes the icon into `index.html` as a data URI at build time. If it ever fails, add a Cloudflare Access application for just the icon paths with a Bypass policy. iOS keeps the icon from when it was added: remove and re-add the home-screen app to pick up a new one.
- `src/keyboard.ts` scrolls only the sheet's own scroll area to keep a field in view. Don't use `scrollIntoView` there: on iPhone it also scrolls the page and pushed sheet headers under the status bar.
- iOS: inputs must stay at 16px or larger (or Safari zooms in), and grid columns need `minmax(0,1fr)` so date inputs don't overflow. Respect `env(safe-area-inset-*)`.

## Roadmap
- **Diet tracker:** Phases 1–4 are done (foundation; wheel, week view and Stats; the `/food-review` skill; food memory and barcode scanning). Possible next: searching Open Food Facts by name from the food picker, and filling scanned foods' vitamins from the closest CoFID match.
- **Phase 2:** rewards shop with real-life rewards as placeholders, spending points (not XP); deeper stats.
- **Phase 3:** push reminders on iPhone. Needs a separate Cloudflare Worker on a cron schedule (Pages can't run timed jobs), plus Web Push.
- **Ideas mentioned:** photos on Keystone completion (would need R2 storage).

## Working agreement
Before saying a change is done:
1. Run `npm run build`. It must pass with no TypeScript errors.
2. For UI changes, check at iPhone size (390×844).
3. Then tell Matt exactly what to commit and push.
