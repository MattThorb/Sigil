import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { DietProfile, Meal } from '../types';
import { db } from '../db';
import type { FoodIndex } from '../food/foods';
import { addDays, summarizeWeek, todayStr, weekStart } from '../food/analysis';
import { dailyTargets } from '../food/nutrients';
import { Icon } from './Icon';
import FoodWeek from './FoodWeek';
import FoodStats from './FoodStats';
import { noteLines, useClaudeNotes } from '../food/notes';

interface Props {
  index: FoodIndex | null;
  profile: DietProfile;
  /** Open a day on the Today tab */
  onPickDay: (date: string) => void;
}

/** Progress: this week's balance (wheel, days, what's low), then streaks and trends over the last few weeks. */
export default function ProgressView({ index, profile, onPickDay }: Props) {
  const today = todayStr();
  const [date, setDate] = useState(today);
  const start = weekStart(date);
  const end = addDays(start, 6);
  const meals = useLiveQuery(
    () => db.meals.where('date').between(start, end, true, true).filter((m) => !m.deleted).toArray(),
    [start, end],
    [] as Meal[],
  );
  const targets = useMemo(() => dailyTargets(profile), [profile]);
  const week = useMemo(() => summarizeWeek(date, meals, index), [date, meals, index]);
  const [sel, setSel] = useState<string | null>(null);

  return (
    <div className="page food progress-page">
      <div className="date-nav">
        <button className="round-btn" aria-label="Previous week" onClick={() => setDate(addDays(date, -7))}><Icon name="left" size={20} /></button>
        <button className="date-label" onClick={() => setDate(today)}>{weekLabel(start, end, today)}</button>
        <button className="round-btn" aria-label="Next week" onClick={() => setDate(addDays(date, 7) > today ? today : addDays(date, 7))} disabled={end >= today}><Icon name="right" size={20} /></button>
      </div>
      <FoodWeek week={week} targets={targets} profile={profile} today={today} selected={sel} onSelect={setSel} onPickDay={onPickDay} />
      <WeekNotes start={start} onPickDay={onPickDay} />
      <FoodStats index={index} profile={profile} />
    </div>
  );
}

/** Claude's notes for the week: the end-of-week summary (once written), then each day's note. */
function WeekNotes({ start, onPickDay }: { start: string; onPickDay: (date: string) => void }) {
  const notes = useClaudeNotes();
  const summary = notes.weeks[start];
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i)).filter((d) => notes.days[d]?.text);
  if (!summary?.text && !days.length) return null;
  return (
    <section className="claude-note week-notes">
      <div className="cn-head"><Icon name="sparkle" size={14} /> Claude's notes</div>
      {summary?.text && (
        <div className="wn-summary">
          <div className="wn-label">The week in short</div>
          {noteLines(summary.text).map((l, i) => <p key={i}>{l}</p>)}
        </div>
      )}
      {days.map((d) => (
        <div key={d} className="wn-day">
          <button className="wn-label" onClick={() => onPickDay(d)}>
            {new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })}
          </button>
          {noteLines(notes.days[d].text).map((l, i) => <p key={i}>{l}</p>)}
        </div>
      ))}
    </section>
  );
}

/** "This week", "Last week" or "24 Nov – 30 Nov". */
function weekLabel(start: string, end: string, today: string): string {
  if (today >= start && today <= end) return 'This week';
  if (addDays(today, -7) >= start && addDays(today, -7) <= end) return 'Last week';
  const f = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return `${f(start)} – ${f(end)}`;
}
