import { useState } from 'react';
import { friendlyDate } from '../food/analysis';

export interface TrendPoint {
  date: string;
  /** That day's amount, or null when nothing was logged */
  value: number | null;
  /** Average of the logged days in the 7 days up to this one, or null when none were logged */
  avg: number | null;
}

interface Props {
  title: string;
  unit: string;
  target: number;
  decimals?: number;
  points: TrendPoint[];
  /** Phrase for the target line: "target" or "limit" */
  targetWord?: string;
  /** Turn a day's dot green when it reaches the target (not for energy, where over isn't better) */
  hitAbove?: boolean;
}

const W = 320;
const H = 104;
const PAD = { l: 6, r: 6, t: 8, b: 18 };

/**
 * One measure over the last few weeks: each logged day as a dot, the 7-day average as a line, and the target as a
 * dashed line. Each chart has its own scale (they're different units), so they sit as small multiples.
 */
export default function TrendChart({ title, unit, target, decimals = 0, points, targetWord = 'target', hitAbove = true }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const fmt = (v: number) => (Math.round(v * 10 ** decimals) / 10 ** decimals).toLocaleString('en-GB', { maximumFractionDigits: decimals });
  const u = unit ? ` ${unit}` : '';
  const vals = points.flatMap((p) => [p.value ?? 0, p.avg ?? 0]);
  const max = Math.max(target * 1.25, ...vals) || 1;
  const n = points.length;
  const x = (i: number) => PAD.l + ((W - PAD.l - PAD.r) * i) / Math.max(1, n - 1);
  const y = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / max);

  // The 7-day line, broken where there's no average yet.
  let d = '';
  points.forEach((p, i) => {
    if (p.avg === null) return;
    const prev = points[i - 1];
    d += `${!prev || prev.avg === null ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.avg).toFixed(1)}`;
  });

  const last = [...points].reverse().find((p) => p.avg !== null);
  const weekAgo = points.length > 7 ? points[points.length - 8] : undefined;
  const change = last?.avg != null && weekAgo?.avg != null ? last.avg - weekAgo.avg : null;
  const h = hover !== null ? points[hover] : null;

  return (
    <div className="trend">
      <div className="trend-head">
        <span className="trend-title">{title}</span>
        <span className="trend-now">
          {last?.avg != null ? <><b>{fmt(last.avg)}</b>{u} a day</> : 'Nothing logged'}
          {change !== null && Math.abs(change) >= 10 ** -decimals && (
            <small> · {change > 0 ? '↑' : '↓'} {fmt(Math.abs(change))} on the week before</small>
          )}
        </span>
      </div>
      <div className="trend-plot">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: 7-day average ${last?.avg != null ? fmt(last.avg) + u : 'not available'}, ${targetWord} ${fmt(target)}${u}`} onPointerLeave={() => setHover(null)}>
          <line className="trend-base" x1={PAD.l} x2={W - PAD.r} y1={y(0)} y2={y(0)} />
          <line className="trend-target" x1={PAD.l} x2={W - PAD.r} y1={y(target)} y2={y(target)} />
          <text className="trend-tlabel" x={W - PAD.r} y={y(target) - 4} textAnchor="end">{targetWord} {fmt(target)}{u}</text>
          {points.map((p, i) => p.value !== null && (
            <circle key={p.date} className={`trend-dot ${hitAbove && p.value >= target ? 'hit' : ''}`} cx={x(i)} cy={y(p.value)} r={3} />
          ))}
          <path className="trend-line" d={d} />
          {h && hover !== null && (
            <>
              <line className="trend-cross" x1={x(hover)} x2={x(hover)} y1={PAD.t - 4} y2={y(0)} />
              {h.avg !== null && <circle className="trend-avg-dot" cx={x(hover)} cy={y(h.avg)} r={4} />}
            </>
          )}
          {/* Hit areas: a full-height strip per day, much wider than the dots. */}
          {points.map((p, i) => (
            <rect
              key={p.date}
              className="trend-hit"
              x={x(i) - (W - PAD.l - PAD.r) / Math.max(1, n - 1) / 2}
              width={(W - PAD.l - PAD.r) / Math.max(1, n - 1)}
              y={0}
              height={H}
              onPointerEnter={() => setHover(i)}
              onPointerDown={() => setHover(i)}
            />
          ))}
          <text className="trend-xlabel" x={PAD.l} y={H - 4}>{points.length ? shortDate(points[0].date) : ''}</text>
          <text className="trend-xlabel" x={W - PAD.r} y={H - 4} textAnchor="end">Today</text>
        </svg>
        {h && hover !== null && (
          <div className={`trend-tip ${hover > n / 2 ? 'left' : ''}`} style={{ left: `${(x(hover) / W) * 100}%` }}>
            <b>{friendlyDate(h.date)}</b>
            <span>{h.value !== null ? `${fmt(h.value)}${u}` : 'Nothing logged'}</span>
            {h.avg !== null && <span className="trend-tip-avg">7-day average {fmt(h.avg)}{u}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

function shortDate(d: string): string {
  return new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
