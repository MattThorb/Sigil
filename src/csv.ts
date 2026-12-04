import { db } from './db';
import { CATEGORIES } from './types';

function cell(v: unknown): string {
  if (v == null) return '';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function download(name: string, rows: unknown[][]) {
  const text = rows.map((r) => r.map(cell).join(',')).join('\r\n');
  const blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const iso = (ts: number | null | undefined) => (ts ? new Date(ts).toISOString() : '');

export async function exportTasksCsv() {
  const [tasks, areas] = await Promise.all([db.tasks.toArray(), db.areas.toArray()]);
  const areaName = new Map(areas.map((a) => [a.id, a.name]));
  const catName = new Map(CATEGORIES.map((c) => [c.id, c.label]));
  const rows: unknown[][] = [[
    'id', 'title', 'category', 'area', 'tags', 'cost_gbp', 'est_minutes', 'spent_minutes', 'due', 'importance',
    'keystone', 'recurrence', 'location', 'status', 'created', 'completed', 'deleted', 'notes',
  ]];
  for (const t of tasks) {
    rows.push([
      t.id, t.title, t.category ? catName.get(t.category) : 'Inbox', t.areaId ? areaName.get(t.areaId) : '', t.tags.join(' '),
      t.cost, t.estMinutes, Math.round(t.timeSpentMs / 60000), t.dueDate, t.importance, t.keystone ?? '',
      t.recurrence ? `${t.recurrence.target}/${t.recurrence.period}` : '', t.location?.name ?? '', t.status,
      iso(t.createdAt), iso(t.completedAt), t.deleted ? 'yes' : '', t.notes,
    ]);
  }
  download(`sigil-tasks-${new Date().toISOString().slice(0, 10)}.csv`, rows);
}

export async function exportHistoryCsv() {
  const [events, tasks] = await Promise.all([db.events.orderBy('at').toArray(), db.tasks.toArray()]);
  const title = new Map(tasks.map((t) => [t.id, t.title]));
  const rows: unknown[][] = [['timestamp', 'event', 'task', 'xp', 'details', 'task_id', 'event_id']];
  for (const e of events) {
    rows.push([iso(e.at), e.type, e.taskId ? title.get(e.taskId) ?? '' : '', e.xp, e.data ?? '', e.taskId, e.id]);
  }
  download(`sigil-history-${new Date().toISOString().slice(0, 10)}.csv`, rows);
}
