/**
 * Totals and offline advice: what you've eaten against your targets, 5 a day, fluids, alcohol,
 * and gentle reminders. Nothing here is a penalty: it's information.
 */
import type { DietProfile, Meal, MealItem, Nutrients } from '../types';
import type { Food, FoodIndex } from './foods';
import {
  FLUID_TARGET_ML, GRAMS_PER_UNIT, NUTRIENT, NUTRIENTS, WATER_BEFORE_BED_ML, WATER_PER_DRINK_ML, WEEKLY_UNITS,
  addNutrients, dailyTargets, fmtNutrient,
} from './nutrients';
import { TAG, hasTag } from './tags';

export function itemFood(item: MealItem, index: FoodIndex | null): Food | undefined {
  return item.foodId && index ? index.byId.get(item.foodId) : undefined;
}

export function itemPer100(item: MealItem, index: FoodIndex | null): Nutrients | null {
  if (item.per100) return item.per100;
  return itemFood(item, index)?.per100 ?? null;
}

export function itemNutrients(item: MealItem, index: FoodIndex | null): Nutrients {
  const per = itemPer100(item, index);
  return per ? addNutrients({}, per, item.grams) : {};
}

export function itemTags(item: MealItem, index: FoodIndex | null): number {
  return itemFood(item, index)?.tags ?? 0;
}

export function sumItems(items: MealItem[], index: FoodIndex | null): Nutrients {
  const out: Nutrients = {};
  for (const it of items) {
    const per = itemPer100(it, index);
    if (per) addNutrients(out, per, it.grams);
  }
  return out;
}

export interface DaySummary {
  date: string;
  totals: Nutrients;
  /** All non-alcoholic drinks, ml */
  fluidsMl: number;
  waterMl: number;
  fluidTargetMl: number;
  alcoholUnits: number;
  alcoholDrinks: number;
  fiveADay: number;
  glutenMeals: number;
  lactoseItems: number;
  unmatched: number;
  estimates: number;
  mealCount: number;
  /** The daily supplement was ticked */
  supplementTaken: boolean;
}

function servings(item: MealItem, food: Food | undefined): number {
  const per = food ? food.units[food.unit] : 0;
  return per ? Math.max(1, Math.round(item.grams / per)) : 1;
}

export function summarizeDay(date: string, meals: Meal[], index: FoodIndex | null): DaySummary {
  const totals: Nutrients = {};
  let fluidsMl = 0;
  let waterMl = 0;
  let alcoholDrinks = 0;
  let fv = 0;
  let juice = 0;
  let pulse = 0;
  let glutenMeals = 0;
  let lactoseItems = 0;
  let unmatched = 0;
  let estimates = 0;
  let mealCount = 0;
  let supplementTaken = false;

  for (const m of meals) {
    if (m.deleted || m.date !== date) continue;
    if (m.slot === 'supplement') {
      // Counts towards vitamins and minerals only: not a meal, not a logged day.
      for (const it of m.items) {
        const per = itemPer100(it, index);
        if (per) addNutrients(totals, per, it.grams);
      }
      supplementTaken = m.items.length > 0;
      continue;
    }
    let gluten = false;
    let food = false;
    for (const it of m.items) {
      const f = itemFood(it, index);
      const per = itemPer100(it, index);
      if (!per) {
        unmatched++;
        continue;
      }
      if (it.estimate) estimates++;
      addNutrients(totals, per, it.grams);
      const tags = f?.tags ?? 0;
      if (hasTag(tags, 'alcohol') || (per.alcohol ?? 0) > 0.5) alcoholDrinks += servings(it, f);
      else if (hasTag(tags, 'drink')) {
        fluidsMl += it.grams;
        if (f?.id === 'water') waterMl += it.grams;
      } else food = true;
      if (hasTag(tags, 'gluten') && !hasTag(tags, 'glutenFree')) gluten = true;
      if (hasTag(tags, 'lactose')) lactoseItems++;
      if (hasTag(tags, 'fruitVeg')) fv += /dried/i.test(f?.name ?? '') ? it.grams / 30 : it.grams / 80;
      if (hasTag(tags, 'juice')) juice += it.grams;
      if (hasTag(tags, 'pulse')) pulse += it.grams;
      if (hasTag(tags, 'someVeg')) fv += (it.grams * 0.3) / 80;
    }
    if (gluten) glutenMeals++;
    if (food) mealCount++;
  }
  const fiveADay = Math.floor((fv + Math.min(1, juice / 150) + Math.min(1, pulse / 80)) * 2) / 2;
  const alcoholUnits = (totals.alcohol ?? 0) / GRAMS_PER_UNIT;
  const fluidTargetMl = FLUID_TARGET_ML + alcoholDrinks * WATER_PER_DRINK_ML + (alcoholDrinks >= 3 ? WATER_BEFORE_BED_ML : 0);
  return { date, totals, fluidsMl, waterMl, fluidTargetMl, alcoholUnits, alcoholDrinks, fiveADay, glutenMeals, lactoseItems, unmatched, estimates, mealCount, supplementTaken };
}

