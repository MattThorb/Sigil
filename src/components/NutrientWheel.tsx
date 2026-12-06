import { useEffect, useRef, useState } from 'react';
import { fmtSpoke, type Spoke } from '../food/wheel';
import { Icon } from './Icon';

interface Props {
  spokes: Spoke[];
  /** Energy for the centre: value and target in kcal */
  kcal: number;
  kcalTarget: number;
  /** Small version for the week strip: no labels or centre text */
  mini?: boolean;
  /** Dimmed, for days with nothing logged */
  empty?: boolean;
  selected?: string | null;
  onSelect?: (key: string | null) => void;
  animate?: boolean;
  /** Text under the kcal number (full size only) */
  centreSub?: string;
}

// Geometry, in viewBox units. Angles are degrees clockwise from 12 o'clock.
const R0 = 58;
const R1 = 112;
const R_LABEL = 125;
const R_CORE = 46;
const R_RING = 51;
const MINI = { r0: 36, r1: 112, core: 26, ring: 31 };

const pt = (r: number, a: number) => {
  const rad = (a * Math.PI) / 180;
  return [r * Math.sin(rad), -r * Math.cos(rad)] as const;
};

function wedge(a0: number, a1: number, r0: number, r1: number): string {
  const [x0, y0] = pt(r0, a0);
  const [x1, y1] = pt(r1, a0);
  const [x2, y2] = pt(r1, a1);
  const [x3, y3] = pt(r0, a1);
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M${x0.toFixed(2)},${y0.toFixed(2)}L${x1.toFixed(2)},${y1.toFixed(2)}A${r1},${r1} 0 ${large} 1 ${x2.toFixed(2)},${y2.toFixed(2)}L${x3.toFixed(2)},${y3.toFixed(2)}A${r0},${r0} 0 ${large} 0 ${x0.toFixed(2)},${y0.toFixed(2)}Z`;
}

/** Eases the fill levels from their last values to the new ones. */
function useTween(target: number[], on: boolean, ms = 650): number[] {
  const [vals, setVals] = useState(target);
  const from = useRef(target);
  const key = target.map((v) => v.toFixed(3)).join(',');
  useEffect(() => {
    if (!on || typeof requestAnimationFrame === 'undefined') {
      from.current = target;
      setVals(target);
      return;
    }
    const start = performance.now();
    const a = from.current.length === target.length ? from.current : target.map(() => 0);
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const e = 1 - (1 - t) ** 3;
      const cur = target.map((v, i) => a[i] + (v - a[i]) * e);
      from.current = cur;
      setVals(cur);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, on]);
  return vals;
}

export default function NutrientWheel({ spokes, kcal, kcalTarget, mini, empty, selected, onSelect, animate = true, centreSub }: Props) {
  const n = spokes.length;
  const span = 360 / n;
  const g = mini ? MINI : { r0: R0, r1: R1, core: R_CORE, ring: R_RING };
  const levels = useTween([...spokes.map((s) => Math.min(1, Math.max(0, s.pct))), Math.min(1, kcalTarget ? kcal / kcalTarget : 0)], animate && !mini);
  const kcalLevel = levels[n];
  const ringLen = 2 * Math.PI * g.ring;
  const box = mini ? 116 : 168;

  return (
    <svg
      className={`nwheel ${mini ? "mini" : ""} ${empty ? "nw-empty" : ""} ${selected ? "has-sel" : ""}`}
      viewBox={mini ? `-${box} -${box} ${box * 2} ${box * 2}` : `-${box} -150 ${box * 2} 300`}
      role={mini ? 'img' : 'group'}
      aria-label={mini ? undefined : 'Nutrient wheel'}
    >
      {spokes.map((s, i) => {
        const a0 = i * span;
        const a1 = a0 + span;
        const lvl = levels[i];
        const hit = s.pct >= 1;
        const rFill = g.r0 + (g.r1 - g.r0) * lvl;
        const mid = a0 + span / 2;
        const [lx, ly] = pt(R_LABEL, mid);
        const anchor = Math.abs(lx) < 12 ? 'middle' : lx > 0 ? 'start' : 'end';
        const pctText = `${Math.round(s.pct * 100)}%`;
        return (
          <g
            key={s.key}
            className={`spoke ${hit ? 'hit' : ''} ${selected === s.key ? 'sel' : ''}`}
            onClick={onSelect ? () => onSelect(selected === s.key ? null : s.key) : undefined}
            onKeyDown={onSelect ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(selected === s.key ? null : s.key)) : undefined}
            role={onSelect ? 'button' : undefined}
            tabIndex={onSelect ? 0 : undefined}
            aria-label={`${s.label}: ${pctText} of target${hit ? ', hit' : ''}`}
          >
            <path className="spoke-bg" d={wedge(a0, a1, g.r0, g.r1)} />
            {lvl > 0.005 && <path className="spoke-fill" d={wedge(a0, a1, g.r0, rFill)} />}
            {!mini && hit && (() => {
              const [tx, ty] = pt(g.r1 - 9, mid);
              return <circle className="spoke-tick" cx={tx} cy={ty} r={3.2} />;
            })()}
            {!mini && (
              <text className="spoke-label" x={lx} y={ly} textAnchor={anchor} dominantBaseline="middle">
                {s.short}
              </text>
            )}
          </g>
        );
      })}

      <circle className="wheel-core" r={g.core} />
      <circle className="wheel-ring-bg" r={g.ring} />
      <circle
        className={`wheel-ring ${kcalLevel >= 0.999 ? 'full' : ''}`}
        r={g.ring}
        strokeDasharray={`${(ringLen * kcalLevel).toFixed(2)} ${ringLen.toFixed(2)}`}
        transform="rotate(-90)"
      />
      {!mini && (
        <>
          <text className="wheel-kcal" y={-2} textAnchor="middle">{Math.round(kcal).toLocaleString('en-GB')}</text>
          <text className="wheel-kcal-sub" y={15} textAnchor="middle">{centreSub ?? `of ${kcalTarget.toLocaleString('en-GB')} kcal`}</text>
        </>
      )}
    </svg>
  );
}

/** The line under a wheel: details of the tapped segment, or how many targets are hit. */
export function WheelCaption({ spokes, selected, prefix, onInfo }: { spokes: Spoke[]; selected: string | null; prefix?: string; onInfo?: () => void }) {
  const s = selected ? spokes.find((x) => x.key === selected) : undefined;
  if (!s) {
    const hit = spokes.filter((x) => x.pct >= 1).length;
    return (
      <div className="wheel-caption">
        {prefix ? `${prefix} · ` : ''}<b>{hit}</b> of {spokes.length} targets hit<span className="wc-tap"> · tap a segment for details</span>
      </div>
    );
  }
  const unit = s.unit === 'portions' ? '' : ` ${s.unit}`;
  return (
    <div className="wheel-caption sel">
      <b>{s.label}</b> {fmtSpoke(s)} of {fmtSpoke(s, s.target)}{unit} · {Math.round(s.pct * 100)}%{s.pct >= 1 ? ' ✓' : ''}
      {s.pct < 1 && s.hint && <div className="wc-hint">{s.hint}</div>}
      {onInfo && <button className="wc-more" onClick={onInfo}>More about {/^Vitamin/.test(s.label) ? s.label : s.label.toLowerCase()} ›</button>}
    </div>
  );
}

/** The small ⓘ in the top-right corner of a wheel card: opens the nutrient guide. */
export function GuideButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="icon-btn guide-btn" onClick={onClick} aria-label="Nutrient guide: what each one does" title="Nutrient guide">
      <Icon name="info" size={20} />
    </button>
  );
}
