/**
 * Food review helper for Claude Code (used by the /food-review skill). Run it through the launcher:
 *
 *   node scripts/food-tool.mjs pull [--days 7]     fetch meals from the live D1 into .food-review/pulled.json
 *   node scripts/food-tool.mjs pending             list meals that still need a review (from pulled.json)
 *   node scripts/food-tool.mjs show <mealId>       print one meal as JSON
 *   node scripts/food-tool.mjs search "<words>"    search the food list the app uses
 *   node scripts/food-tool.mjs food <foodId>       a food's values per 100 g/ml and its units
 *   node scripts/food-tool.mjs parse "<text>"      parse meal text exactly as the app would
 *   node scripts/food-tool.mjs analyse             last 7 days vs targets, plus the week's patterns
 *   node scripts/food-tool.mjs push <file.json>    write reviewed meals (and the day's note / week summary) back to D1
 *
 * Writes are guarded: a meal is only updated if it hasn't changed since it was pulled.
 * Every write takes a fresh revision number so all devices pick it up on their next sync.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CustomFood, DietProfile, Meal, MealItem, SavedMeal } from '../src/types';
import { buildIndex, searchFoods, type FoodIndex } from '../src/food/foods';
import { parseMeal } from '../src/food/parse';
import { buildMemory } from '../src/food/memory';
import { DEFAULT_PROFILE, dailyTargets, fmtNutrient } from '../src/food/nutrients';
import { addDays, adviceForDay, itemNutrients, sumItems, summarizeDay, summarizeWeek, todayStr } from '../src/food/analysis';
import { dayWheel, spokesFor } from '../src/food/wheel';
import { tagChips } from '../src/food/tags';

const ROOT = process.cwd();
const DIR = join(ROOT, '.food-review');
const PULLED = join(DIR, 'pulled.json');
const DB_NAME = 'sigil-db';

interface Row { id: string; type: string; updated_at: number; data: string }
interface Pulled {
  pulledAt: number;
  profile: DietProfile;
  savedMeals: SavedMeal[];
  customFoods: CustomFood[];
  meals: { id: string; updatedAt: number; data: Meal }[];
}

// ---------- wrangler ----------

/** Runs the project's own wrangler through Node directly (no shell, so SQL needs no escaping on Windows). */
function wrangler(args: string[]): string {
  const bin = join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
  try {
    return execFileSync(process.execPath, [bin, 'd1', 'execute', DB_NAME, '--remote', ...args], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string };
    const msg = `${err.stderr ?? ''}${err.stdout ?? ''}`;
    if (/not logged in|login|authenticat/i.test(msg)) throw new Error('Wrangler is not logged in to Cloudflare. Run: npx wrangler login');
    throw new Error(`wrangler failed:\n${msg.slice(-2000)}`);
  }
}

function query<T>(sql: string): T[] {
  const out = wrangler(['--json', '--command', sql.replace(/\s+/g, ' ').trim()]);
  const start = out.indexOf('[');
  const parsed = JSON.parse(out.slice(start));
  return parsed[0].results as T[];
}

function runFile(sql: string): void {
  mkdirSync(DIR, { recursive: true });
  const file = join(DIR, 'write.sql');
  writeFileSync(file, sql, 'utf8');
  wrangler(['--file', file, '-y']);
}

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

// ---------- food index ----------

let indexPromise: Promise<FoodIndex> | null = null;
function index(profile: DietProfile = loadPulled()?.profile ?? DEFAULT_PROFILE, custom: CustomFood[] = loadPulled()?.customFoods ?? []) {
  if (!indexPromise) {
    const data = JSON.parse(readFileSync(join(ROOT, 'public/data/cofid-2021.json'), 'utf8'));
    (globalThis as { fetch?: unknown }).fetch = async () => ({ ok: true, json: async () => data });
    indexPromise = buildIndex(custom, profile);
  }
  return indexPromise;
}

function loadPulled(): Pulled | null {
  return existsSync(PULLED) ? (JSON.parse(readFileSync(PULLED, 'utf8')) as Pulled) : null;
}
function needPulled(): Pulled {
  const p = loadPulled();
  if (!p) throw new Error('Run "pull" first.');
  return p;
}

