/**
 * What you meant last time. Built from your saved meals (offline, computed live, nothing stored), so any fix you make
 * on the meal sheet, or that a Claude review makes, becomes the default the next time you type the same words.
 *
 * - phrases: the food words you typed ("choco pops") → the food(s) the meal ended up with, and how much per unit typed.
 * - amounts: a food plus the unit you typed ("bowl" of gf-choco-pops) → your usual grams, whatever words you used.
 * - uses: how often each food appears, to rank search results and the picker's "Recent" list.
 */
import type { DietProfile, Meal, Nutrients } from '../types';
import type { FoodIndex } from './foods';
import { knownUnitsFor, parseMeal, phraseOf, readAmount, unitKeyOf } from './parse';

export interface MemItem { foodId: string | null; name: string; per100?: Nutrients; /** grams (ml) per 1 of what was typed */ per1: number }

export interface PhraseMemory {
  items: MemItem[];
  /** grams per 1, for each item, keyed by the unit typed ("bowl|", "|large", "|" for none) */
  units: Map<string, number[]>;
  at: number;
}

export interface FoodMemory {
  phrases: Map<string, PhraseMemory>;
  amounts: Map<string, number>;
  uses: Map<string, number>;
  /** food ids, most used recently first */
  recent: string[];
}

export const EMPTY_MEMORY: FoodMemory = { phrases: new Map(), amounts: new Map(), uses: new Map(), recent: [] };

const sameFoods = (a: MemItem[], b: MemItem[]) => a.length === b.length && a.every((x, i) => x.foodId === b[i].foodId && x.name === b[i].name);

export function buildMemory(meals: Meal[], index: FoodIndex, profile: DietProfile): FoodMemory {
  const known = knownUnitsFor(index);
  const phrases = new Map<string, PhraseMemory>();
  const amounts = new Map<string, number>();
  const uses = new Map<string, number>();
  const lastUsed = new Map<string, number>();
  const comboCache = new Map<string, boolean>();

  // Oldest first, so the latest meal wins.
  const sorted = meals.filter((m) => !m.deleted && m.slot !== 'supplement').sort((a, b) => a.updatedAt - b.updatedAt);
  for (const meal of sorted) {
    // Items that came from the same typed words belong together (a combo like "beef stir fry" gives several).
    const groups = new Map<string, { items: typeof meal.items; prevFoodId: string | null }>();
    meal.items.forEach((it, i) => {
      const key = it.text.trim().toLowerCase();
      if (!key) return;
      if (!groups.has(key)) groups.set(key, { items: [], prevFoodId: meal.items[i - 1]?.foodId ?? null });
      groups.get(key)!.items.push(it);
    });

    for (const [text, g] of groups) {
      const good = g.items.filter((it) => (it.foodId || it.per100) && it.grams > 0);
      for (const it of good) {
        if (!it.foodId) continue;
        uses.set(it.foodId, (uses.get(it.foodId) ?? 0) + 1);
        lastUsed.set(it.foodId, meal.updatedAt);
      }
      if (!good.length || good.length !== g.items.length) continue;
      // Several foods under one phrase are remembered only for combos ("beef stir fry"), so a meal where two items
      // happen to share their words doesn't turn "choco pops" into cereal plus milk next time.
      if (good.length > 1) {
        let combo = comboCache.get(text);
        if (combo === undefined) comboCache.set(text, (combo = parseMeal(text, index, profile).length > 1));
        if (!combo) continue;
      }

      const amt = readAmount(text, known);
      const phrase = phraseOf(amt.rest, amt.unit);
      if (!phrase) continue;
      const qty = amt.qty > 0 ? amt.qty : 1;
      const items: MemItem[] = good.map((it) => ({ foodId: it.foodId, name: it.name, per100: it.per100, per1: it.grams / qty }));
      const unitKey = unitKeyOf(amt.unit, amt.sizeWord);
      // Catered lunch portions are guesses, so they teach which food it was but not how much.
      const amountsCount = unitKey !== null && !meal.workLunch;

      const prev = phrases.get(phrase);
      const entry: PhraseMemory = prev && sameFoods(prev.items, items) ? prev : { items, units: new Map(), at: 0 };
      entry.items = items;
      entry.at = meal.updatedAt;
      if (amountsCount) entry.units.set(unitKey!, items.map((x) => x.per1));
      phrases.set(phrase, entry);

      // Usual amount of one food, whatever it was called. Milk and mixers depend on what they went with, so skip them.
      const one = good[0];
      const food = one.foodId ? index.byId.get(one.foodId) : undefined;
      const contextual = food && (food.id === profile.milkFoodId || /\bmilk\b/.test(food.name.toLowerCase()) || g.prevFoodId === 'spirit');
      if (amountsCount && good.length === 1 && food && !food.combo && !contextual) amounts.set(`${food.id}|${unitKey}`, one.grams / qty);
    }
  }

  // Recent: used in the last 60 days, ranked by uses with a nudge for recency.
  const now = Date.now();
  const recent = [...uses.keys()]
    .filter((id) => now - (lastUsed.get(id) ?? 0) < 60 * 86400000 && index.byId.has(id))
    .sort((a, b) => score(b) - score(a))
    .slice(0, 20);
  function score(id: string) {
    const ageDays = (now - (lastUsed.get(id) ?? 0)) / 86400000;
    return (uses.get(id) ?? 0) + Math.max(0, 7 - ageDays) * 0.5;
  }

  return { phrases, amounts, uses, recent };
}
