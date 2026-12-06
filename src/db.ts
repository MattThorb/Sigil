/**
 * Local database (IndexedDB via Dexie). The app always reads and writes here first,
 * so it works offline. sync.ts copies changes to/from Cloudflare D1 in the background.
 */
import Dexie, { type Table } from 'dexie';
import type { Area, Category, CustomFood, EventType, Meal, Setting, SigilEvent, Subtask, Task } from './types';
import { computeXp, recentCompletions, recurringStatus } from './xp';

class SigilDB extends Dexie {
  tasks!: Table<Task, string>;
  areas!: Table<Area, string>;
  settings!: Table<Setting, string>;
  events!: Table<SigilEvent, string>;
  meta!: Table<{ k: string; v: unknown }, string>;
  meals!: Table<Meal, string>;
  foods!: Table<CustomFood, string>;

  constructor() {
    super('sigil');
    this.version(1).stores({
      tasks: 'id, category, areaId, status, dirty, updatedAt',
      areas: 'id, dirty',
      settings: 'id, dirty',
      events: 'id, taskId, type, at, synced',
      meta: 'k',
    });
    // v2: diet tracker
    this.version(2).stores({
      meals: 'id, date, dirty, updatedAt',
      foods: 'id, dirty',
    });
  }
}

export const db = new SigilDB();

export function uid(): string {
  return crypto.randomUUID();
}

// Tell the sync engine something changed (it debounces).
type Listener = () => void;
const changeListeners = new Set<Listener>();
export function onLocalChange(fn: Listener) {
  changeListeners.add(fn);
  return () => changeListeners.delete(fn);
}
function changed() {
  changeListeners.forEach((fn) => fn());
}

// XP toast hook-up
type XpListener = (xp: number, label: string, kind?: 'normal' | 'keystone') => void;
const xpListeners = new Set<XpListener>();
export function onXp(fn: XpListener) {
  xpListeners.add(fn);
  return () => xpListeners.delete(fn);
}

// ---------- defaults ----------

export const DEFAULT_AREAS = ['Health', 'Fitness', 'Home', 'Career', 'Finance', 'Travel', 'Social', 'Entertainment', 'Learning', 'Tech'];

export function blankTask(partial: Partial<Task> = {}): Task {
  const now = Date.now();
  return {
    id: uid(),
    title: '',
    notes: '',
    category: null,
    areaId: null,
    tags: [],
    cost: null,
    estMinutes: null,
    dueDate: null,
    importance: 2,
    link: '',
    location: null,
    keystone: null,
    recurrence: null,
    subtasks: [],
    status: 'open',
    completedAt: null,
    completionNote: '',
    timeSpentMs: 0,
    timerStartedAt: null,
    createdAt: now,
    updatedAt: now,
    deleted: false,
    dirty: 1,
    ...partial,
  };
}

/** First run: add the starter areas and your three bucket-list Keystones.
 *  Fixed IDs + updatedAt=1 mean two devices seeding at once can't create duplicates. */
export async function seedIfEmpty() {
  const count = await db.areas.count();
  if (count > 0) return;
  const areas: Area[] = DEFAULT_AREAS.map((name, i) => ({
    id: `area-${name.toLowerCase()}`,
    name,
    order: i,
    updatedAt: 1,
    deleted: false,
    dirty: 1,
  }));
  const seedKeystone = (id: string, title: string, area: string, tier: Task['keystone'], tags: string[]) =>
    blankTask({ id, title, category: 'want_do', areaId: `area-${area}`, keystone: tier, tags, importance: 3, createdAt: 1, updatedAt: 1 });
  const tasks = [
    seedKeystone('seed-nba', 'Fly to the US and see an NBA game', 'travel', 'legendary', ['bucketlist', 'usa']),
    seedKeystone('seed-hk', 'Get drunk in Hong Kong', 'travel', 'epic', ['bucketlist']),
    seedKeystone('seed-laroi', 'See The Kid LAROI live', 'entertainment', 'rare', ['bucketlist', 'music']),
  ];
  await db.transaction('rw', db.areas, db.tasks, async () => {
    await db.areas.bulkPut(areas);
    for (const t of tasks) if (!(await db.tasks.get(t.id))) await db.tasks.put(t);
  });
  changed();
}

