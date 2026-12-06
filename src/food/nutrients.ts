/**
 * Nutrients we track, their units, and daily targets.
 * Targets follow UK guidance (SACN / NHS reference intakes, adult men 19–64) unless noted.
 * They are estimates for motivation, not medical advice.
 */
import type { DietProfile, Nutrients } from '../types';

export type NutrientKind = 'target' | 'limit' | 'info';
export type NutrientGroup = 'energy' | 'macro' | 'mineral' | 'vitamin' | 'other';

export interface NutrientDef {
  key: string;
  label: string;
  unit: string;
  group: NutrientGroup;
  /** target: aim to reach it; limit: stay under it; info: shown but not scored */
  kind: NutrientKind;
  decimals: number;
  /** Why it matters / good sources, shown in the details list */
  hint?: string;
}

export const NUTRIENTS: NutrientDef[] = [
  { key: 'kcal', label: 'Energy', unit: 'kcal', group: 'energy', kind: 'target', decimals: 0 },
  { key: 'prot', label: 'Protein', unit: 'g', group: 'macro', kind: 'target', decimals: 0, hint: 'Chicken, eggs, tofu, beans, lentils, Greek-style soya yoghurt' },
  { key: 'carb', label: 'Carbs', unit: 'g', group: 'macro', kind: 'target', decimals: 0 },
  { key: 'fibre', label: 'Fibre', unit: 'g', group: 'macro', kind: 'target', decimals: 0, hint: 'Oats, beans, lentils, fruit, veg, potatoes with skin, brown rice' },
  { key: 'fat', label: 'Fat', unit: 'g', group: 'macro', kind: 'target', decimals: 0 },
  { key: 'sat', label: 'Saturated fat', unit: 'g', group: 'macro', kind: 'limit', decimals: 0 },
  { key: 'sugar', label: 'Sugars', unit: 'g', group: 'macro', kind: 'limit', decimals: 0 },
  { key: 'salt', label: 'Salt', unit: 'g', group: 'macro', kind: 'limit', decimals: 1 },
  { key: 'omega3', label: 'Omega-3', unit: 'g', group: 'macro', kind: 'target', decimals: 1, hint: 'Walnuts, chia, ground flaxseed, rapeseed oil, soya beans' },
  { key: 'potassium', label: 'Potassium', unit: 'mg', group: 'mineral', kind: 'target', decimals: 0, hint: 'Potatoes, bananas, beans, spinach, avocado' },
  { key: 'calcium', label: 'Calcium', unit: 'mg', group: 'mineral', kind: 'target', decimals: 0, hint: 'Fortified soya milk, tofu, cheese, kale, white bread (fortified)' },
  { key: 'magnesium', label: 'Magnesium', unit: 'mg', group: 'mineral', kind: 'target', decimals: 0, hint: 'Nuts, seeds, wholegrains, spinach, dark chocolate' },
  { key: 'iron', label: 'Iron', unit: 'mg', group: 'mineral', kind: 'target', decimals: 1, hint: 'Red meat, fortified cereals, lentils, beans' },
  { key: 'zinc', label: 'Zinc', unit: 'mg', group: 'mineral', kind: 'target', decimals: 1, hint: 'Meat, pumpkin seeds, cashews, chickpeas' },
  { key: 'iodine', label: 'Iodine', unit: 'µg', group: 'mineral', kind: 'target', decimals: 0, hint: 'Eggs, iodine-fortified soya milk (Alpro), cheese. Low without dairy or seafood' },
  { key: 'selenium', label: 'Selenium', unit: 'µg', group: 'mineral', kind: 'target', decimals: 0, hint: 'Brazil nuts (1–2 a day is plenty), eggs, meat' },
  { key: 'vitA', label: 'Vitamin A', unit: 'µg', group: 'vitamin', kind: 'target', decimals: 0, hint: 'Carrots, sweet potato, spinach, eggs' },
  { key: 'vitC', label: 'Vitamin C', unit: 'mg', group: 'vitamin', kind: 'target', decimals: 0, hint: 'Peppers, oranges, kiwi, broccoli, berries' },
  { key: 'vitD', label: 'Vitamin D', unit: 'µg', group: 'vitamin', kind: 'target', decimals: 1, hint: 'Hard to get from food. NHS: 10 µg supplement daily, October to March' },
  { key: 'folate', label: 'Folate', unit: 'µg', group: 'vitamin', kind: 'target', decimals: 0, hint: 'Leafy greens, broccoli, chickpeas, fortified cereals' },
  { key: 'b12', label: 'Vitamin B12', unit: 'µg', group: 'vitamin', kind: 'target', decimals: 1, hint: 'Meat, eggs, fortified soya milk and cereals' },
  { key: 'alcohol', label: 'Alcohol', unit: 'g', group: 'other', kind: 'info', decimals: 0 },
];