const isWaterOnly = (m: Meal) => m.items.length > 0 && m.items.every((i) => i.foodId === 'water');
/** A meal needs a review when it has none (the app clears the review whenever the items change). */
const needsReview = (m: Meal) => !m.deleted && !m.review && m.slot !== 'supplement' && !isWaterOnly(m) && (m.items.length > 0 || m.text.trim().length > 0);

// ---------- commands ----------

async function pull(days: number) {
  const from = addDays(todayStr(), -days);
  const rows = query<Row>(`
    SELECT id, type, updated_at, data FROM records WHERE deleted = 0 AND (
      type = 'food'
      OR (type = 'setting' AND id IN ('dietProfile', 'savedMeals', 'claudeNote'))
      OR (type = 'meal' AND (json_extract(data, '$.date') >= ${q(from)} OR json_extract(data, '$.review') IS NULL))
    )`);
  const setting = (id: string) => {
    const r = rows.find((x) => x.type === 'setting' && x.id === id);
    return r ? JSON.parse(r.data).value : undefined;
  };
  const p = (setting('dietProfile') ?? {}) as Partial<DietProfile>;
  const profile: DietProfile = { ...DEFAULT_PROFILE, ...p, prefs: { ...DEFAULT_PROFILE.prefs, ...(p.prefs ?? {}) } };
  const pulled: Pulled = {
    pulledAt: Date.now(),
    profile,
    savedMeals: (setting('savedMeals') ?? []) as SavedMeal[],
    customFoods: rows.filter((r) => r.type === 'food').map((r) => JSON.parse(r.data) as CustomFood),
    meals: rows
      .filter((r) => r.type === 'meal')
      .map((r) => ({ id: r.id, updatedAt: r.updated_at, data: JSON.parse(r.data) as Meal }))
      .sort((a, b) => a.data.date.localeCompare(b.data.date) || a.data.createdAt - b.data.createdAt),
  };
  mkdirSync(DIR, { recursive: true });
  writeFileSync(PULLED, JSON.stringify(pulled, null, 2), 'utf8');
  const pending = pulled.meals.filter((m) => needsReview(m.data));
  console.log(`Pulled ${pulled.meals.length} meals (since ${from}, plus any unreviewed) and ${pulled.customFoods.length} custom foods.`);
  console.log(`${pending.length} ${pending.length === 1 ? "meal needs" : "meals need"} a review. Run "pending" to see them.`);
}

async function pending() {
  const p = needPulled();
  const idx = await index(p.profile, p.customFoods);
  const list = p.meals.filter((m) => needsReview(m.data));
  if (!list.length) return console.log('Nothing to review.');
  const dow = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short' });
  for (const { id, updatedAt, data: m } of list) {
    const total = sumItems(m.items, idx);
    console.log(`\n=== ${m.date} (${dow(m.date)}) ${m.slot}${m.workLunch ? ' [catered work lunch]' : ''}  id=${id}  updatedAt=${updatedAt}`);
    console.log(`text: ${JSON.stringify(m.text)}${m.note ? `  note: ${JSON.stringify(m.note)}` : ''}`);
    for (const it of m.items) {
      const f = it.foodId ? idx.byId.get(it.foodId) : undefined;
      const n = itemNutrients(it, idx);
      const flags = [
        !it.foodId && !it.per100 ? 'NOT RECOGNISED' : '',
        it.foodId && !f && !it.per100 ? `UNKNOWN FOOD ID ${it.foodId}` : '',
        it.per100 ? 'inline values' : '',
        it.estimate ? 'estimate' : '',
        ...(f ? tagChips(f.tags) : []),
      ].filter(Boolean);
      console.log(`  - ${it.name} | ${it.grams}${f?.liquid ? 'ml' : 'g'} | ${Math.round(n.kcal ?? 0)} kcal, P${Math.round(n.prot ?? 0)} | foodId=${it.foodId ?? 'null'} | from "${it.text}"${flags.length ? ` | ${flags.join(', ')}` : ''}`);
    }
    console.log(`  total: ${Math.round(total.kcal ?? 0)} kcal, protein ${Math.round(total.prot ?? 0)} g, fibre ${Math.round(total.fibre ?? 0)} g, salt ${(total.salt ?? 0).toFixed(1)} g`);
  }
}

