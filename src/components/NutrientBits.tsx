import type { Nutrients } from '../types';
import { NUTRIENTS, fmtNutrient } from '../food/nutrients';

/** A thin progress bar: gold filling, green once a target is hit, amber/red as a limit gets close or is passed. */
export function Bar({ value, target, kind, big }: { value: number; target: number; kind: 'target' | 'limit' | 'info'; big?: boolean }) {
  const pct = target > 0 ? value / target : 0;
  const cls = kind === 'limit' ? (pct > 1 ? 'over' : pct > 0.85 ? 'near' : 'ok') : pct >= 1 ? 'hit' : '';
  return (
    <span className={`nbar ${big ? 'big' : ''} ${kind} ${cls}`}>
      <span style={{ width: `${Math.min(1, pct) * 100}%` }} />
    </span>
  );
}

/** Every nutrient with its target, as a list. Doubles as the table view of the wheel. */
export function NutrientTable({ totals, targets, title, note }: { totals: Nutrients; targets: Record<string, number>; title: string; note?: string }) {
  return (
    <details className="nutri-details">
      <summary>{title}</summary>
      {(['macro', 'mineral', 'vitamin'] as const).map((g) => (
        <div key={g} className="nutri-group">
          <div className="nutri-group-title">{g === 'macro' ? 'Macros' : g === 'mineral' ? 'Minerals' : 'Vitamins'}</div>
          {NUTRIENTS.filter((n) => n.group === g).map((n) => (
            <div key={n.key} className="nutri-row" title={n.hint}>
              <span className="nr-label">{n.label}{n.kind === 'limit' ? <small> limit</small> : null}</span>
              <span className="nr-num">{fmtNutrient(n.key, totals[n.key] ?? 0)} <small>/ {fmtNutrient(n.key, targets[n.key])}</small></span>
              <Bar value={totals[n.key] ?? 0} target={targets[n.key]} kind={n.kind} />
            </div>
          ))}
        </div>
      ))}
      <p className="hint">{note ?? 'Values for some foods are missing a few micronutrients, so treat small numbers as a rough guide.'}</p>
    </details>
  );
}
