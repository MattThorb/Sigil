import { useMemo, type CSSProperties } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { DietProfile, Meal } from '../types';
import { db } from '../db';
import type { FoodIndex } from '../food/foods';
import { addDays, friendlyDate, summarizeDay, todayStr, weekStart, type DaySummary } from '../food/analysis';
import { dailyTargets, WEEKLY_UNITS } from '../food/nutrients';
import { dayWheel, hitCount, spokesFor, SPOKE_COUNT } from '../food/wheel';
import TrendChart, { type TrendPoint } from './TrendChart';

interface Props { index: FoodIndex | null; profile: DietProfile }

const LOOKBACK = 120; // days of meals loaded, for streaks
const GRID_WEEKS = 4;

/** Food section of the Stats tab: streaks, a 4-week calendar of targets hit, recent averages and alcohol by week. */
export default function FoodStats({ index, profile }: Props) {
  const today = todayStr();
  const from = addDays(today, -LOOKBACK);
  const meals = useLiveQuery(
    () => db.meals.where('date').between(from, today, true, true).filter((m) => !m.deleted).toArray(),
    [from, today],
    [] as Meal[],
  );
  const targets = useMemo(() => dailyTargets(profile), [profile]);

  const stats = useMemo(() => {
    const byDate = new Map<string, Meal[]>();
    for (const m of meals) byDate.set(m.date, [...(byDate.get(m.date) ?? []), m]);
    const daysCache = new Map<string, DaySummary>();
    const dayOf = (d: string) => {
      let s = daysCache.get(d);
      if (!s) {
        s = summarizeDay(d, byDate.get(d) ?? [], index);
        daysCache.set(d, s);
      }
      return s;
    };

    // Streaks count back from today, or from yesterday if today has nothing yet.
    const streak = (test: (d: DaySummary) => boolean) => {
      let d = test(dayOf(today)) ? today : addDays(today, -1);
      let n = 0;
      while (n < LOOKBACK && test(dayOf(d))) {
        n++;
        d = addDays(d, -1);
      }
      return n;
    };
    const logStreak = streak((d) => d.mealCount > 0);
    const vitStreak = profile.supplementId ? streak((d) => d.supplementTaken) : 0;

    // 4-week calendar, Monday first, ending with this week.
    const gridStart = addDays(weekStart(today), -7 * (GRID_WEEKS - 1));
    const cells = Array.from({ length: GRID_WEEKS * 7 }, (_, i) => {
      const date = addDays(gridStart, i);
      const d = dayOf(date);
      const logged = d.mealCount > 0;
      const hits = logged ? hitCount(spokesFor(dayWheel(d), targets)) : 0;
      return { date, logged, hits, kcal: d.totals.kcal ?? 0, future: date > today };
    });
    const loggedIn28 = cells.filter((c) => c.logged && !c.future).length;

    // Averages over the last 7 days that have food logged (within the last 28).
    const recent: DaySummary[] = [];
    for (let i = 0; i < 28 && recent.length < 7; i++) {
      const d = dayOf(addDays(today, -i));
      if (d.mealCount > 0) recent.push(d);
    }
    const avg = (f: (d: DaySummary) => number) => (recent.length ? recent.reduce((s, d) => s + f(d), 0) / recent.length : 0);

    // Alcohol units for each of the last 4 weeks (oldest first).
    const weeks = Array.from({ length: 4 }, (_, w) => {
      const start = addDays(weekStart(today), -7 * (3 - w));
      let units = 0;
      for (let i = 0; i < 7; i++) units += dayOf(addDays(start, i)).alcoholUnits;
      return { start, units };
    });

    // Trends: the last 28 days, each with its 7-day average (over the days logged).
    const TREND_DAYS = 28;
    const trendDays = Array.from({ length: TREND_DAYS + 6 }, (_, i) => dayOf(addDays(today, i - TREND_DAYS - 5)));
    const trend = (f: (d: DaySummary) => number): TrendPoint[] =>
      trendDays.slice(6).map((d, i) => {
        const win = trendDays.slice(i, i + 7).filter((x) => x.mealCount > 0);
        return { date: d.date, value: d.mealCount > 0 ? f(d) : null, avg: win.length ? win.reduce((s, x) => s + f(x), 0) / win.length : null };
      });
    const trends = {
      kcal: trend((d) => d.totals.kcal ?? 0),
      prot: trend((d) => d.totals.prot ?? 0),
      fibre: trend((d) => d.totals.fibre ?? 0),
      water: trend((d) => d.fluidsMl / 1000),
    };

    return {
      trends,
      logStreak, vitStreak, cells, loggedIn28, recentDays: recent.length,
      kcal: avg((d) => d.totals.kcal ?? 0), prot: avg((d) => d.totals.prot ?? 0), fibre: avg((d) => d.totals.fibre ?? 0),
      water: avg((d) => d.fluidsMl), fiveADay: avg((d) => d.fiveADay), weeks,
    };
  }, [meals, index, targets, today, profile.supplementId]);

  const maxUnits = Math.max(WEEKLY_UNITS, ...stats.weeks.map((w) => w.units));

  return (
    <>
      <h3 className="section">Food</h3>
      <div className={`metrics ${profile.supplementId ? 'three' : ''}`}>
        <Metric label="Logging streak" value={`${stats.logStreak}`} sub={stats.logStreak === 1 ? 'day' : 'days'} />
        <Metric label="Days logged" value={`${stats.loggedIn28}`} sub="in the last 4 weeks" />
        {profile.supplementId && <Metric label="Vitamin streak" value={`${stats.vitStreak}`} sub={stats.vitStreak === 1 ? 'day' : 'days'} />}
      </div>

      <div className="fs-block">
        <div className="fs-title">Targets hit, last 4 weeks</div>
        <div className="fs-cal" role="table" aria-label="Targets hit each day, last 4 weeks">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l, i) => <span key={i} className="fs-dow" aria-hidden="true">{l}</span>)}
          {stats.cells.map((c) => {
            const label = c.future ? '' : c.logged ? `${friendlyDate(c.date)}: ${c.hits} of ${SPOKE_COUNT} targets, ${Math.round(c.kcal).toLocaleString('en-GB')} kcal` : `${friendlyDate(c.date)}: nothing logged`;
            return (
              <span
                key={c.date}
                className={`fs-cell ${c.logged ? 'on' : ''} ${c.logged && c.hits / SPOKE_COUNT < 0.45 ? 'low' : ''} ${c.future ? 'future' : ''} ${c.date === today ? 'today' : ''}`}
                style={c.logged ? ({ '--t': c.hits / SPOKE_COUNT } as CSSProperties) : undefined}
                title={label}
                aria-label={label}
                role="cell"
              >
                {c.logged ? c.hits : ''}
              </span>
            );
          })}
        </div>
        <div className="fs-legend"><span>Number = targets hit (of {SPOKE_COUNT})</span><span className="fs-scale"><i style={{ '--t': 0.15 } as CSSProperties} /><i style={{ '--t': 0.55 } as CSSProperties} /><i /> more</span></div>
      </div>

      <div className="fs-block">
        <div className="fs-title">Average day{stats.recentDays ? ` (last ${stats.recentDays} logged)` : ''}</div>
        {stats.recentDays === 0 ? (
          <p className="hint">Nothing logged in the last 4 weeks.</p>
        ) : (
          <div className="fs-avgs">
            <Avg label="Energy" value={Math.round(stats.kcal).toLocaleString('en-GB')} unit="kcal" target={targets.kcal} raw={stats.kcal} />
            <Avg label="Protein" value={`${Math.round(stats.prot)}`} unit="g" target={targets.prot} raw={stats.prot} />
            <Avg label="Fibre" value={`${Math.round(stats.fibre)}`} unit="g" target={targets.fibre} raw={stats.fibre} />
            <Avg label="Water and drinks" value={(stats.water / 1000).toFixed(1)} unit="L" target={2} raw={stats.water / 1000} />
            <Avg label="5 a day" value={stats.fiveADay.toFixed(1)} unit="" target={5} raw={stats.fiveADay} />
          </div>
        )}
      </div>

      <div className="fs-block">
        <div className="fs-title">Trends, last 4 weeks</div>
        <TrendChart title="Energy" unit="kcal" target={targets.kcal} points={stats.trends.kcal} hitAbove={false} />
        <TrendChart title="Protein" unit="g" target={targets.prot} points={stats.trends.prot} />
        <TrendChart title="Fibre" unit="g" target={targets.fibre} points={stats.trends.fibre} />
        <TrendChart title="Water and drinks" unit="L" target={2} decimals={1} points={stats.trends.water} />
        <div className="fs-legend trend-legend">
          <span><i className="tl-dot" /> a logged day</span>
          <span><i className="tl-line" /> 7-day average</span>
          <span><i className="tl-target" /> target</span>
        </div>
      </div>

      <div className="fs-block">
        <div className="fs-title">Alcohol, units per week</div>
        <div className="fs-units">
          {stats.weeks.map((w) => {
            const label = `Week of ${new Date(`${w.start}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
            return (
              <div key={w.start} className="fs-unit-row" title={`${label}: ${w.units.toFixed(1)} units`}>
                <span className="fs-unit-label">{w.start === weekStart(today) ? 'This week' : label.replace('Week of ', '')}</span>
                <span className="fs-unit-bar">
                  <span style={{ width: `${(w.units / maxUnits) * 100}%` }} />
                  <i className="fs-guide" style={{ left: `${(WEEKLY_UNITS / maxUnits) * 100}%` }} />
                </span>
                <span className="fs-unit-num">{w.units.toFixed(1)}</span>
              </div>
            );
          })}
        </div>
        <div className="fs-legend"><span><i className="fs-guide-key" /> NHS guideline: {WEEKLY_UNITS} units a week</span></div>
      </div>
    </>
  );
}

function Metric({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="metric">
      <div className="metric-label">{label}</div>
      <div className="metric-value">{value}</div>
      {sub && <div className="metric-sub">{sub}</div>}
    </div>
  );
}

function Avg({ label, value, unit, target, raw }: { label: string; value: string; unit: string; target: number; raw: number }) {
  const pct = target ? raw / target : 0;
  return (
    <div className="fs-avg">
      <span className="fs-avg-label">{label}</span>
      <span className="fs-avg-num">{value}{unit && <small> {unit}</small>}<small className="fs-avg-of"> / {target.toLocaleString('en-GB')}</small></span>
      <span className={`nbar ${pct >= 1 ? 'hit' : ''}`}><span style={{ width: `${Math.min(1, pct) * 100}%` }} /></span>
    </div>
  );
}
