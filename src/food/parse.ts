/**
 * Turns typed text like "2 eggs, 2 slices gf toast, coffee with soy milk" into foods and amounts.
 * Works offline. Anything it can't match is kept as an unmatched item for you (or a Claude review) to fix.
 */
import type { DietProfile, MealItem } from '../types';
import { uid } from '../db';
import { normPhrase, searchFoods, singular, type Food, type FoodIndex } from './foods';
import { TAG } from './tags';
import type { FoodMemory } from './memory';

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  half: 0.5, quarter: 0.25, couple: 2, few: 3, some: 1, single: 1, double: 2, triple: 3,
};
const SIZES: Record<string, number> = { small: 0.75, medium: 1, regular: 1, large: 1.3, big: 1.3, huge: 1.6, 'extra large': 1.5 };

/** Units understood for any food (g/ml per unit). A food's own units take priority. */
const GENERIC_UNITS: Record<string, number> = {
  g: 1, gram: 1, kg: 1000, ml: 1, l: 1000, litre: 1000, liter: 1000, cl: 10, oz: 28.35,
  tbsp: 15, tablespoon: 15, tsp: 5, teaspoon: 5, cup: 240, mug: 260, glass: 200,
  handful: 30, bowl: 300, plate: 400, portion: 0, serving: 0, slice: 35, piece: 50,
  pint: 568, can: 330, bottle: 500, shot: 25, scoop: 30, bag: 25, packet: 30, pack: 150, bar: 45, pot: 125,
  splash: 30, dash: 10, knob: 10, rasher: 25, fillet: 120, breast: 150, square: 8, sachet: 30, pouch: 250, tin: 400,
};
const UNIT_ALIASES: Record<string, string> = {
  grams: 'g', gr: 'g', kgs: 'kg', millilitres: 'ml', litres: 'l', liters: 'l', ltr: 'l', tablespoons: 'tbsp', tbs: 'tbsp', tbsps: 'tbsp',
  teaspoons: 'tsp', tsps: 'tsp', cups: 'cup', mugs: 'mug', glasses: 'glass', handfuls: 'handful', bowls: 'bowl', plates: 'plate',
  portions: 'portion', servings: 'serving', slices: 'slice', pieces: 'piece', pints: 'pint', cans: 'can', bottles: 'bottle',
  shots: 'shot', scoops: 'scoop', bags: 'bag', packets: 'packet', packs: 'pack', bars: 'bar', pots: 'pot', rashers: 'rasher',
  fillets: 'fillet', breasts: 'breast', squares: 'square', sachets: 'sachet', pouches: 'pouch', tins: 'tin', flasks: 'flask',
  doubles: 'double', singles: 'single', halves: 'half', ounces: 'oz', ounce: 'oz', wraps: 'wrap', rolls: 'roll',
};

const CEREAL_IDS = new Set(['cornflakes', 'weetabix', 'bran-flakes', 'rice-krispies', 'muesli', 'granola', 'porridge', 'oats']);
const HOT_DRINK_IDS = new Set(['tea', 'coffee', 'espresso', 'green-tea', 'herbal-tea']);

export interface ParsedItem extends MealItem {
  confidence: 'exact' | 'good' | 'weak' | 'none';
  /** Other likely foods, for a quick swap */
  alternatives: Food[];
  /** Food or amount taken from what you had last time you typed this */
  remembered?: boolean;
}

export interface Amount { qty: number; unit?: string; size?: number; sizeWord?: string; explicit: boolean; rest: string }

export const METRIC_UNITS = new Set(['g', 'kg', 'ml', 'l', 'cl', 'oz']);

/** "bowl|", "|large", "|": the unit part of what was typed. null for grams/ml, which need no memory. */
export function unitKeyOf(unit: string | undefined, sizeWord: string | undefined): string | null {
  if (unit && METRIC_UNITS.has(unit)) return null;
  return `${unit ?? ''}|${sizeWord ?? ''}`;
}

