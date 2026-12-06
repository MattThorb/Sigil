/** Amounts in a food's own units: "1 pack", "2 slices", "½ pint", for the meal sheet. */
import type { Food } from './foods';

const FRACTIONS: Record<string, string> = { '0.25': '¼', '0.5': '½', '0.75': '¾' };

export function plural(unit: string, n: number): string {
  if (n <= 1) return unit;
  if (/(s|sh|ch|x)$/.test(unit)) return `${unit}es`;
  if (/[^aeiou]y$/.test(unit)) return `${unit.slice(0, -1)}ies`;
  if (unit === 'half') return 'halves';
  return `${unit}s`;
}

/** 1.5 → "1½", 0.25 → "¼", 2 → "2". */
export function fmtCount(n: number): string {
  const whole = Math.floor(n + 1e-9);
  const frac = FRACTIONS[String(Math.round((n - whole) * 4) / 4)];
  if (frac) return whole ? `${whole}${frac}` : frac;
  return Number.isInteger(Math.round(n * 10) / 10) ? String(Math.round(n)) : n.toFixed(1);
}

/** The food's units other than plain g/ml, default unit first and "pack" next. */
function namedUnits(food: Food): [string, number][] {
  const all = Object.entries(food.units).filter(([u, g]) => u !== 'g' && u !== 'ml' && g > 0);
  const rank = (u: string) => (u === food.unit ? 0 : u === 'pack' ? 1 : 2);
  return all.sort((a, b) => rank(a[0]) - rank(b[0]));
}

/** "1 pack", "2 slices", "≈1.3 portions"; '' when it wouldn't help (no units, or far off any). */
export function describeAmount(food: Food, grams: number): string {
  if (grams <= 0) return '';
  const units = namedUnits(food);
  // A whole number or quarter of some unit, preferring the default unit, then the pack.
  for (const [u, size] of units) {
    const n = grams / size;
    if (n >= 0.25 && n <= 20 && Math.abs(n * 4 - Math.round(n * 4)) < 0.04) {
      const q = Math.round(n * 4) / 4;
      return `${fmtCount(q)} ${plural(u, q)}`;
    }
  }
  const def = units[0];
  if (!def) return '';
  const n = grams / def[1];
  return n >= 0.2 && n <= 20 ? `≈${fmtCount(n)} ${plural(def[0], n)}` : '';
}

export interface QuickAmount { label: string; grams: number }

/** One-tap amounts for a food row: ½, 1 and 2 of its default unit, plus the whole pack when it's different. */
export function quickAmounts(food: Food): QuickAmount[] {
  const size = food.units[food.unit];
  if (!size || food.unit === 'g' || food.unit === 'ml') return [];
  const unit = food.unit;
  const out: QuickAmount[] = [
    { label: `½ ${unit}`, grams: Math.round(size / 2) },
    { label: `1 ${unit}`, grams: Math.round(size) },
    { label: `2 ${plural(unit, 2)}`, grams: Math.round(size * 2) },
  ];
  const pack = food.units.pack;
  if (pack && unit !== 'pack' && Math.abs(pack - size) > 1) {
    // A pouch of 2 servings: the "2" button is the whole pack, so say so.
    if (Math.abs(pack - size * 2) <= 1) out[2].label = `2 ${plural(unit, 2)} (pack)`;
    else out.push({ label: 'Whole pack', grams: Math.round(pack) });
  }
  return out;
}