export const NUTRIENT = Object.fromEntries(NUTRIENTS.map((n) => [n.key, n])) as Record<string, NutrientDef>;

export const DEFAULT_PROFILE: DietProfile = {
  age: 25,
  heightCm: 180,
  weightKg: 70,
  sex: 'male',
  activity: 1.375,
  goal: 'maintain',
  proteinPerKg: 1.3,
  prefs: {
    avoidSpicy: true,
    avoidSeafood: true,
    avoidGarlicOnion: true,
    glutenPerWeek: 4,
    avoidLactose: true,
    cheeseOk: true,
  },
  bottleMl: 621,
  bottleName: 'Hydro Flask',
  milkFoodId: 'alpro-soya',
  cerealMilkMl: 75,
  drinkMilkMl: 30,
  workLunchDays: [0, 1, 2],
  supplementId: 'boots-az',
};

/** Resting energy (Mifflin-St Jeor) × activity, adjusted for the goal. */
export function energyTarget(p: DietProfile): number {
  const bmr = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'male' ? 5 : -161);
  const tdee = bmr * p.activity;
  const adj = p.goal === 'lose' ? -400 : p.goal === 'gain' ? 300 : 0;
  return Math.round((tdee + adj) / 50) * 50;
}

/** Daily targets (for "target" nutrients) and limits (for "limit" nutrients). */
export function dailyTargets(p: DietProfile): Record<string, number> {
  const kcal = energyTarget(p);
  const male = p.sex === 'male';
  return {
    kcal,
    prot: Math.round(p.weightKg * p.proteinPerKg),
    carb: Math.round((kcal * 0.5) / 4), // about half of energy
    fibre: 30,
    fat: Math.round((kcal * 0.33) / 9), // about a third of energy
    sat: male ? 30 : 20,
    sugar: 90, // total sugars reference intake (free sugars should stay under 30 g)
    salt: 6,
    omega3: male ? 1.6 : 1.1, // ALA adequate intake (no UK figure)
    potassium: 3500,
    calcium: 700,
    magnesium: male ? 300 : 270,
    iron: male ? 8.7 : 14.8,
    zinc: male ? 9.5 : 7,
    iodine: 140,
    selenium: male ? 75 : 60,
    vitA: male ? 700 : 600,
    vitC: 40,
    vitD: 10,
    folate: 200,
    b12: 1.5,
  };
}

/** Fluids from drinks (food supplies roughly the other 20%). */
export const FLUID_TARGET_ML = 2000;
/** Extra water per alcoholic drink, plus a glass before bed after a night out. */
export const WATER_PER_DRINK_ML = 250;
export const WATER_BEFORE_BED_ML = 500;

/** UK low-risk guideline: no more than 14 units a week, spread over 3+ days. */
export const WEEKLY_UNITS = 14;
/** 1 UK unit = 10 ml (about 7.9 g) of pure alcohol. */
export const GRAMS_PER_UNIT = 7.9;

export function fmtNutrient(key: string, value: number | undefined): string {
  const def = NUTRIENT[key];
  if (value === undefined || !Number.isFinite(value)) return '–';
  const d = def?.decimals ?? 0;
  const v = d ? value.toFixed(d) : Math.round(value).toLocaleString('en-GB');
  return def ? `${v} ${def.unit}` : v;
}

export function addNutrients(into: Nutrients, per100: Nutrients, grams: number): Nutrients {
  const f = grams / 100;
  for (const k in per100) {
    const v = per100[k];
    if (v === undefined || v === null || !Number.isFinite(v)) continue;
    into[k] = (into[k] ?? 0) + v * f;
  }
  return into;
}
