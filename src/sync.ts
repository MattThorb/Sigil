/**
 * Background sync between this device (IndexedDB) and Cloudflare D1.
 * Runs: on start-up, when coming back online, a couple of seconds after any change,
 * when the app is reopened, and every minute while it's open.
 */
import { useSyncExternalStore } from 'react';
import { blankMeal, blankTask, db, getMeta, onLocalChange, setMeta } from './db';
import type { Area, CustomFood, Meal, Setting, SigilEvent, Task } from './types';

export type SyncState = 'idle' | 'syncing' | 'offline' | 'signin' | 'error' | 'setup';
interface Status { state: SyncState; lastSync: number | null; message: string }

let status: Status = { state: 'idle', lastSync: null, message: '' };
const subs = new Set<() => void>();
function setStatus(s: Partial<Status>) {
  status = { ...status, ...s };
  subs.forEach((fn) => fn());
}
export function useSyncStatus(): Status {
  return useSyncExternalStore(
    (fn) => {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    () => status,
  );
}

type RecordType = 'task' | 'area' | 'setting' | 'meal' | 'food';
interface WireRecord { id: string; type: RecordType; data: Record<string, unknown>; updatedAt: number; deleted: boolean }
interface WireEvent { id: string; taskId: string | null; type: string; at: number; xp: number; data?: Record<string, unknown> }

function strip<T extends { dirty: 0 | 1 }>(obj: T): Omit<T, 'dirty'> {
  const { dirty: _d, ...rest } = obj;
  return rest;
}

let running = false;
let again = false;

export async function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return;
  }
  if (!navigator.onLine) {
    setStatus({ state: 'offline' });
    return;
  }
  running = true;
  setStatus({ state: 'syncing' });
  try {
    let more = true;
    // Once, after the diet tracker was added: pull everything again, in case an older version of the
    // app skipped meal records it didn't understand yet.
    if (!(await getMeta<boolean>('resync-food-v1', false))) {
      await setMeta('lastRev', 0);
      await setMeta('resync-food-v1', true);
    }
    while (more) {
      const lastRev = await getMeta<number>('lastRev', 0);
      const [tasks, areas, settings, events, meals, foods] = await Promise.all([
        db.tasks.where('dirty').equals(1).toArray(),
        db.areas.where('dirty').equals(1).toArray(),
        db.settings.where('dirty').equals(1).toArray(),
        db.events.where('synced').equals(0).toArray(),
        db.meals.where('dirty').equals(1).toArray(),
        db.foods.where('dirty').equals(1).toArray(),
      ]);
      const records: WireRecord[] = [
        ...tasks.map((t) => ({ id: t.id, type: 'task' as const, data: strip(t) as unknown as Record<string, unknown>, updatedAt: t.updatedAt, deleted: t.deleted })),
        ...areas.map((a) => ({ id: a.id, type: 'area' as const, data: strip(a) as unknown as Record<string, unknown>, updatedAt: a.updatedAt, deleted: a.deleted })),
        ...settings.map((s) => ({ id: s.id, type: 'setting' as const, data: strip(s) as unknown as Record<string, unknown>, updatedAt: s.updatedAt, deleted: s.deleted })),
        ...meals.map((m) => ({ id: m.id, type: 'meal' as const, data: strip(m) as unknown as Record<string, unknown>, updatedAt: m.updatedAt, deleted: m.deleted })),
        ...foods.map((f) => ({ id: f.id, type: 'food' as const, data: strip(f) as unknown as Record<string, unknown>, updatedAt: f.updatedAt, deleted: f.deleted })),
      ].slice(0, 1500);
      const wireEvents: WireEvent[] = events.slice(0, 1500 - records.length).map(({ synced: _s, ...e }) => e);

      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        redirect: 'manual',
        body: JSON.stringify({ lastRev, records, events: wireEvents }),
      });
      const isJson = (res.headers.get('content-type') ?? '').includes('application/json');
      if (res.type === 'opaqueredirect' || res.status === 401 || res.status === 403 || (!isJson && res.ok)) {
        setStatus({ state: 'signin', message: 'Your login has expired. Reload to sign in again.' });
        return;
      }
      if (res.status === 503) {
        setStatus({ state: 'setup', message: 'Server login (Cloudflare Access) is not set up yet.' });
        return;
      }
      if (!res.ok) throw new Error(`Sync failed (${res.status})`);
      const body = (await res.json()) as { rev: number; hasMore: boolean; records: WireRecord[]; events: WireEvent[] };

      await db.transaction('rw', [db.tasks, db.areas, db.settings, db.events, db.meta, db.meals, db.foods], async () => {
        // Mark what we sent as clean, unless it was edited again while we were syncing.
        const tables = { task: db.tasks, area: db.areas, setting: db.settings, meal: db.meals, food: db.foods };
        for (const r of records) {
          const table = tables[r.type];
          const cur = (await (table as typeof db.tasks).get(r.id)) as { updatedAt: number } | undefined;
          if (cur && cur.updatedAt === r.updatedAt) await (table as typeof db.tasks).update(r.id, { dirty: 0 });
        }
        if (wireEvents.length) await db.events.bulkUpdate(wireEvents.map((e) => ({ key: e.id, changes: { synced: 1 as const } })));

        // Apply changes from the server: newest edit wins.
        for (const r of body.records) {
          if (r.type === 'task') {
            const cur = await db.tasks.get(r.id);
            if (!cur || r.updatedAt > cur.updatedAt || (r.updatedAt === cur.updatedAt && !cur.dirty)) {
              await db.tasks.put({ ...blankTask(), ...(r.data as unknown as Task), id: r.id, updatedAt: r.updatedAt, deleted: r.deleted, dirty: 0 });
            }
          } else if (r.type === 'area') {
            const cur = await db.areas.get(r.id);
            if (!cur || r.updatedAt > cur.updatedAt || (r.updatedAt === cur.updatedAt && !cur.dirty)) {
              await db.areas.put({ ...(r.data as unknown as Area), id: r.id, updatedAt: r.updatedAt, deleted: r.deleted, dirty: 0 });
            }
          } else if (r.type === 'setting') {
            const cur = await db.settings.get(r.id);
            if (!cur || r.updatedAt > cur.updatedAt || (r.updatedAt === cur.updatedAt && !cur.dirty)) {
              await db.settings.put({ ...(r.data as unknown as Setting), id: r.id, updatedAt: r.updatedAt, deleted: r.deleted, dirty: 0 });
            }
          } else if (r.type === 'meal') {
            const cur = await db.meals.get(r.id);
            if (!cur || r.updatedAt > cur.updatedAt || (r.updatedAt === cur.updatedAt && !cur.dirty)) {
              await db.meals.put({ ...blankMeal(), ...(r.data as unknown as Meal), id: r.id, updatedAt: r.updatedAt, deleted: r.deleted, dirty: 0 });
            }
          } else if (r.type === 'food') {
            const cur = await db.foods.get(r.id);
            if (!cur || r.updatedAt > cur.updatedAt || (r.updatedAt === cur.updatedAt && !cur.dirty)) {
              await db.foods.put({ ...(r.data as unknown as CustomFood), id: r.id, updatedAt: r.updatedAt, deleted: r.deleted, dirty: 0 });
            }
          }
        }
        if (body.events.length) {
          await db.events.bulkPut(body.events.map((e) => ({ ...e, synced: 1 }) as SigilEvent));
        }
        await setMeta('lastRev', body.rev);
      });

      const stillDirty =
        (await db.tasks.where('dirty').equals(1).count()) +
        (await db.areas.where('dirty').equals(1).count()) +
        (await db.settings.where('dirty').equals(1).count()) +
        (await db.meals.where('dirty').equals(1).count()) +
        (await db.foods.where('dirty').equals(1).count()) +
        (await db.events.where('synced').equals(0).count());
      more = body.hasMore || (stillDirty > 0 && records.length + wireEvents.length >= 1500);
    }
    setStatus({ state: 'idle', lastSync: Date.now(), message: '' });
  } catch (err) {
    setStatus({ state: navigator.onLine ? 'error' : 'offline', message: String((err as Error).message ?? err) });
  } finally {
    running = false;
    if (again) {
      again = false;
      setTimeout(syncNow, 500);
    }
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;
export function scheduleSync(delay = 2000) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(syncNow, delay);
}

export function startSync() {
  onLocalChange(() => scheduleSync());
  window.addEventListener('online', () => syncNow());
  window.addEventListener('offline', () => setStatus({ state: 'offline' }));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncNow();
  });
  setInterval(() => {
    if (document.visibilityState === 'visible') syncNow();
  }, 60_000);
  syncNow();
}