// ---------- dates ----------

export function todayStr(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return todayStr(new Date(y, m - 1, d + n));
}

/** Monday of the week containing `date`. */
export function weekStart(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return addDays(date, -((dt.getDay() + 6) % 7));
}

export function dayOfWeek(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return (new Date(y, m - 1, d).getDay() + 6) % 7; // 0 = Monday
}

export function friendlyDate(date: string): string {
  const t = todayStr();
  if (date === t) return 'Today';
  if (date === addDays(t, -1)) return 'Yesterday';
  if (date === addDays(t, 1)) return 'Tomorrow';
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

export interface WeekSummary { days: DaySummary[]; units: number; glutenMeals: number; loggedDays: number; avg: Nutrients }

export function summarizeWeek(date: string, meals: Meal[], index: FoodIndex | null): WeekSummary {
  const start = weekStart(date);
  const days = Array.from({ length: 7 }, (_, i) => summarizeDay(addDays(start, i), meals, index));
  const logged = days.filter((d) => d.mealCount > 0);
  const avg: Nutrients = {};
  for (const d of logged) for (const k in d.totals) avg[k] = (avg[k] ?? 0) + (d.totals[k] ?? 0) / logged.length;
  return {
    days,
    units: days.reduce((s, d) => s + d.alcoholUnits, 0),
    glutenMeals: days.reduce((s, d) => s + d.glutenMeals, 0),
    loggedDays: logged.length,
    avg,
  };
}

// ---------- reminders and ideas ----------

export interface Advice { id: string; kind: 'attn' | 'tip' | 'good'; text: string }

/** Foods that fix each gap, best first. Filtered by your preferences when shown. */
const SOURCES: Record<string, string[]> = {
  prot: ['chicken', 'egg', 'tofu', 'lentils', 'yogurt-soya', 'turkey', 'chickpeas', 'protein-shake'],
  fibre: ['porridge', 'raspberries', 'chickpeas', 'lentils', 'baked-beans', 'jacket-potato', 'chia', 'pear'],
  omega3: ['walnuts', 'chia', 'flaxseed', 'edamame', 'salmon'],
  iodine: ['egg', 'alpro-soya', 'cheddar'],
  calcium: ['alpro-soya', 'tofu', 'kale', 'cheddar', 'yogurt-soya'],
  vitC: ['pepper', 'kiwi', 'orange', 'strawberries', 'broccoli'],
  potassium: ['banana', 'jacket-potato', 'spinach', 'avocado', 'baked-beans'],
  magnesium: ['pumpkin-seeds', 'almonds', 'cashews', 'spinach', 'dark-chocolate'],
  iron: ['lentils', 'steak', 'mince', 'cornflakes', 'spinach', 'chickpeas'],
  zinc: ['pumpkin-seeds', 'steak', 'cashews', 'chickpeas'],
  folate: ['spinach', 'broccoli', 'chickpeas', 'edamame'],
  b12: ['egg', 'alpro-soya', 'mince'],
  selenium: ['brazil-nuts', 'egg'],
  vitA: ['carrots', 'sweet-potato', 'spinach'],
  vitD: ['egg', 'alpro-soya'],
};

export function suitable(food: Food | undefined, profile: DietProfile): boolean {
  if (!food) return false;
  const p = profile.prefs;
  if (p.avoidSeafood && food.tags & TAG.seafood) return false;
  if (p.avoidSpicy && food.tags & TAG.spicy) return false;
  if (p.avoidGarlicOnion && food.tags & TAG.garlicOnion) return false;
  if (p.avoidLactose && food.tags & TAG.lactose) return false;
  if (!p.cheeseOk && food.tags & TAG.cheese) return false;
  return true;
}

export function ideasFor(key: string, index: FoodIndex | null, profile: DietProfile, n = 3): string[] {
  if (!index) return [];
  return (SOURCES[key] ?? [])
    .map((id) => index.byId.get(id))
    .filter((f): f is Food => suitable(f, profile))
    .slice(0, n)
    .map((f) => f.name.toLowerCase());
}

function list(xs: string[]) {
  return xs.length > 1 ? `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}` : xs[0] ?? '';
}

/**
 * Reminders for a day. `hour` is the time of day the check is for (24 = the day is over).
 * Only nutrients with a real gap are mentioned, and never more than a few at once.
 */
export function adviceForDay(day: DaySummary, week: WeekSummary, profile: DietProfile, index: FoodIndex | null, hour: number): Advice[] {
  const t = dailyTargets(profile);
  const out: Advice[] = [];
  const progress = Math.min(1, Math.max(0.15, (hour - 7) / 13)); // share of the day's eating done by now
  const logged = day.mealCount > 0;

  if (day.unmatched) out.push({ id: 'unmatched', kind: 'attn', text: `${day.unmatched} item${day.unmatched > 1 ? 's' : ''} not recognised yet. Tap the meal to pick a food.` });

  if (logged) {
    // Day-level gaps: only once most of the day has passed, so it isn't nagging at breakfast.
    if (progress >= 0.75) {
      const gaps = (['prot', 'fibre'] as const).filter((k) => (day.totals[k] ?? 0) < t[k] * 0.7);
      for (const k of gaps) {
        const left = Math.max(0, t[k] - (day.totals[k] ?? 0));
        out.push({ id: `gap-${k}`, kind: 'attn', text: `${NUTRIENT[k].label}: ${fmtNutrient(k, left)} to go. Try ${list(ideasFor(k, index, profile))}.` });
      }
      if (day.fiveADay < 3) out.push({ id: 'fiveaday', kind: 'attn', text: `${day.fiveADay} of 5 a day so far. A side of veg or a piece of fruit would help.` });
    }
    // Week-level micronutrient gaps (averages are fairer than single days).
    if (week.loggedDays >= 3) {
      const micro = NUTRIENTS.filter((n) => n.kind === 'target' && (n.group === 'mineral' || n.group === 'vitamin' || n.key === 'omega3'))
        .map((n) => ({ n, pct: (week.avg[n.key] ?? 0) / t[n.key] }))
        .filter((x) => x.pct < 0.7 && x.n.key !== 'vitD')
        .sort((a, b) => a.pct - b.pct)
        .slice(0, 2);
      for (const { n, pct } of micro) {
        out.push({ id: `week-${n.key}`, kind: 'tip', text: `${n.label} has averaged ${Math.round(pct * 100)}% of target this week. Good sources: ${list(ideasFor(n.key, index, profile))}.` });
      }
    }
  }

  // Fluids: behind schedule?
  const expected = day.fluidTargetMl * progress;
  // Not before midday, so it doesn't nag first thing.
  if (hour >= 12 && day.fluidsMl < expected - 400) {
    const bottles = Math.max(1, Math.round((expected - day.fluidsMl) / profile.bottleMl * 2) / 2);
    out.push({ id: 'fluids', kind: 'attn', text: `Fluids are behind: about ${bottles} ${profile.bottleName}${bottles === 1 ? '' : 's'} to catch up.` });
  }

  // Alcohol: hydration and next-day tips. No judgement.
  if (day.alcoholDrinks > 0) {
    const extra = day.alcoholDrinks * WATER_PER_DRINK_ML + (day.alcoholDrinks >= 3 ? WATER_BEFORE_BED_ML : 0);
    out.push({ id: 'alc-water', kind: 'tip', text: `${day.alcoholUnits.toFixed(1)} units today. Aim for an extra ${(extra / 1000).toFixed(1)} L of water: a glass with each drink${day.alcoholDrinks >= 3 ? ' and 500 ml before bed' : ''}.` });
    if (day.alcoholDrinks >= 3) {
      out.push({ id: 'alc-next', kind: 'tip', text: 'Tomorrow: water with electrolytes first thing, then a banana or potatoes (potassium) and eggs on gluten-free toast.' });
      out.push({ id: 'alc-clear', kind: 'tip', text: 'Clear drinks (vodka, gin, white wine) tend to give milder hangovers than dark ones (whisky, red wine, rum).' });
    }
  }
  if (week.units > WEEKLY_UNITS) {
    out.push({ id: 'alc-week', kind: 'tip', text: `${Math.round(week.units)} units this week (NHS guideline: 14, spread out, with some drink-free days).` });
  }

  if (week.glutenMeals > profile.prefs.glutenPerWeek) {
    out.push({ id: 'gluten', kind: 'tip', text: `${week.glutenMeals} meals with gluten this week (you said about ${profile.prefs.glutenPerWeek} is fine). Gluten-free swaps: gf bread, gf pasta, rice, potatoes.` });
  }
  if (day.lactoseItems > 0 && profile.prefs.avoidLactose) {
    out.push({ id: 'lactose', kind: 'tip', text: `${day.lactoseItems} item${day.lactoseItems > 1 ? 's' : ''} with lactose today.` });
  }

  const month = new Date().getMonth();
  if (month >= 9 || month <= 2) {
    // How much vitamin D your daily tablet gives (per100 is 100 × one tablet).
    const supp = profile.supplementId ? index?.byId.get(profile.supplementId) : undefined;
    const suppD = (supp?.per100.vitD ?? 0) / 100;
    if (!supp) out.push({ id: 'vitd', kind: 'tip', text: 'October to March: the NHS advises a 10 µg vitamin D supplement every day.' });
    else if (suppD < 10) out.push({ id: 'vitd', kind: 'tip', text: `October to March: the NHS advises 10 µg of vitamin D a day. Your ${supp.name} gives about ${suppD} µg, so an extra vitamin D tablet is worth considering.` });
    else if (!day.supplementTaken && hour >= 12 && hour < 24) out.push({ id: 'vitd', kind: 'tip', text: `Your ${supp.name} covers the 10 µg of vitamin D the NHS advises in winter. Tick it off once you've taken it.` });
  }

  if (logged && progress >= 0.75 && (day.totals.prot ?? 0) >= t.prot && (day.totals.fibre ?? 0) >= t.fibre) {
    out.push({ id: 'good', kind: 'good', text: 'Protein and fibre both hit today. Nice work.' });
  }
  return out;
}