function show(id: string) {
  const m = needPulled().meals.find((x) => x.id === id);
  if (!m) throw new Error(`No pulled meal with id ${id}`);
  console.log(JSON.stringify(m, null, 2));
}

async function search(words: string) {
  const idx = await index();
  for (const h of searchFoods(idx, words, { limit: 12, profile: loadPulled()?.profile ?? DEFAULT_PROFILE })) {
    const f = h.food;
    console.log(`${f.id} | ${f.name} | ${Math.round(f.per100.kcal ?? 0)} kcal/100${f.liquid ? 'ml' : 'g'} | units ${JSON.stringify(f.units)} | ${f.source}${h.exact ? ' | EXACT' : ''}${tagChips(f.tags).length ? ` | ${tagChips(f.tags).join(', ')}` : ''}`);
  }
}

async function food(id: string) {
  const idx = await index();
  const f = idx.byId.get(id);
  if (!f) throw new Error(`No food with id ${id}`);
  console.log(JSON.stringify({ id: f.id, name: f.name, source: f.source, liquid: f.liquid, units: f.units, defaultUnit: f.unit, tags: tagChips(f.tags), per100: f.per100 }, null, 2));
}

async function parse(text: string) {
  const pulled = loadPulled();
  const p = pulled?.profile ?? DEFAULT_PROFILE;
  const idx = await index();
  // Same as the phone: words Matt has typed before give what the meal ended up with last time.
  const memory = pulled ? buildMemory(pulled.meals.map((m) => m.data), idx, p) : undefined;
  for (const it of parseMeal(text, idx, p, memory)) {
    const n = itemNutrients(it, idx);
    console.log(`${it.confidence.padEnd(5)} ${String(it.grams).padStart(5)}  ${it.foodId ?? 'null'} | ${it.name} | ${Math.round(n.kcal ?? 0)} kcal | from "${it.text}"${it.remembered ? ' | as last time' : ''}`);
  }
}

async function analyse() {
  const p = needPulled();
  const idx = await index(p.profile, p.customFoods);
  const meals = p.meals.map((m) => m.data);
  const targets = dailyTargets(p.profile);
  const today = todayStr();
  console.log(`Targets: ${targets.kcal} kcal, protein ${targets.prot} g, fibre ${targets.fibre} g. Spokes hit out of 12.`);
  for (let i = 6; i >= 0; i--) {
    const date = addDays(today, -i);
    const d = summarizeDay(date, meals, idx);
    if (!d.mealCount && !d.alcoholUnits) {
      console.log(`${date}: nothing logged`);
      continue;
    }
    const spokes = spokesFor(dayWheel(d), targets);
    const low = spokes.filter((s) => s.pct < 0.7).map((s) => `${s.short} ${Math.round(s.pct * 100)}%`);
    console.log(
      `${date}: ${Math.round(d.totals.kcal ?? 0)} kcal, P ${Math.round(d.totals.prot ?? 0)} g, fibre ${Math.round(d.totals.fibre ?? 0)} g, 5-a-day ${d.fiveADay}, fluids ${(d.fluidsMl / 1000).toFixed(1)}/${(d.fluidTargetMl / 1000).toFixed(1)} L, ` +
        `units ${d.alcoholUnits.toFixed(1)}, salt ${fmtNutrient('salt', d.totals.salt)}, gluten meals ${d.glutenMeals}, vitamin ${d.supplementTaken ? 'yes' : 'no'}, ` +
        `hit ${spokes.filter((s) => s.pct >= 1).length}/12${low.length ? ` | low: ${low.join(', ')}` : ''}${d.unmatched ? ` | ${d.unmatched} unrecognised` : ''}`,
    );
  }
  const week = summarizeWeek(today, meals, idx);
  console.log(`\nThis week (Mon start): ${week.loggedDays} days logged, ${week.units.toFixed(1)} units, ${week.glutenMeals} gluten meals (fine: ~${p.profile.prefs.glutenPerWeek}).`);
  const advice = adviceForDay(summarizeDay(today, meals, idx), week, p.profile, idx, 24);
  if (advice.length) console.log(`The app's own tips for today:\n${advice.map((a) => `  - [${a.kind}] ${a.text}`).join('\n')}`);

  // Earlier notes, so today's doesn't repeat them, and so a week summary can draw on them.
  const notes = currentNotes();
  const thisWeek = mondayOf(today);
  const lastWeek = addDays(thisWeek, -7);
  for (const [label, start] of [['Last week', lastWeek], ['This week', thisWeek]] as const) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i)).filter((d) => notes.days[d]);
    console.log(`\n${label} (from ${start}): ${days.length ? `${days.length} daily note${days.length === 1 ? '' : 's'}` : 'no daily notes'}, ${notes.weeks[start] ? 'summary written' : 'no summary yet'}`);
    for (const d of days) console.log(`  ${d}: ${notes.days[d].text.replace(/\n+/g, ' / ')}`);
  }
}