// ---------- events ----------

async function logEvent(type: EventType, taskId: string | null, xp = 0, data?: Record<string, unknown>) {
  const e: SigilEvent = { id: uid(), taskId, type, at: Date.now(), xp, data, synced: 0 };
  await db.events.put(e);
  return e;
}

// ---------- task mutations ----------

const TRACKED_FIELDS: (keyof Task)[] = [
  'title', 'notes', 'category', 'areaId', 'tags', 'cost', 'estMinutes', 'dueDate', 'importance',
  'link', 'location', 'keystone', 'recurrence', 'subtasks', 'completionNote',
];

export async function createTask(task: Task) {
  task.updatedAt = Date.now();
  task.dirty = 1;
  await db.tasks.put(task);
  await logEvent('create', task.id, 0, { title: task.title, category: task.category });
  changed();
}

/** Save edits and record which fields changed in the history. */
export async function saveTask(next: Task) {
  const prev = await db.tasks.get(next.id);
  if (!prev) return createTask(next);
  const fields = TRACKED_FIELDS.filter((f) => JSON.stringify(prev[f]) !== JSON.stringify(next[f]));
  if (!fields.length) return;
  await db.tasks.put({ ...next, updatedAt: Date.now(), dirty: 1 });
  await logEvent('edit', next.id, 0, { fields });
  changed();
}

export async function patchTask(id: string, patch: Partial<Task>) {
  const t = await db.tasks.get(id);
  if (!t) return;
  await saveTask({ ...t, ...patch });
}

export async function deleteTask(id: string) {
  const t = await db.tasks.get(id);
  if (!t) return;
  await db.tasks.put({ ...t, deleted: true, updatedAt: Date.now(), dirty: 1 });
  await logEvent('delete', id, 0, { title: t.title });
  changed();
}

async function stopTimerInternal(t: Task): Promise<Task> {
  if (!t.timerStartedAt) return t;
  const elapsed = Date.now() - t.timerStartedAt;
  await logEvent('timer_stop', t.id, 0, { ms: elapsed });
  return { ...t, timerStartedAt: null, timeSpentMs: t.timeSpentMs + elapsed };
}

export async function completeTask(id: string, note = '') {
  let t = await db.tasks.get(id);
  if (!t || t.status === 'done') return;
  if (t.recurrence) return checkIn(id);
  t = await stopTimerInternal(t);
  const events = await db.events.toArray();
  const now = Date.now();
  const xp = computeXp(t, { now, recentCount: recentCompletions(events, now), streak: 0 }).total;
  await db.tasks.put({ ...t, status: 'done', completedAt: now, completionNote: note || t.completionNote, updatedAt: now, dirty: 1 });
  await logEvent('complete', id, xp, {
    title: t.title,
    estMinutes: t.estMinutes,
    spentMs: t.timeSpentMs,
    cost: t.cost,
    category: t.category,
    keystone: t.keystone,
  });
  xpListeners.forEach((fn) => fn(xp, t!.title, t!.keystone ? 'keystone' : 'normal'));
  changed();
}

export async function uncompleteTask(id: string) {
  const t = await db.tasks.get(id);
  if (!t || t.status !== 'done') return;
  const last = (await db.events.where('taskId').equals(id).toArray())
    .filter((e) => e.type === 'complete')
    .sort((a, b) => b.at - a.at)[0];
  await db.tasks.put({ ...t, status: 'open', completedAt: null, updatedAt: Date.now(), dirty: 1 });
  await logEvent('uncomplete', id, -(last?.xp ?? 0));
  changed();
}

export async function checkIn(id: string) {
  const t = await db.tasks.get(id);
  if (!t || !t.recurrence) return;
  const events = await db.events.toArray();
  const now = Date.now();
  const status = recurringStatus(t, events, now);
  // Streak bonus counts finished periods so far (+ this one if this check-in hits the target).
  const willMeet = status.count + 1 >= status.target;
  const streak = (status.prevStreak ?? 0) + (willMeet ? 1 : 0);
  const xp = computeXp(t, { now, recentCount: recentCompletions(events, now), streak }).total;
  await logEvent('checkin', id, xp, { title: t.title, count: status.count + 1, target: status.target });
  await db.tasks.put({ ...t, updatedAt: now, dirty: 1 });
  xpListeners.forEach((fn) => fn(xp, `${t.title} ${status.count + 1}/${status.target}`));
  changed();
}

