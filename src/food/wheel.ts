/**
 * The nutrient wheel: twelve things worth hitting each day, each as a share of its target.
 * Used for a single day and for a week's average (over the days you logged).
 */
import type { Nutrients } from '../types';
import type { DaySummary } from './analysis';
import { NUTRIENT } from './nutrients';

export interface Spoke {
  key: string;
  short: string;
  label: string;
  value: number;
  target: number;
  unit: string;
  decimals: number;
  hint?: string;
  /** value / target (not capped) */
  pct: number;
}

export interface WheelInput { totals: Nutrients; fiveADay: number; fluidsMl: number; fluidTargetMl: number }

/**
 * Order matters for layout: the spokes nearest 3 and 9 o'clock get the shortest labels,
 * so nothing runs off the edge on a phone.
 */
const SPOKES: { key: string; short: string }[] = [
  { key: 'prot', short: 'Protein' },
  { key: 'fibre', short: 'Fibre' },
  { key: 'fluids', short: 'Water' },
  { key: 'fiveADay', short: '5 a day' },
  { key: 'folate', short: 'Folate' },
  { key: 'iron', short: 'Iron' },
  { key: 'calcium', short: 'Calcium' },
  { key: 'potassium', short: 'Potassium' },
  { key: 'vitC', short: 'Vit C' },
  { key: 'vitD', short: 'Vit D' },
  { key: 'b12', short: 'B12' },
  { key: 'iodine', short: 'Iodine' },
];

export const SPOKE_COUNT = SPOKES.length;

export function spokesFor(input: WheelInput, targets: Record<string, number>): Spoke[] {
  return SPOKES.map(({ key, short }) => {
    if (key === 'fluids') {
      const value = input.fluidsMl / 1000;
      const target = input.fluidTargetMl / 1000;
      return { key, short, label: 'Water and drinks', value, target, unit: 'L', decimals: 1, pct: target ? value / target : 0, hint: 'A Hydro Flask is 0.62 L. Tea, coffee and soft drinks count too.' };
    }
    if (key === 'fiveADay') {
      const value = input.fiveADay;
      return { key, short, label: '5 a day', value, target: 5, unit: 'portions', decimals: 1, pct: value / 5, hint: 'Fruit, veg, beans and lentils. A portion is 80 g (30 g dried fruit).' };
    }
    const n = NUTRIENT[key];
    const value = input.totals[key] ?? 0;
    const target = targets[key] ?? 0;
    return { key, short, label: n.label, value, target, unit: n.unit, decimals: n.decimals, hint: n.hint, pct: target ? value / target : 0 };
  });
}

export function dayWheel(d: DaySummary): WheelInput {
  return { totals: d.totals, fiveADay: d.fiveADay, fluidsMl: d.fluidsMl, fluidTargetMl: d.fluidTargetMl };
}

/** Average of the days that have food logged, or null if none do. */
export function averageWheel(days: DaySummary[]): WheelInput | null {
  const logged = days.filter((d) => d.mealCount > 0);
  if (!logged.length) return null;
  const n = logged.length;
  const totals: Nutrients = {};
  for (const d of logged) for (const k in d.totals) totals[k] = (totals[k] ?? 0) + (d.totals[k] ?? 0) / n;
  const avg = (f: (d: DaySummary) => number) => logged.reduce((s, d) => s + f(d), 0) / n;
  return { totals, fiveADay: avg((d) => d.fiveADay), fluidsMl: avg((d) => d.fluidsMl), fluidTargetMl: avg((d) => d.fluidTargetMl) };
}

export function hitCount(spokes: Spoke[]): number {
  return spokes.filter((s) => s.pct >= 1).length;
}

export function fmtSpoke(s: Spoke, v = s.value): string {
  const r = Math.round(v * 10 ** s.decimals) / 10 ** s.decimals;
  return r.toLocaleString('en-GB', { maximumFractionDigits: s.decimals });
}
