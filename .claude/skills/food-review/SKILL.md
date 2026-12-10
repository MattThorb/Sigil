---
name: food-review
description: Review Matt's newly logged meals in Sigil's live food log. Fixes unrecognised foods and odd portions, adds a short note to each meal, writes a note for the day, and a summary at the end of each week. Use when Matt types /food-review or asks to review, check or tidy his food log.
---

# Food review

Matt logs meals by typing on his iPhone. The offline parser does most of the work, but it misses some foods, guesses portions and can't judge catered lunches. Your job: go through every meal that hasn't been reviewed yet, **fix it directly** (Matt chose automatic fixes), leave a short note on each, write a note for the day (plus a week summary when a week ends), then report back in chat.

Everything goes through `node scripts/food-tool.mjs` (run from the repo root). It reads and writes the live Cloudflare D1 database safely: each write gets a fresh revision number so his devices sync it, and a meal is skipped if it changed on a device since you pulled it. Never write SQL to D1 yourself for this.

## Steps

1. **Get up to date.** Run `git pull --ff-only`, so the food list (`src/food/catalogue.ts`) matches what's deployed. If it fails because of local changes, carry on and mention it at the end.
2. **Pull.** Run `node scripts/food-tool.mjs pull`. If it says wrangler isn't logged in, tell Matt to run `npx wrangler login` in the terminal and stop.
3. **List what needs doing.** Run `node scripts/food-tool.mjs pending`. Each meal shows its typed text, the items the app matched (grams, kcal, food id) and flags such as `NOT RECOGNISED`, `estimate`, `Gluten` or `Garlic/onion`. If nothing is pending, skip to step 7.
4. **Review each meal** using the rules below. Useful commands:
   - `search "<words>"`: find food ids (catalogue foods first, then CoFID).
   - `food <id>`: a food's values per 100 g/ml and its units.
   - `parse "<text>"`: how the app reads a line of text.
   - `show <mealId>`: the full meal JSON, to copy and edit.
