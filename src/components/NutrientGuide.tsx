import { useEffect, useRef, useState } from 'react';
import type { Nutrients } from '../types';
import { GUIDE, GUIDE_GROUPS } from '../food/guide';
import { NUTRIENT, fmtNutrient } from '../food/nutrients';
import { fmtSpoke, type Spoke } from '../food/wheel';
import { Bar } from './NutrientBits';
import { Icon } from './Icon';

interface Props {
  /** "Today", "Sat 5 Dec" or "Average logged day · This week" */
  subtitle: string;
  spokes: Spoke[];
  totals: Nutrients;
  targets: Record<string, number>;
  /** Alcohol line, e.g. "2.1 units today · 6 of 14 this week" */
  alcoholLine: string;
  /** Open this one first (the tapped wheel segment) */
  focus?: string | null;
  onClose: () => void;
}

type Status = { label: string; cls: 'hit' | 'near' | 'low' | 'over' | 'ok' };

function targetStatus(value: number, target: number, upper?: number): Status {
  if (upper && value > upper) return { label: 'Quite high', cls: 'over' };
  const pct = target ? value / target : 0;
  if (pct >= 1) return { label: 'Target hit', cls: 'hit' };
  if (pct >= 0.7) return { label: 'Nearly there', cls: 'near' };
  return { label: 'Under target', cls: 'low' };
}

function limitStatus(value: number, limit: number): Status {
  const pct = limit ? value / limit : 0;
  if (pct > 1) return { label: 'Over limit', cls: 'over' };
  if (pct > 0.85) return { label: 'Near limit', cls: 'near' };
  return { label: 'Under limit', cls: 'ok' };
}

function energyStatus(value: number, target: number): Status {
  const pct = target ? value / target : 0;
  if (pct > 1.1) return { label: 'Over target', cls: 'over' };
  if (pct >= 0.9) return { label: 'On target', cls: 'hit' };
  return { label: 'Under target', cls: 'low' };
}

interface RowData {
  key: string;
  label: string;
  /** "62 / 91 g" */
  amount: string;
  value: number;
  target: number;
  kind: 'target' | 'limit' | 'info';
  status?: Status;
}

/**
 * The nutrient guide: every nutrient with today's (or the week's average) amount, what it does,
 * and what too little or too much looks like. Opened from the ⓘ on the wheel card.
 */