/** The words that name the food, normalised ("a pint" → "pint"). */
export function phraseOf(rest: string, unit: string | undefined): string {
  if (rest) return normPhrase(rest);
  if (unit) return normPhrase(unit === 'bottle' || unit === 'flask' ? 'water' : unit);
  return '';
}

export function readAmount(text: string, knownUnits: Set<string>): Amount {
  let s = ` ${text.toLowerCase().replace(/½/g, ' 0.5 ').replace(/¼/g, ' 0.25 ').replace(/¾/g, ' 0.75 ')} `.replace(/\s+/g, ' ');
  let qty = 1;
  let explicit = false;
  let unit: string | undefined;
  let size: number | undefined;
  let sizeWord: string | undefined;

  // "x2" / "2x" anywhere
  const times = s.match(/\s(?:x\s?(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s?x)\s/);
  if (times) {
    qty = parseFloat(times[1] ?? times[2]);
    explicit = true;
    s = s.replace(times[0], ' ');
  }
  s = s.trim();
  // "choco pops 50g", "orange juice 250 ml": an amount at the end reads the same as one at the start.
  const trailing = s.match(/^(.*\D)\s(\d+(?:\.\d+)?)\s?(g|grams?|kg|ml|l|litres?|cl|oz)$/);
  if (trailing) s = `${trailing[2]}${trailing[3]} ${trailing[1]}`;

  // "200g", "1.5l", "330 ml"
  const metric = s.match(/^(\d+(?:\.\d+)?)\s?(g|grams?|gr|kg|ml|l|litres?|cl|oz)\b\s*(?:of\s+)?/);
  if (metric) {
    qty *= parseFloat(metric[1]);
    unit = UNIT_ALIASES[metric[2]] ?? metric[2];
    explicit = true;
    s = s.slice(metric[0].length);
  } else {
    const num = s.match(/^(\d+\/\d+|\d+(?:\.\d+)?)\s*/);
    if (num) {
      const v = num[1].includes('/') ? Number(num[1].split('/')[0]) / Number(num[1].split('/')[1]) : parseFloat(num[1]);
      qty *= v;
      explicit = true;
      s = s.slice(num[0].length);
    } else {
      const word = s.match(/^(?:a\s+)?(a|an|one|two|three|four|five|six|seven|eight|nine|ten|half|quarter|couple|few|some)\b\s*(?:of\s+)?(?:an?\s+)?/);
      if (word) {
        qty *= NUMBER_WORDS[word[1]];
        explicit = word[1] !== 'some' && word[1] !== 'a' && word[1] !== 'an' ? true : explicit;
        s = s.slice(word[0].length);
      }
    }
    // "whole pack of", "the entire pouch", "all of the pack": 1 of that unit. Only before a unit word, so "whole milk" is untouched.
    const whole = s.match(/^(?:the\s+)?(?:whole|entire|all(?:\s+of)?(?:\s+the)?)\s+(\S+)/);
    if (whole && knownUnits.has(UNIT_ALIASES[whole[1]] ?? whole[1])) {
      explicit = true;
      s = s.slice(whole[0].length - whole[1].length);
    }
    const sz = s.match(/^(extra large|small|medium|regular|large|big|huge)\s+/);
    if (sz) {
      sizeWord = sz[1];
      size = SIZES[sz[1]];
      s = s.slice(sz[0].length);
    }
    // unit word (single or two words), then optional "of"
    const words = s.split(' ');
    for (const n of [2, 1]) {
      if (words.length < n) continue;
      const cand = words.slice(0, n).join(' ');
      const u = UNIT_ALIASES[cand] ?? cand;
      if (knownUnits.has(u)) {
        unit = u;
        s = words.slice(n).join(' ').replace(/^of\s+/, '');
        break;
      }
    }
  }
  return { qty, unit, size, sizeWord, explicit, rest: s.trim() };
}

/** Grams (ml) for an amount of a food. */
export function gramsFor(food: Food, qty: number, unit?: string, size?: number, sizeWord?: string): number {
  let per: number | undefined;
  if (sizeWord && food.units[sizeWord] && (!unit || unit === food.unit || unit === 'glass')) {
    return Math.round(qty * food.units[sizeWord]);
  }
  if (unit) {
    if (food.units[unit]) per = food.units[unit];
    else if (unit === 'g' || unit === 'ml') per = 1;
    else if (GENERIC_UNITS[unit]) per = GENERIC_UNITS[unit];
    else if (GENERIC_UNITS[unit] === 0) per = food.units[food.unit];
  }
  if (per === undefined) per = food.units[food.unit] ?? 100;
  return Math.round(qty * per * (size ?? 1));
}

function confidenceOf(hit: { exact: boolean; allMatched: boolean } | undefined): ParsedItem['confidence'] {
  if (!hit) return 'none';
  if (hit.exact) return 'exact';
  return hit.allMatched ? 'good' : 'weak';
}

const RANK = { exact: 3, good: 2, weak: 1, none: 0 } as const;

/** Grams for an amount typed in g/ml/kg etc., with no food needed. */
function metricGrams(amt: Amount): number {
  return Math.round(amt.qty * (GENERIC_UNITS[amt.unit ?? 'g'] ?? 1));
}

function parseOne(text: string, index: FoodIndex, profile: DietProfile, knownUnits: Set<string>, prev: ParsedItem | undefined, memory: FoodMemory | undefined): ParsedItem[] {
  const amt = readAmount(text, knownUnits);
  let phrase = amt.rest;
  // "a pint", "2 shots", "a flask": the unit is the food
  if (!phrase && amt.unit) {
    phrase = amt.unit === 'bottle' || amt.unit === 'flask' ? 'water' : amt.unit;
  }
  const hits = phrase ? searchFoods(index, phrase, { limit: 6, profile, boost: memory?.uses }) : [];
  const unitKey = unitKeyOf(amt.unit, amt.sizeWord);

  // You've typed these words before: use what the meal ended up with (your fix, or Claude's).
  const mem = memory?.phrases.get(phraseOf(amt.rest, amt.unit));
  if (mem) {
    const per1s = unitKey !== null ? mem.units.get(unitKey) : undefined;
    const usable = mem.items.every((m) => (m.foodId && index.byId.has(m.foodId)) || m.per100);
    if (usable && (mem.items.length === 1 || per1s)) {
      const alternatives = hits.map((h) => h.food).filter((f) => f.id !== mem.items[0].foodId).slice(0, 5);
      const out = mem.items.map((m, i): ParsedItem => {
        const food = m.foodId ? index.byId.get(m.foodId) : undefined;
        let grams: number;
        if (per1s) grams = Math.round(per1s[i] * amt.qty);
        else if (unitKey === null) grams = metricGrams(amt);
        else if (food) grams = memoryAmount(food, amt, unitKey, memory) ?? gramsFor(food, amt.qty, amt.unit, amt.size, amt.sizeWord);
        else grams = Math.round(m.per1 * amt.qty);
        return { id: uid(), text: text.trim(), foodId: m.foodId, name: m.name, grams, ...(m.per100 && !food ? { per100: m.per100 } : {}), confidence: 'exact', alternatives, remembered: true };
      });
      if (out.length === 1 && out[0].foodId) out[0].grams = contextGrams(out[0].foodId, out[0].grams, amt, index, profile, prev);
      return out;
    }
  }

  const best = hits[0];
  const conf = confidenceOf(best);
  if (!best || conf === 'none') {
    return [{ id: uid(), text: text.trim(), foodId: null, name: phrase || text.trim(), grams: 0, confidence: 'none', alternatives: [] }];
  }
  const food = best.food;

  if (food.combo) {
    return food.combo.flatMap((p) => {
      const f = index.byId.get(p.id);
      if (!f) return [];
      return [{ id: uid(), text: text.trim(), foodId: f.id, name: f.name, grams: gramsFor(f, p.units * amt.qty, p.unit), confidence: conf, alternatives: [] }];
    });
  }

  // "5 cherry tomatoes": a count of the food's own noun (tomato), not of its default unit (handful).
  let unit = amt.unit;
  if (!unit && amt.explicit) {
    const words = new Set(phrase.toLowerCase().split(/\s+/).map(singular));
    unit = Object.keys(food.units).find((u) => words.has(singular(u)));
  }
  const learned = memoryAmount(food, amt, unitKey, memory);
  const grams = contextGrams(food.id, learned ?? gramsFor(food, amt.qty, unit, amt.size, amt.sizeWord), amt, index, profile, prev);
  return [{
    id: uid(),
    text: text.trim(),
    foodId: food.id,
    // "Gin" reads better than "Spirits, 40% volume"
    name: food.nameFromAlias && best.exact ? cap(phrase) : food.name,
    grams,
    confidence: conf,
    alternatives: hits.slice(1, 6).map((h) => h.food),
    ...(learned !== undefined ? { remembered: true } : {}),
  }];
}

/** Your usual amount of this food for the unit you typed ("bowl" of Choco Pops = 40 g), if you've had it before. */
function memoryAmount(food: Food, amt: Amount, unitKey: string | null, memory: FoodMemory | undefined): number | undefined {
  if (unitKey === null || !memory) return undefined;
  const per1 = memory.amounts.get(`${food.id}|${unitKey}`);
  return per1 === undefined ? undefined : Math.round(per1 * amt.qty);
}

/** Milk and mixers depend on what came before them. These rules win over remembered amounts. */
function contextGrams(foodId: string, grams: number, amt: Amount, index: FoodIndex, profile: DietProfile, prev?: ParsedItem): number {
  if (amt.unit || amt.explicit) return grams;
  const food = index.byId.get(foodId);
  if (!food) return grams;
  // Milk on cereal or in a hot drink: use your usual small amounts unless you typed one.
  const isMilk = food.id === profile.milkFoodId || /\bmilk\b/.test(food.name.toLowerCase());
  // A cereal that wasn't recognised ("some new granola") still counts as cereal for the milk.
  const cerealish = (p: ParsedItem) => /cereal|pops|flakes|krispies|granola|muesli|cheerios|shreddies|clusters|crunch|loops|puffs|bran/i.test(p.text);
  if (isMilk && prev && !prev.foodId && cerealish(prev)) return profile.cerealMilkMl;
  if (isMilk && prev?.foodId) {
    if (CEREAL_IDS.has(prev.foodId) || index.byId.get(prev.foodId)?.group === 'AI' || cerealish(prev)) return profile.cerealMilkMl;
    if (HOT_DRINK_IDS.has(prev.foodId)) return profile.drinkMilkMl;
    if (prev.foodId === 'protein-shake') return 250;
  }
  // Mixer after a spirit ("vodka and coke"): a mixer-sized pour, not a whole can.
  if (prev?.foodId === 'spirit' && food.liquid && food.id !== 'spirit' && !(food.tags & TAG.alcohol)) return 150;
  return grams;
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function avgRank(items: ParsedItem[]) {
  return items.reduce((s, i) => s + RANK[i.confidence], 0) / Math.max(1, items.length);
}

const unitsCache = new WeakMap<FoodIndex, Set<string>>();

/** Words read as units. Containers and measures are units. A food's own noun ("egg", "avocado", "banana") is not:
 * it stays part of the food name, so "avocado on toast" isn't read as "1 avocado-sized portion of toast". */
export function knownUnitsFor(index: FoodIndex): Set<string> {
  let known = unitsCache.get(index);
  if (!known) {
    known = new Set<string>([...Object.keys(GENERIC_UNITS), 'flask', 'hydro flask', 'double', 'single', 'half', 'large', 'small', 'regular']);
    for (const f of index.foods) {
      if (f.source === 'cofid') continue;
      for (const u of Object.keys(f.units)) if (!index.aliasMap.has(normPhrase(u))) known.add(u);
    }
    unitsCache.set(index, known);
  }
  return known;
}

/** Parse a whole meal description. With a memory, words you've typed before give what you had last time. */
export function parseMeal(text: string, index: FoodIndex, profile: DietProfile, memory?: FoodMemory): ParsedItem[] {
  const knownUnits = knownUnitsFor(index);
  const one = (t: string, prev: ParsedItem | undefined) => parseOne(t, index, profile, knownUnits, prev, memory);

  const out: ParsedItem[] = [];
  const parts = text.split(/[,;\n+]|\s(?:then|plus)\s/i).map((p) => p.trim()).filter(Boolean);
  for (const part of parts) {
    const whole = one(part, out[out.length - 1]);
    const connectors = /\s(?:and|with|on|&|n)\s/i;
    if (whole[0].confidence === 'exact') {
      out.push(...whole);
      continue;
    }
    if (!connectors.test(part)) {
      // "vodka coke", "gin tonic": two foods without "and". Split only if both halves are known exactly.
      const words = part.split(/\s+/);
      let split: ParsedItem[] | null = null;
      if (whole[0].confidence !== 'good' && words.length >= 2 && words.length <= 6) {
        for (let i = 1; i < words.length && !split; i++) {
          const a = one(words.slice(0, i).join(' '), out[out.length - 1]);
          const b = one(words.slice(i).join(' '), a[a.length - 1]);
          if ([...a, ...b].every((x) => x.confidence === 'exact')) split = [...a, ...b];
        }
      }
      out.push(...(split ?? whole));
      continue;
    }
    const sub: ParsedItem[] = [];
    for (const piece of part.split(/\s(?:and|with|on|&|n)\s/i).map((p) => p.trim()).filter(Boolean)) {
      sub.push(...one(piece, sub[sub.length - 1] ?? out[out.length - 1]));
    }
    const allExact = sub.every((s) => s.confidence === 'exact');
    if (allExact || (whole[0].confidence !== 'good' && avgRank(sub) > avgRank(whole))) out.push(...sub);
    else out.push(...whole);
  }
  return out;
}

/** Turn a parsed item into what gets saved. */
export function toMealItem(p: ParsedItem): MealItem {
  const { confidence: _c, alternatives: _a, remembered: _r, ...item } = p;
  return item;
}

/** Suggestions for the word(s) being typed: the text after the last comma. Foods you eat often come first. */
export function autocomplete(text: string, index: FoodIndex, profile: DietProfile, limit = 5, memory?: FoodMemory): Food[] {
  const seg = text.split(/[,;\n+]/).pop() ?? '';
  const piece = seg.split(/\s(?:and|with|on|&)\s/i).pop() ?? '';
  const amt = readAmount(piece, new Set(Object.keys(GENERIC_UNITS)));
  if (amt.rest.length < 2) return [];
  return searchFoods(index, amt.rest, { limit, profile, prefix: true, boost: memory?.uses }).map((h) => h.food);
}

/** Replace the segment being typed with a chosen food name, keeping the amount. */
export function applyAutocomplete(text: string, food: Food): string {
  const m = text.match(/^(.*?)([^,;\n+]*)$/s);
  if (!m) return text;
  const [, head, seg] = m;
  const conn = seg.match(/^(.*\s(?:and|with|on|&)\s)(.*)$/i);
  const before = conn ? conn[1] : '';
  const piece = conn ? conn[2] : seg;
  const amt = piece.match(/^\s*((?:\d+(?:\.\d+)?|\d+\/\d+)\s?(?:g|kg|ml|l|cl|oz)?\s*(?:x\s*)?|(?:a|an|one|two|three|four|five|half|a couple of|a few)\s+)?((?:small|medium|large|big|regular)\s+)?((?:slices?|glass(?:es)?|pints?|bowls?|cups?|mugs?|cans?|bottles?|shots?|handfuls?|portions?|tbsp|tsp|pots?|bags?|bars?|scoops?)\s+(?:of\s+)?)?/i);
  const keep = amt ? amt[0] : '';
  // CoFID names contain commas, which would split the meal; without them they still match exactly.
  const name = (food.aliases[0] ?? food.name).replace(/,/g, '').toLowerCase();
  return `${head}${before}${keep}${name}, `;
}
