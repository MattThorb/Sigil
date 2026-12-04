/**
 * All the scoring rules live here, so they're easy to tweak.
 * Normal tasks earn roughly 3–30 XP; Keystones (bucket list) earn a fixed amount by tier.
 */
import { TIERS, type Period, type SigilEvent, type Task } from './types';

export const COMBO_WINDOW_MS = 60 * 60 * 1000;
const IMPORTANCE_MULT = [1, 1.25, 1.5, 2];

export interface XpBreakdown { total: number; parts: { label: string; value: string }[] }

export interface XpContext {
  now: number;
  /** completions / check-ins in the last hour, not counting this one */
  recentCount: number;
  /** consecutive completed periods for recurring tasks */
  streak: number;
}

export function tierXp(task: Task): number {
  return TIERS.find((t) => t.id === task.keystone)?.xp ?? 0;
}

export function computeXp(task: Task, ctx: XpContext): XpBreakdown {
  if (task.keystone) {
    const xp = tierXp(task);
    return { total: xp, parts: [{ label: 'Keystone', value: `${xp}` }] };
  }
  const minutes = Math.min(task.estMinutes ?? 15, 240);
  const base = 2 + minutes / 10;
  const imp = IMPORTANCE_MULT[(task.importance ?? 2) - 1] ?? 1.25;

  const ageWeeks = task.recurrence ? 0 : Math.floor((ctx.now - task.createdAt) / (7 * 86400_000));
  const age = Math.min(ageWeeks * 0.05, 0.5);
  const combo = Math.min(ctx.recentCount, 5) * 0.1;
  const streak = task.recurrence ? Math.min(ctx.streak, 5) * 0.1 : 0;
  const costBonus = task.category === 'need_buy' && task.cost ? Math.min(3, Math.floor(task.cost / 25)) : 0;

  const total = Math.max(1, Math.round(base * imp * (1 + age + combo + streak)) + costBonus);
  const parts = [
    { label: 'Base', value: base.toFixed(0) },
    { label: 'Importance', value: `×${imp}` },
  ];
  if (age) parts.push({ label: 'Waiting bonus', value: `+${Math.round(age * 100)}%` });
  if (combo) parts.push({ label: 'Combo', value: `+${Math.round(combo * 100)}%` });
  if (streak) parts.push({ label: 'Streak', value: `+${Math.round(streak * 100)}%` });
  if (costBonus) parts.push({ label: 'Purchase', value: `+${costBonus}` });
  return { total, parts };
}

/** XP needed to go from `level` to `level + 1`. */
export function xpForLevel(level: number): number {
  return 50 + 25 * (level - 1);
}

export function levelFromXp(totalXp: number): { level: number; into: number; need: number; pct: number } {
  let level = 1;
  let rest = Math.max(0, totalXp);
  while (rest >= xpForLevel(level)) {
    rest -= xpForLevel(level);
    level += 1;
  }
  const need = xpForLevel(level);
  return { level, into: rest, need, pct: rest / need };
}

// ---------- recurring periods (weeks start on Monday) ----------

export function periodStart(ts: number, period: Period): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  if (period === 'week') {
    const dow = (d.getDay() + 6) % 7; // Monday = 0
    d.setDate(d.getDate() - dow);
  } else if (period === 'month') {
    d.setDate(1);
  }
  return d.getTime();
}

function previousPeriodStart(start: number, period: Period): number {
  const d = new Date(start);
  if (period === 'day') d.setDate(d.getDate() - 1);
  else if (period === 'week') d.setDate(d.getDate() - 7);
  else d.setMonth(d.getMonth() - 1);
  return periodStart(d.getTime(), period);
}

/** Net check-ins per period start, for one recurring task. */
function checkinsByPeriod(task: Task, events: SigilEvent[]): Map<number, number> {
  const map = new Map<number, number>();
  if (!task.recurrence) return map;
  for (const e of events) {
    if (e.taskId !== task.id) continue;
    const delta = e.type === 'checkin' ? 1 : e.type === 'uncheckin' ? -1 : 0;
    if (!delta) continue;
    const k = periodStart(e.at, task.recurrence.period);
    map.set(k, (map.get(k) ?? 0) + delta);
  }
  return map;
}

export function recurringStatus(task: Task, events: SigilEvent[], now = Date.now()) {
  if (!task.recurrence) return { count: 0, target: 0, streak: 0, prevStreak: 0, met: false };
  const { period, target } = task.recurrence;
  const map = checkinsByPeriod(task, events);
  const cur = periodStart(now, period);
  const count = Math.max(0, map.get(cur) ?? 0);
  let streak = 0;
  let p = previousPeriodStart(cur, period);
  while ((map.get(p) ?? 0) >= target) {
    streak += 1;
    p = previousPeriodStart(p, period);
  }
  const met = count >= target;
  return { count, target, streak: streak + (met ? 1 : 0), prevStreak: streak, met };
}

/** 0..1 progress for the progress bar / node ring. */
export function progressOf(task: Task, events: SigilEvent[]): number | null {
  if (task.recurrence) {
    const s = recurringStatus(task, events);
    return Math.min(1, s.count / Math.max(1, s.target));
  }
  if (task.subtasks.length) {
    return task.subtasks.filter((s) => s.done).length / task.subtasks.length;
  }
  return null;
}

export function recentCompletions(events: SigilEvent[], now: number): number {
  return events.filter((e) => (e.type === 'complete' || e.type === 'checkin') && e.xp > 0 && now - e.at < COMBO_WINDOW_MS).length;
}

export function totalXp(events: SigilEvent[]): number {
  return events.reduce((sum, e) => sum + (e.xp || 0), 0);
}

/** Tasks worth flagging: overdue, or high importance and waiting a while (not Keystones). */
export function needsAttention(task: Task, now = Date.now()): string | null {
  if (task.status === 'done' || task.deleted || !task.category) return null;
  if (task.dueDate) {
    const due = new Date(task.dueDate + 'T23:59:59').getTime();
    if (due < now) return 'Overdue';
    if (due - now < 2 * 86400_000) return 'Due soon';
  }
  // Keystones are long-term goals: only flag them for a due date, never for age.
  if (task.keystone) return null;
  const days = (now - task.createdAt) / 86400_000;
  if (task.importance >= 4 && days > 3) return 'Critical';
  if (task.importance >= 3 && days > 14) return 'Waiting a while';
  return null;
}

export function formatMinutes(m: number | null): string {
  if (!m) return '';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h${r}m` : `${h}h`;
}

export function formatCost(c: number | null): string {
  if (c == null) return '';
  return '£' + (Number.isInteger(c) ? c.toString() : c.toFixed(2));
}