export default function NutrientGuide({ subtitle, spokes, totals, targets, alcoholLine, focus, onClose }: Props) {
  const [open, setOpen] = useState<Set<string>>(() => new Set(focus ? [focus] : []));
  const swipeStart = useRef<number | null>(null);
  const focusRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Let the sheet's slide-up start, then bring the tapped nutrient into view.
    const t = setTimeout(() => focusRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 120);
    return () => clearTimeout(t);
  }, []);

  const toggle = (key: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const wheelRows: RowData[] = spokes.map((s) => {
    const unit = s.unit === 'portions' ? ' portions' : ` ${s.unit}`;
    return {
      key: s.key,
      label: s.label,
      amount: `${fmtSpoke(s)} / ${fmtSpoke(s, s.target)}${unit}`,
      value: s.value,
      target: s.target,
      kind: 'target',
      status: targetStatus(s.value, s.target, GUIDE[s.key]?.upper),
    };
  });

  const nutrientRow = (key: string): RowData => {
    const n = NUTRIENT[key];
    const value = totals[key] ?? 0;
    const target = targets[key] ?? 0;
    const status = key === 'kcal' ? energyStatus(value, target) : n.kind === 'limit' ? limitStatus(value, target) : targetStatus(value, target, GUIDE[key]?.upper);
    const v = fmtNutrient(key, value).replace(` ${n.unit}`, '');
    return { key, label: n.kind === 'limit' ? `${n.label} (limit)` : n.label, amount: `${v} / ${fmtNutrient(key, target)}`, value, target, kind: n.kind, status };
  };

  const renderRow = (r: RowData) => {
    const g = GUIDE[r.key];
    const isOpen = open.has(r.key);
    const n = NUTRIENT[r.key];
    const sources = g?.sources ?? n?.hint ?? spokes.find((s) => s.key === r.key)?.hint;
    const overUpper = g?.upper !== undefined && r.value > g.upper;
    return (
      <div key={r.key} className={`ng-item ${isOpen ? 'open' : ''}`} ref={r.key === focus ? focusRef : undefined}>
        <button className="ng-row" onClick={() => toggle(r.key)} aria-expanded={isOpen}>
          <span className="ng-label">{r.label}</span>
          {r.status && <span className={`ng-pill ${r.status.cls}`}>{r.status.label}</span>}
          <span className="ng-amount">{r.amount}</span>
          <Icon name="down" size={16} />
          {r.target > 0 && <Bar value={r.value} target={r.target} kind={r.kind} />}
        </button>
        {isOpen && g && (
          <div className="ng-body">
            <p className="ng-does">{g.does}</p>
            <div className="ng-side low"><b>Too little</b>{g.low}</div>
            <div className="ng-side high"><b>Too much</b>{g.high}</div>
            {overUpper && (
              <div className="ng-warn">
                This is above the {fmtNutrient(r.key, g.upper)} a day the NHS says is unlikely to cause harm. Food alone rarely gets there, so check supplements and fortified foods. One day is not a worry.
              </div>
            )}
            {sources && <div className="ng-sources"><b>{g.sourcesLabel ?? 'Good sources'}</b>{sources}</div>}
          </div>
        )}
      </div>
    );
  };

  const alcohol = (
    <div key="alcohol" className={`ng-item ${open.has('alcohol') ? 'open' : ''}`}>
      <button className="ng-row" onClick={() => toggle('alcohol')} aria-expanded={open.has('alcohol')}>
        <span className="ng-label">Alcohol</span>
        <span className="ng-amount">{alcoholLine}</span>
        <Icon name="down" size={16} />
      </button>
      {open.has('alcohol') && (
        <div className="ng-body">
          <p className="ng-does">{GUIDE.alcohol.does}</p>
          <div className="ng-side high"><b>Too much</b>{GUIDE.alcohol.high}</div>
          <div className="ng-sources"><b>{GUIDE.alcohol.sourcesLabel}</b>{GUIDE.alcohol.sources}</div>
        </div>
      )}
    </div>
  );

  const close = () => onClose();
  const allKeys = [...wheelRows.map((r) => r.key), ...GUIDE_GROUPS.flatMap((g) => g.keys), 'alcohol'];
  const allOpen = open.size >= allKeys.length;

  return (
    <div className="sheet-backdrop" onClick={close}>
      <div className="sheet nguide" onClick={(e) => e.stopPropagation()}>
        <div
          className="sheet-head"
          onTouchStart={(e) => (swipeStart.current = e.touches[0].clientY)}
          onTouchEnd={(e) => {
            const start = swipeStart.current;
            swipeStart.current = null;
            if (start !== null && e.changedTouches[0].clientY - start > 70) close();
          }}
        >
          <div className="sheet-handle" />
          <div className="sheet-top">
            <div className="meal-title">
              Nutrient guide
              <div className="ng-sub">{subtitle}</div>
            </div>
            <button className="close-btn" onClick={close} aria-label="Close"><Icon name="x" size={22} /></button>
          </div>
        </div>

        <div className="ng-intro">
          <span>Tap a nutrient to see what it does for you, and what too little or too much looks like.</span>
          <button className="tips-more" onClick={() => setOpen(allOpen ? new Set() : new Set(allKeys))}>{allOpen ? 'Close all' : 'Open all'}</button>
        </div>

        <div className="ng-group-title">On the wheel</div>
        {wheelRows.map(renderRow)}

        {GUIDE_GROUPS.map((grp) => (
          <div key={grp.title}>
            <div className="ng-group-title">{grp.title}</div>
            {grp.keys.map((k) => renderRow(nutrientRow(k)))}
            {grp.title.startsWith('More') && alcohol}
          </div>
        ))}

        <p className="hint ng-foot">
          Targets are UK reference intakes (NHS and SACN) worked out for you from Diet settings. "Quite high" means above the daily amount the NHS says is unlikely to cause harm, a level mostly written with supplements in mind.
          This is a guide for balancing your meals, not medical advice: talk to a GP or pharmacist about symptoms or supplements.
        </p>
      </div>
    </div>
  );
}