interface PushFile {
  meals?: { id: string; expectUpdatedAt: number; data: Meal }[];
  /** Today's note: shown on the Food tab for this day only, and in the week's notes on Progress */
  note?: string;
  /** Which day the note belongs to (YYYY-MM-DD). Default: today. */
  noteDate?: string;
  /** End-of-week summary, shown at the top of that week's notes on Progress */
  weekNote?: string;
  /** The Monday of the week the summary covers. Default: this week's Monday. */
  weekOf?: string;
}

interface NoteEntry { at: number; text: string }
interface NotesValue { days: Record<string, NoteEntry>; weeks: Record<string, NoteEntry> }

/** Claude's notes as stored now, with the older single 'claudeNote' folded in under the day it was written. */
function currentNotes(): NotesValue {
  const rows = query<{ id: string; data: string }>(`SELECT id, data FROM records WHERE id IN ('claudeNotes', 'claudeNote') AND deleted = 0`);
  const get = (id: string) => {
    const r = rows.find((x) => x.id === id);
    return r ? JSON.parse(r.data).value : undefined;
  };
  const v = (get('claudeNotes') ?? {}) as Partial<NotesValue>;
  const notes: NotesValue = { days: v.days ?? {}, weeks: v.weeks ?? {} };
  const old = get('claudeNote') as NoteEntry | undefined;
  if (old?.text) {
    const d = new Date(old.at);
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    notes.days[date] ??= old;
  }
  return notes;
}

/** This week's Monday. */
function mondayOf(date: string): string {
  const dow = (new Date(`${date}T12:00:00`).getDay() + 6) % 7;
  return addDays(date, -dow);
}

function validateMeal(id: string, m: Meal) {
  if (m.id !== id) throw new Error(`Meal ${id}: data.id does not match.`);
  if (m.deleted) throw new Error(`Meal ${id}: deleting is not allowed here.`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(m.date)) throw new Error(`Meal ${id}: bad date ${m.date}.`);
  if (!['breakfast', 'lunch', 'dinner', 'snack', 'drinks', 'supplement'].includes(m.slot)) throw new Error(`Meal ${id}: bad slot ${m.slot}.`);
  if (!m.review || m.review.by !== 'claude' || !m.review.note?.trim()) throw new Error(`Meal ${id}: needs review: { note, by: 'claude' }.`);
  m.items.forEach((it: MealItem, i) => {
    if (!it.id || typeof it.name !== 'string') throw new Error(`Meal ${id} item ${i}: needs id and name.`);
    if (!(typeof it.grams === 'number' && it.grams > 0 && it.grams < 5000)) throw new Error(`Meal ${id} item ${i} (${it.name}): grams must be a positive number.`);
    if (!it.foodId && !it.per100) throw new Error(`Meal ${id} item ${i} (${it.name}): needs a foodId or per100 values.`);
  });
}