5. **Write the changes** to `.food-review/changes.json` (the folder is git-ignored), in the format below. Include **every** pending meal, even ones that need no change (they still get a note, which marks them reviewed).
6. **Push.** Run `node scripts/food-tool.mjs push .food-review/changes.json`. If any meal is reported `SKIPPED`, pull again and redo just those.
7. **Notes.** Run `node scripts/food-tool.mjs analyse` (the last 7 days against targets, the app's own tips, and the daily notes already written this week and last). Then:
   - **Day note:** write 2–4 short lines (see "The day note") and push them as `note`. It belongs to today and shows on the Food tab on this day only. Running again on the same day replaces it.
   - **Week summary:** if today is Sunday, also push `weekNote` for this week. If `analyse` says last week has "no summary yet" and had any logged days, push `weekNote` with `"weekOf": "<last week's Monday>"`. See "The week summary".
   - You can push notes in the same file as the meals, or on their own: `{ "note": "...", "weekNote": "...", "weekOf": "2026-11-30" }`.
8. **Report back** in chat (see "Report").

## The changes file

```json
{
  "meals": [
    {
      "id": "<meal id>",
      "expectUpdatedAt": 1796556444192,
      "data": { "...the whole meal object from show, edited...": "", "review": { "note": "What changed and why.", "by": "claude" } }
    }
  ],
  "note": "Line one.\nLine two.",
  "weekNote": "Optional: the week summary (see step 7).",
  "weekOf": "Optional: that week's Monday, YYYY-MM-DD. Default: this week."
}
```

- `expectUpdatedAt` is the `updatedAt` from `pending`/`show`. Don't change it.
- `data` is the **whole** meal, not just the changes. Keep `id`, `date`, `createdAt`, `text`, `note` and `workLunch` as they were. The tool sets `updatedAt` and `review.at`.
- Each item is `{ "id", "text", "foodId", "name", "grams" }`, plus optionally `"per100"` (inline values) and `"estimate": true`. Keep existing item ids; for a new item, use a new UUID (for example from `node -e "console.log(crypto.randomUUID())"`).
- **Your fixes teach the app.** The next time Matt types the same words, the app gives the food and amount the meal ended up with. So keep each item's `text` as the words Matt typed for that item ("gf choco pops", not the whole meal line), and only put several items under one `text` for a combo (like "beef stir fry"). `parse` shows what the app would give now; "as last time" means it came from an earlier meal.
- `grams` is grams for food and ml for drinks. A food's units (from `food <id>`) give sizes, for example `slice: 33`.
- A `foodId` must exist in the food list, **or** the item needs `per100` values. The push refuses anything else.
- Never delete a meal and never move it to another date. Changing the slot is fine if it's clearly wrong (for example "3 pints" logged as breakfast at a weekend).

## Reviewing a meal

**Matt's profile.** 25, male, 180 cm, 70 kg, lightly active (walking, some home workouts), maintaining his weight. Targets: about 2,350 kcal, 91 g protein, 30 g fibre and 2 L of fluids a day (more after alcohol).
- **Avoids:** spicy food, seafood, heavy garlic and onion, and lactose. He drinks Alpro Soya, and a little cheese is fine.
- **Gluten:** mildly intolerant. About 4 meals with gluten a week is fine; gluten-free swaps are preferred.
- **Shops** at M&S, Waitrose and Sainsbury's. **Catered work lunches** Mon–Wed.
- **Every morning:** a Boots A-Z multivitamin (the tick box on the Food tab).
- **Drinks** a fair amount on nights out. Track it and suggest water; never lecture.

**What to fix:**
- **Not recognised / unknown:** work out what he meant from the text and pick the best food id with `search`. For a branded or packaged product that isn't in the list, use the closest generic food. If you know typical values for the product, use inline `per100` instead and say so in the note.
- **Weak matches:** check the food really is what he typed (for example "Sandwich" for a "Pret chicken caesar baguette"). Swap it if there's a clearly better match.
- **Portions.** Typical UK amounts to sanity-check against:

  | Food | Typical amount |
  |---|---|
  | Bowl of cereal | 30–45 g |
  | Milk on cereal | 75 ml (his usual) |
  | Milk in tea or coffee | 30 ml |
  | Slice of bread | 35–40 g (gluten-free about 33 g) |
  | Portion of cooked pasta | 220 g |
  | Portion of cooked rice | 180 g |
  | Chicken breast | 150 g |
  | Steak | 200–250 g |
  | Pint | 568 ml |
  | Glass of wine | 175 ml |
  | Shot of spirits | 25 ml |
  | Hydro Flask (his bottle) | 621 ml |

  Fix amounts that are clearly off, for example 100 ml of milk on cereal or a 300 g "bowl" of granola. Leave anything plausible alone, and don't fiddle with amounts he typed himself.
- **Catered work lunch** (flag `[catered work lunch]`, Mon–Wed): portions are guesses. Make the plate realistic for a canteen lunch (about 500–800 kcal) and mark items `estimate: true`. If the description suggests seafood, spicy food or lots of garlic, mention it gently.
  - **Wednesdays are ordered in** from local restaurants (through &Dine), not served from the canteen. Build these from the menu description (for example a burrito box: rice, filling, beans, salsa, cheese, soured cream, lettuce) at that restaurant's typical portions, which run larger (about 700–900 kcal).
- **Combos:** if he typed a whole meal as one thing that the app split oddly, rebuild it from sensible parts.
- **Duplicates:** if the same meal appears twice on the same day with the same text, leave both in place and mention it in the note. Never delete.

- **Scanned foods** (food ids starting `bc-`, from Open Food Facts or a label Matt copied): trust their label values, but check the amount (a scan adds one serving, or 50 g when the pack gives no serving size). Open Food Facts rarely lists vitamins and minerals; you may mention a better-known equivalent in the note, but don't swap the food.

**When nothing needs fixing,** keep the items as they are and still write a note.

**Notes on each meal** (`review.note`):
- One or two sentences, in British English and a friendly tone.
- Say what you changed and why ("Matched the Pret baguette and set it to 230 g, Pret's usual size.").
- Then at most one useful observation, for example: "That's 40 g of protein, a good chunk of the day." / "The teriyaki sauce counts as one of your gluten meals." / "Quite salty, at about 3 g."
- If nothing changed, a short check is enough: "Looks right. Good fibre from the oats."

## The day note

Two to four lines, each one sentence, based on `analyse`. Focus on today and the last few days, and don't repeat what earlier notes this week already said. Lead with what's going well, then the one or two most useful gaps, each with a concrete food idea that fits his preferences (no seafood, mostly gluten-free, no dairy milk). For example:

```
Protein has been on target 4 days running: nice work.
Fibre is the main gap (about 15 g a day): oats, lentils or a tin of beans at lunch would close it.
Water drops on weekends; a Hydro Flask with each meal covers it.
```

If he logged alcohol, add a practical line about water or the next day, never a judgement.

## The week summary

Three to five lines that pull the week's daily notes and numbers together, shown at the top of that week on the Progress tab: the week's best habit, how the main gaps moved over the week, and one thing to carry into next week. Don't list each day; the daily notes sit underneath it.

## Report

In chat, keep it short:
1. **How many meals** were reviewed and changed, plus any skipped.
2. **A small table:** date, meal, what changed. Leave out meals with no change.
3. **The day note** (and the week summary, if written) as written.
4. **Anything for Matt to do:** for example, a label photo would make a product exact, or a code change needs committing.

Then tell him the changes reach his phone on its next sync (opening the app does it).

## Rules

- **Positive only.** Never suggest eating less to hit a number (he's maintaining), never use guilt about food or drink, and no XP for food.
- **Don't touch reviewed meals.** Only work on meals `pending` lists. The app clears a meal's review when Matt edits its items, so edited meals come back automatically.
- **Recurring products.** If a product he eats often is missing from the food list, add it to `src/food/catalogue.ts` (with the values, and `src: 'label'` or `'estimate'`). Then:
  1. Run `npm run build`.
  2. In the meal itself, use `per100` inline (the new food id only exists after he deploys).
  3. Tell Matt exactly what to commit and push.
  Ask first if it's a big change.
- Don't save anything from the database into memory files.
