/**
 * POST /api/sync
 * The phone sends everything it changed since its last sync, and gets back
 * everything that changed on the server since then (e.g. edits from another device).
 *
 * Conflict rule: per record, the most recent edit (updatedAt) wins.
 * Events are append-only, so they never conflict.
 */
import { json, type Env } from '../../server/env';

interface InRecord { id: string; type: string; data: unknown; updatedAt: number; deleted: boolean }
interface InEvent { id: string; taskId: string | null; type: string; at: number; xp: number; data?: unknown }
interface SyncBody { lastRev: number; records?: InRecord[]; events?: InEvent[] }

const PAGE = 1000;
const MAX_IN = 2000;
const RECORD_TYPES = new Set(['task', 'area', 'setting', 'reward', 'meal', 'food']);

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let body: SyncBody;
  try {
    body = (await request.json()) as SyncBody;
  } catch {
    return json({ error: 'bad_json' }, 400);
  }
  const lastRev = Number.isFinite(body.lastRev) ? Math.max(0, Math.floor(body.lastRev)) : 0;
  const records = (body.records ?? []).filter(
    (r) => typeof r.id === 'string' && RECORD_TYPES.has(r.type) && Number.isFinite(r.updatedAt),
  );
  const events = (body.events ?? []).filter((e) => typeof e.id === 'string' && typeof e.type === 'string' && Number.isFinite(e.at));
  if (records.length + events.length > MAX_IN) return json({ error: 'too_many' }, 413);

  const db = env.DB;
  const incoming = records.length + events.length;

  if (incoming > 0) {
    // Reserve a block of revision numbers atomically.
    const row = await db.prepare(`UPDATE meta SET v = v + ?1 WHERE k = 'rev' RETURNING v`).bind(incoming).first<{ v: number }>();
    if (!row) return json({ error: 'meta_missing' }, 500);
    let rev = row.v - incoming;

    const stmts: D1PreparedStatement[] = [];
    const upsert = db.prepare(
      `INSERT INTO records (id, type, data, updated_at, deleted, rev) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT(id) DO UPDATE SET type = excluded.type, data = excluded.data, updated_at = excluded.updated_at,
         deleted = excluded.deleted, rev = excluded.rev
       WHERE excluded.updated_at >= records.updated_at`,
    );
    for (const r of records) {
      rev += 1;
      stmts.push(upsert.bind(r.id, r.type, JSON.stringify(r.data ?? {}), Math.floor(r.updatedAt), r.deleted ? 1 : 0, rev));
    }
    const insertEvent = db.prepare(
      `INSERT OR IGNORE INTO events (id, task_id, type, at, xp, data, rev) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
    );
    for (const e of events) {
      rev += 1;
      stmts.push(
        insertEvent.bind(e.id, e.taskId ?? null, e.type, Math.floor(e.at), Math.round(e.xp || 0), e.data === undefined ? null : JSON.stringify(e.data), rev),
      );
    }
    await db.batch(stmts);
  }

  const [recRows, evRows] = await Promise.all([
    db.prepare(`SELECT id, type, data, updated_at, deleted, rev FROM records WHERE rev > ?1 ORDER BY rev LIMIT ?2`).bind(lastRev, PAGE).all<{
      id: string; type: string; data: string; updated_at: number; deleted: number; rev: number;
    }>(),
    db.prepare(`SELECT id, task_id, type, at, xp, data, rev FROM events WHERE rev > ?1 ORDER BY rev LIMIT ?2`).bind(lastRev, PAGE).all<{
      id: string; task_id: string | null; type: string; at: number; xp: number; data: string | null; rev: number;
    }>(),
  ]);

  const recs = recRows.results ?? [];
  const evs = evRows.results ?? [];
  const hasMore = recs.length === PAGE || evs.length === PAGE;
  // If one list was truncated, only advance to the lowest "last rev" of the truncated lists so nothing is skipped.
  let newRev = lastRev;
  const maxRec = recs.length ? recs[recs.length - 1].rev : lastRev;
  const maxEv = evs.length ? evs[evs.length - 1].rev : lastRev;
  if (recs.length === PAGE && evs.length === PAGE) newRev = Math.min(maxRec, maxEv);
  else if (recs.length === PAGE) newRev = maxRec;
  else if (evs.length === PAGE) newRev = maxEv;
  else newRev = Math.max(maxRec, maxEv);

  return json({
    rev: newRev,
    hasMore,
    records: recs.map((r) => ({ id: r.id, type: r.type, data: JSON.parse(r.data), updatedAt: r.updated_at, deleted: r.deleted === 1 })),
    events: evs.map((e) => ({ id: e.id, taskId: e.task_id, type: e.type, at: e.at, xp: e.xp, data: e.data ? JSON.parse(e.data) : undefined })),
  });
};
