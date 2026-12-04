# Sigil

A personal, gamified task tracker shaped like a passive skill tree.

- **Centre:** you.
- **Ring:** four category segments: Need to do, Want to do, Need to buy and Want to buy.
- **Hubs:** areas such as Health or Travel branch off each segment.
- **Nodes:** tasks branch off the hubs and light up green when you finish them.
- **Outer rim:** bucket-list **Keystones**.

It's a PWA on Cloudflare Pages + D1. It works offline and syncs when you're back online.

**First-time setup:** see [SETUP.md](SETUP.md).

## Features (Phase 1)

- **Web view:** pinch to zoom, drag to pan, tap a segment to focus it, tap a node to open the task. Titles appear as you zoom in.
- **List view:** search across titles, `#tags`, areas and places. Filter by category, area or Keystones. Tasks needing attention float to the top.
- **Quick capture (+):** shortcuts are optional; anything without a category goes to the **Inbox** to sort later.
  - `£12` cost
  - `30m` / `1h30m` estimate
  - `#tag` tag
  - `@health` area
  - `!nd` `!wd` `!nb` `!wb` category (need do, want do, need buy, want buy)
  - `*1`–`*4` importance
  - `^today` / `^fri` / `^2027-01-31` due date
- **Tasks:** cost, estimate, due date, importance, tags, area, place (with autocomplete), link, notes, subtasks, a timer for estimated vs actual time, and repeats such as "3 per week".
- **Progress bars:** fill from ticked subtasks or check-ins. Ticking the last subtask completes the task.
- **Keystones:** bucket-list items in five tiers, each with fixed XP and a "memory" note.

  | Tier | XP |
  |---|---|
  | Common | 25 |
  | Rare | 50 |
  | Epic | 100 |
  | Legendary | 175 |
  | Mythic | 300 |

- **History:** every create, edit, delete, complete, check-in and timer event is recorded with a timestamp. Export it from Stats as CSV.
- **Stats:** level, weekly XP, day streak, 16-week heatmap, estimated vs actual time, money spent, Keystones by tier, area editor.

## XP rules (`src/xp.ts`)

```
XP = (2 + minutes/10) × importance × (1 + waiting + combo + streak) + purchase bonus
```

| Part | Value |
|---|---|
| Minutes | The task's estimate, capped at 240 |
| Importance | Low ×1, Normal ×1.25, High ×1.5, Critical ×2 |
| Waiting | +5% per week the task has been open, up to +50% |
| Combo | +10% for each task finished in the last hour, up to +50% |
| Streak | Repeating tasks: +10% per period in a row, up to +50% |
| Purchase bonus | Need-to-buy items: +1 per £25, up to +3 |
| Subtasks | +1 each |

A typical task is worth 5–15 XP.

Levels: going from level *n* to *n*+1 takes `50 + 25×(n−1)` XP.

## Project layout

```
functions/api/     Cloudflare Pages Functions (sync, places, login check)
server/            shared server code
migrations/        D1 database schema
src/               the app (React + TypeScript)
  db.ts            local database (IndexedDB) and every task action
  sync.ts          background sync with D1
  xp.ts            scoring rules
  parse.ts         quick-capture shortcuts
  components/      screens
```

## Roadmap

- **Phase 2:** rewards shop (spend points on real-life rewards), deeper stats.
- **Phase 3:** push reminders on iPhone (needs a small scheduled Worker).