export async function undoCheckIn(id: string) {
  const t = await db.tasks.get(id);
  if (!t || !t.recurrence) return;
  const events = await db.events.toArray();
  const status = recurringStatus(t, events);
  if (status.count <= 0) return;
  const last = events.filter((e) => e.taskId === id && e.type === 'checkin').sort((a, b) => b.at - a.at)[0];
  await logEvent('uncheckin', id, -(last?.xp ?? 0));
  await db.tasks.put({ ...t, updatedAt: Date.now(), dirty: 1 });
  changed();
}

/** Ticking a subtask grows the progress bar (+1 XP). Ticking the last one completes the task. */
export async function toggleSubtask(taskId: string, subId: string) {
  const t = await db.tasks.get(taskId);
  if (!t) return;
  const subtasks: Subtask[] = t.subtasks.map((s) =>
    s.id === subId ? { ...s, done: !s.done, doneAt: !s.done ? Date.now() : null } : s,
  );
  const sub = subtasks.find((s) => s.id === subId)!;
  await db.tasks.put({ ...t, subtasks, updatedAt: Date.now(), dirty: 1 });
  await logEvent(sub.done ? 'subtask_done' : 'subtask_undone', taskId, sub.done ? 1 : -1, { subtask: sub.title });
  changed();
  if (sub.done && subtasks.every((s) => s.done) && t.status !== 'done' && !t.recurrence) {
    await completeTask(taskId);
  } else if (sub.done) {
    xpListeners.forEach((fn) => fn(1, sub.title));
  }
}

export async function startTimer(id: string) {
  const t = await db.tasks.get(id);
  if (!t || t.timerStartedAt) return;
  await db.tasks.put({ ...t, timerStartedAt: Date.now(), updatedAt: Date.now(), dirty: 1 });
  await logEvent('timer_start', id);
  changed();
}

export async function stopTimer(id: string) {
  const t = await db.tasks.get(id);
  if (!t || !t.timerStartedAt) return;
  const next = await stopTimerInternal(t);
  await db.tasks.put({ ...next, updatedAt: Date.now(), dirty: 1 });
  changed();
}

export async function setCategory(id: string, category: Category, areaId?: string | null) {
  await patchTask(id, { category, ...(areaId !== undefined ? { areaId } : {}) });
}

// ---------- areas & settings ----------

export async function saveArea(area: Area) {
  await db.areas.put({ ...area, updatedAt: Date.now(), dirty: 1 });
  changed();
}

export async function getSetting<T>(id: string, fallback: T): Promise<T> {
  const s = await db.settings.get(id);
  return s && !s.deleted ? (s.value as T) : fallback;
}

export async function setSetting(id: string, value: unknown) {
  await db.settings.put({ id, value, updatedAt: Date.now(), deleted: false, dirty: 1 });
  changed();
}

export async function getMeta<T>(k: string, fallback: T): Promise<T> {
  const row = await db.meta.get(k);
  return row ? (row.v as T) : fallback;
}

export async function setMeta(k: string, v: unknown) {
  await db.meta.put({ k, v });
}

// ---------- food ----------

export function blankMeal(partial: Partial<Meal> = {}): Meal {
  const now = Date.now();
  return {
    id: uid(),
    date: '',
    slot: 'snack',
    text: '',
    items: [],
    note: '',
    workLunch: false,
    review: null,
    createdAt: now,
    updatedAt: now,
    deleted: false,
    dirty: 1,
    ...partial,
  };
}

export async function saveMeal(meal: Meal) {
  await db.meals.put({ ...meal, updatedAt: Date.now(), dirty: 1 });
  changed();
}

export async function deleteMeal(id: string) {
  const m = await db.meals.get(id);
  if (!m) return;
  await db.meals.put({ ...m, deleted: true, updatedAt: Date.now(), dirty: 1 });
  changed();
}

export async function saveFood(food: CustomFood) {
  await db.foods.put({ ...food, updatedAt: Date.now(), dirty: 1 });
  changed();
}
