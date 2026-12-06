import { useMemo, useState } from 'react';
import type { DietProfile } from '../types';
import { friendlyDate, type WeekSummary } from '../food/analysis';
import { FLUID_TARGET_ML, WEEKLY_UNITS } from '../food/nutrients';
import { averageWheel, dayWheel, hitCount, spokesFor } from '../food/wheel';
import NutrientWheel, { GuideButton, WheelCaption } from './NutrientWheel';
import NutrientGuide from './NutrientGuide';
import { NutrientTable } from './NutrientBits';

interface Props {
  week: WeekSummary;
  targets: Record<string, number>;
  profile: DietProfile;
  today: string;
  selected: string | null;
  onSelect: (key: string | null) => void;
  onPickDay: (date: string) => void;
}

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** The week at a glance: the average day as a wheel, each day as a small wheel, and what's consistently low. */
export default function FoodWeek({ week, targets, profile, today, selected, onSelect, onPickDay }: Props) {
  const [guide, setGuide] = useState(false);
  const avg = useMemo(() => averageWheel(week.days), [week]);
  const avgSpokes = useMemo(
    () => spokesFor(avg ?? { totals: {}, fiveADay: 0, fluidsMl: 0, fluidTargetMl: FLUID_TARGET_ML }, targets),
    [avg, targets],
  );
  const daySpokes = useMemo(() => week.days.map((d) => spokesFor(dayWheel(d), targets)), [week, targets]);
  const logged = week.days.map((d) => d.mealCount > 0);
  const n = logged.filter(Boolean).length;

  // A spoke is "most days" when it applies on at least half the logged days.
  const half = Math.max(2, Math.ceil(n / 2));
  const rows = avgSpokes.map((s, k) => {
    let hit = 0;
    let low = 0;
    week.days.forEach((_, d) => {
      if (!logged[d]) return;
      const p = daySpokes[d][k].pct;
      if (p >= 1) hit++;
      else if (p < 0.7) low++;
    });
    return { s, hit, low };
  });
  const good = n >= 2 ? rows.filter((r) => r.hit >= half) : [];
  const low = n >= 2 ? rows.filter((r) => r.low >= half).sort((a, b) => b.low - a.low || a.s.pct - b.s.pct) : [];

  return (
    <>
      <div className="food-summary week-card">
        <GuideButton onClick={() => setGuide(true)} />
        <NutrientWheel
          spokes={avgSpokes}
          kcal={avg?.totals.kcal ?? 0}
          kcalTarget={targets.kcal}
          selected={selected}
          onSelect={onSelect}
          empty={!avg}
          centreSub="kcal a day, average"
        />
        <WheelCaption spokes={avgSpokes} selected={selected} prefix={n ? `Average of ${n} logged day${n > 1 ? 's' : ''}` : 'Nothing logged yet'} onInfo={() => setGuide(true)} />

        <div className="week-strip">
          {week.days.map((d, i) => {
            const future = d.date > today;
            const kcal = Math.round(d.totals.kcal ?? 0);
            const hits = hitCount(daySpokes[i]);
            const water = d.fluidTargetMl ? Math.min(1, d.fluidsMl / d.fluidTargetMl) : 0;
            const label = logged[i] ? `${friendlyDate(d.date)}: ${hits} of ${daySpokes[i].length} targets, ${kcal.toLocaleString('en-GB')} kcal` : `${friendlyDate(d.date)}: nothing logged`;
            return (
              <button
                key={d.date}
                className={`wk-day ${d.date === today ? 'today' : ''} ${future ? 'future' : ''}`}
                disabled={future}
                onClick={() => onPickDay(d.date)}
                aria-label={label}
                title={label}
              >
                <span className="wk-letter">{LETTERS[i]}</span>
                <NutrientWheel mini spokes={daySpokes[i]} kcal={d.totals.kcal ?? 0} kcalTarget={targets.kcal} empty={!logged[i]} selected={selected} animate={false} />
                <span className="wk-kcal">{logged[i] ? kcal.toLocaleString('en-GB') : '–'}</span>
                <span className="wk-water" aria-hidden="true"><span style={{ width: `${water * 100}%` }} /></span>
              </button>
            );
          })}
        </div>
        {selected && (() => {
          const s = avgSpokes.find((x) => x.key === selected);
          return s ? <div className="wk-showing">Small wheels highlight <b>{s.label.toLowerCase()}</b> each day. Tap the segment again to clear.</div> : null;
        })()}
        <div className="wk-legend"><span>Tap a day to open it</span><span><i className="wk-water-key" /> water</span></div>
      </div>

      <div className="week-insights">
        {n === 0 && <p className="hint">Log a meal and this week's balance will show here.</p>}
        {n === 1 && <p className="hint">One day logged so far. Patterns show up from two days on.</p>}
        {good.length > 0 && (
          <div className="wi-block good">
            <div className="wi-title">On track most days</div>
            <div className="wi-chips">{good.map((r) => <span key={r.s.key} className="wi-chip">{r.s.short}</span>)}</div>
          </div>
        )}
        {low.length > 0 && (
          <div className="wi-block low">
            <div className="wi-title">Low on most days</div>
            {low.slice(0, 4).map((r) => (
              <div key={r.s.key} className="wi-item">
                <b>{r.s.label}</b> under 70% on {r.low} of {n} days.
                {r.s.hint && <span className="wi-hint"> {r.s.hint}</span>}
              </div>
            ))}
          </div>
        )}
        {n >= 2 && good.length === 0 && low.length === 0 && <p className="hint">No strong patterns this week: nothing is consistently low.</p>}
      </div>

      <div className="week-line">
        <span>{n} day{n === 1 ? '' : 's'} logged</span>
        <span>{week.glutenMeals} of ~{profile.prefs.glutenPerWeek} gluten meals</span>
        <span>{Math.round(week.units * 10) / 10} of {WEEKLY_UNITS} units</span>
      </div>

      <NutrientTable totals={avg?.totals ?? {}} targets={targets} title="All nutrients (daily average)" />

      {guide && (
        <NutrientGuide
          subtitle={n ? `Average logged day · ${n} day${n > 1 ? 's' : ''} this week` : 'Nothing logged this week yet'}
          spokes={avgSpokes}
          totals={avg?.totals ?? {}}
          targets={targets}
          alcoholLine={`${Math.round(week.units * 10) / 10} of ${WEEKLY_UNITS} units this week`}
          focus={selected}
          onClose={() => setGuide(false)}
        />
      )}
    </>
  );
}