async function push(file: string) {
  const body = JSON.parse(readFileSync(file, 'utf8')) as PushFile;
  const meals = body.meals ?? [];
  const idx = await index();
  for (const m of meals) {
    validateMeal(m.id, m.data);
    for (const it of m.data.items) {
      if (it.foodId && !it.per100 && !idx.byId.get(it.foodId)) throw new Error(`Meal ${m.id}: food id "${it.foodId}" isn't in the food list. Use an existing id, or add per100 values inline.`);
    }
  }
  const hasNotes = !!(body.note?.trim() || body.weekNote?.trim());
  const day = body.noteDate ?? todayStr();
  const week = body.weekOf ?? mondayOf(todayStr());
  for (const [k, v] of [['noteDate', day], ['weekOf', week]] as const) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error(`${k} must be YYYY-MM-DD.`);
  }
  if (body.weekOf && mondayOf(week) !== week) throw new Error(`weekOf must be a Monday (${week} isn't).`);
  const writes = meals.length + (hasNotes ? 1 : 0);
  if (!writes) return console.log('Nothing to push.');

  const now = Date.now();
  const lines = [`UPDATE meta SET v = v + ${writes} WHERE k = 'rev';`];
  let k = writes - 1;
  for (const m of meals) {
    const { dirty: _dirty, ...rest } = m.data as Meal & { dirty?: number };
    const data = { ...rest, updatedAt: now, review: { ...m.data.review!, at: now, by: 'claude' as const } };
    lines.push(
      `UPDATE records SET data = ${q(JSON.stringify(data))}, updated_at = ${now}, rev = (SELECT v FROM meta WHERE k = 'rev') - ${k} ` +
        `WHERE id = ${q(m.id)} AND type = 'meal' AND updated_at = ${Math.floor(m.expectUpdatedAt)};`,
    );
    k--;
  }
  if (hasNotes) {
    const notes = currentNotes();
    if (body.note?.trim()) notes.days[day] = { at: now, text: body.note.trim() };
    if (body.weekNote?.trim()) notes.weeks[week] = { at: now, text: body.weekNote.trim() };
    // Keep about six months, so the setting stays small.
    const cutoff = addDays(todayStr(), -183);
    for (const map of [notes.days, notes.weeks]) for (const key of Object.keys(map)) if (key < cutoff) delete map[key];
    const data = { id: 'claudeNotes', value: notes, updatedAt: now, deleted: false };
    lines.push(
      `INSERT INTO records (id, type, data, updated_at, deleted, rev) VALUES ('claudeNotes', 'setting', ${q(JSON.stringify(data))}, ${now}, 0, (SELECT v FROM meta WHERE k = 'rev') - ${k}) ` +
        `ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, deleted = 0, rev = excluded.rev;`,
    );
  }
  runFile(lines.join('\n') + '\n');

  // Check what actually landed: a guard that didn't match means the meal changed on a device meanwhile.
  const ids = meals.map((m) => q(m.id)).join(',');
  const after = ids ? query<{ id: string; updated_at: number }>(`SELECT id, updated_at FROM records WHERE id IN (${ids})`) : [];
  const ok = after.filter((r) => r.updated_at === now).map((r) => r.id);
  const skipped = meals.filter((m) => !ok.includes(m.id));
  const noteMsg = [body.note?.trim() ? `the note for ${day}` : '', body.weekNote?.trim() ? `the summary for the week of ${week}` : ''].filter(Boolean).join(' and ');
  console.log(`Updated ${ok.length} of ${meals.length} meal${meals.length === 1 ? '' : 's'}${noteMsg ? `, and ${noteMsg}` : ''}.`);
  for (const s of skipped) console.log(`  SKIPPED ${s.id} (${s.data.date} ${s.data.slot}): it changed since the pull. Pull again and redo it.`);
}

// ---------- main ----------

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  const arg = args.join(' ');
  switch (cmd) {
    case 'pull': {
      const i = args.indexOf('--days');
      return pull(i >= 0 ? Number(args[i + 1]) || 7 : 7);
    }
    case 'pending': return pending();
    case 'show': return show(arg);
    case 'search': return search(arg);
    case 'food': return food(arg);
    case 'parse': return parse(arg);
    case 'analyse': case 'analyze': return analyse();
    case 'push': return push(arg);
    default:
      console.log('Commands: pull [--days N] | pending | show <id> | search <words> | food <id> | parse <text> | analyse | push <file.json>');
  }
}

main().catch((e: Error) => {
  console.error(`Error: ${e.message}`);
  process.exit(1);
});
