/**
 * The food database: CoFID (loaded from /data/cofid-2021.json, cached offline by the service worker),
 * the everyday catalogue (src/food/catalogue.ts) and custom foods saved in IndexedDB.
 */
import type { CustomFood, DietProfile, Nutrients } from '../types';
import { CATALOGUE, type CatalogueEntry } from './catalogue';
import { TAG, inferTags } from './tags';

export interface Food {
  id: string;
  name: string;
  /** CoFID group code ('' for foods that aren't from CoFID) */
  group: string;
  per100: Nutrients;
  tags: number;
  /** grams (ml) per unit */
  units: Record<string, number>;
  /** default unit when none is typed */
  unit: string;
  liquid: boolean;
  aliases: string[];
  source: 'cofid' | 'catalogue' | 'custom';
  /** For catalogue entries: the CoFID food they're based on */
  baseId?: string;
  combo?: CatalogueEntry['combo'];
  /** Show the word that was typed ("Gin") rather than the food's name */
  nameFromAlias?: boolean;
  /** Your foods (scans, labels): vitamins and minerals the label didn't give, borrowed from the closest CoFID food */
  filled?: { from: string; keys: string[] };
  // search data
  tokens: string[];
  firstTokens: Set<string>;
  aliasNorm: string[];
  aliasTokens: Set<string>;
}

export interface FoodIndex {
  foods: Food[];
  byId: Map<string, Food>;
  aliasMap: Map<string, Food>;
  source: string;
}

// ---------- text normalising ----------

const STOP = new Set(['of', 'a', 'an', 'the', 'with', 'and', 'in', 'some', 'my', 'x', 'on', 'for', 'from', 'to', 'type', 'average', 'retail', 'homemade',
  // Shop names: "choco pops m&s" should still match "choco pops"
  'm', 's', 'ms', 'marks', 'spencer', 'spencers', 'waitrose', 'sainsbury', 'sainsburys', 'tesco', 'asda', 'aldi', 'lidl', 'morrisons', 'ocado']);
const TOKEN_SYN: Record<string, string[]> = {
  yoghurt: ['yogurt'], soy: ['soya'], chickpea: ['chick', 'pea'], chickpeas: ['chick', 'pea'], gf: ['gluten', 'free'],
  houmous: ['hummus'], humous: ['hummus'], chilli: ['chili'], whisky: ['whiskey'], veg: ['vegetable'], veggie: ['vegetable'],
  spuds: ['potato'], beanz: ['baked', 'bean'], fillet: ['fillet'], rose: ['rose'], 'rosé': ['rose'],
};

export function singular(t: string): string {
  if (t.length <= 3) return t;
  if (/(potato|tomato|mango)es$/.test(t)) return t.slice(0, -2);
  if (/(ch|sh|ss|x)es$/.test(t)) return t.slice(0, -2);
  if (t.endsWith('ies')) return t.slice(0, -3) + 'y';
  if (t.endsWith('s') && !/(ss|us|is|ous)$/.test(t)) return t.slice(0, -1);
  return t;
}

export function tokenize(text: string, keepStop = false): string[] {
  const out: string[] = [];
  const parts = text
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/é/g, 'e')
    .replace(/([a-z])-(?=[a-z])/g, '$1 ')
    .split(/[^a-z0-9%.-]+/)
    .map((t) => t.replace(/^[.-]+|[.-]+$/g, ''))
    .filter(Boolean);
  for (const p of parts) {
    if (!keepStop && STOP.has(p)) continue;
    const syn = TOKEN_SYN[p];
    if (syn) out.push(...syn);
    else out.push(singular(p));
  }
  return out;
}

export function normPhrase(text: string): string {
  return tokenize(text).join(' ');
}

// ---------- default portions for CoFID foods ----------

const LIQUID_GROUP = /^(P|Q|B[A-C]|FC|PE)/;

function defaultServing(group: string, name: string): { unit: string; grams: number; liquid: boolean } {
  const n = name.toLowerCase();
  const liquid = LIQUID_GROUP.test(group) && !/powder|granules|undiluted|concentrate|leaves|infusion, .*dry/.test(n);
  if (/^QA|^QC/.test(group)) return { unit: 'pint', grams: 568, liquid: true };
  if (/^QE/.test(group)) return { unit: 'glass', grams: 175, liquid: true };
  if (/^Q[FG]/.test(group)) return { unit: 'glass', grams: 50, liquid: true };
  if (/^Q[IK]/.test(group)) return { unit: 'single', grams: 25, liquid: true };
  if (/^Q/.test(group)) return { unit: 'can', grams: 275, liquid: true };
  if (liquid) return { unit: /^FC|^PE/.test(group) ? 'glass' : /^PAC|^P$/.test(group) ? 'mug' : 'glass', grams: /^FC|^PE/.test(group) ? 150 : /^PA/.test(group) ? 260 : /^B/.test(group) ? 200 : 250, liquid };
  if (/\braw\b/.test(n) && /^A[ACD]/.test(group)) return { unit: 'portion', grams: 75, liquid: false };
  const table: [RegExp, number][] = [
    [/^AA/, 30], [/^AB/, 180], [/^AC/, 180], [/^AD/, 220], [/^AE/, 300], [/^A[FG]/, 36], [/^AI/, 40], [/^AK/, 15], [/^AM/, 15],
    [/^AN/, 60], [/^AO/, 50], [/^AP/, 60], [/^AS/, 120], [/^AT/, 150], [/^A$/, 150],
    [/^BL/, 30], [/^BN/, 125], [/^BP/, 70], [/^BJ/, 30], [/^BR/, 100], [/^BT/, 10], [/^BV/, 150], [/^BH/, 10],
    [/^CA/, 50], [/^C/, 120],
    [/^DA[PR]/, 165], [/^DA/, 180], [/^DB/, 130], [/^DF/, 80], [/^DG/, 80], [/^DI/, 10], [/^DR/, 200], [/^D$/, 80],
    [/^F/, 80], [/^G/, 30], [/^H/, 2],
    [/^JK|^JM/, 100], [/^JR|^J$/, 300], [/^J/, 140],
    [/^MAA/, 25], [/^MI/, 45], [/^MG/, 100], [/^MR|^MIG/, 300], [/^MB/, 100], [/^M/, 140],
    [/^O/, 10], [/^S[CN]/, 30], [/^SE/, 45], [/^S/, 15],
    [/^WA/, 300], [/^WY/, 3], [/^W/, 30],
  ];
  for (const [re, g] of table) if (re.test(group)) return { unit: 'portion', grams: g, liquid: false };
  return { unit: 'portion', grams: 100, liquid: false };
}

// ---------- building the index ----------

function withSearch(f: Omit<Food, 'tokens' | 'firstTokens' | 'aliasNorm' | 'aliasTokens'>, baseName = ''): Food {
  const tokens = [...new Set([...tokenize(f.name), ...tokenize(baseName)])];
  const firstTokens = new Set([...tokenize(f.name.split(',')[0]), ...tokenize(baseName.split(',')[0])]);
  const aliasNorm = f.aliases.map(normPhrase).filter(Boolean);
  const aliasTokens = new Set(aliasNorm.flatMap((a) => a.split(' ')));
  return { ...f, tokens, firstTokens, aliasNorm, aliasTokens };
}

interface CofidFile { source: string; keys: string[]; foods: (string | number | null)[][] }

let cofidCache: Promise<CofidFile> | null = null;
function loadCofid(): Promise<CofidFile> {
  if (!cofidCache) {
    cofidCache = fetch('/data/cofid-2021.json').then((r) => {
      if (!r.ok) throw new Error(`Food data failed to load (${r.status})`);
      return r.json() as Promise<CofidFile>;
    });
    cofidCache.catch(() => (cofidCache = null));
  }
  return cofidCache;
}

export function customToFood(c: CustomFood): Food {
  const tags = c.tags ?? inferTags(c.name, '', c.per100.lactose, c.per100.alcohol);
  return withSearch({
    id: c.id,
    name: c.name,
    group: '',
    per100: c.per100,
    tags: tags | (c.liquid && !(tags & TAG.alcohol) ? TAG.drink : 0),
    units: { ...(c.pack ? { pack: c.pack } : {}), [c.servingLabel || 'serving']: c.serving, [c.liquid ? 'ml' : 'g']: 1 },
    unit: c.servingLabel || 'serving',
    liquid: c.liquid,
    aliases: [c.name, ...c.aliases],
    source: 'custom',
  });
}

export async function buildIndex(custom: CustomFood[], profile: DietProfile): Promise<FoodIndex> {
  const data = await loadCofid();
  const foods: Food[] = [];
  const byId = new Map<string, Food>();
  const byName = new Map<string, Food>();
  const k = data.keys;

  for (const row of data.foods) {
    const [code, name, group, ...vals] = row as [string, string, string, ...(number | null)[]];
    const per100: Nutrients = {};
    vals.forEach((v, i) => {
      if (v !== null && v !== undefined) per100[k[i]] = v;
    });
    const serving = defaultServing(group, name);
    const f = withSearch({
      id: code,
      name,
      group,
      per100,
      tags: inferTags(name, group, per100.lactose, per100.alcohol),
      units: { [serving.unit]: serving.grams, [serving.liquid ? 'ml' : 'g']: 1 },
      unit: serving.unit,
      liquid: serving.liquid,
      aliases: [],
      source: 'cofid',
    });
    foods.push(f);
    byId.set(code, f);
    byName.set(name, f);
  }

  for (const e of CATALOGUE) {
    const base = e.cofid ? byName.get(e.cofid) : undefined;
    if (e.cofid && !base) {
      console.warn('Catalogue food not found in CoFID:', e.cofid);
      continue;
    }
    const per100 = e.per100 ?? base?.per100 ?? {};
    const units = { ...e.units };
    const liquid = e.liquid ?? base?.liquid ?? false;
    if (!units.g && !units.ml) units[liquid ? 'ml' : 'g'] = 1;
    if (e.id === 'water') {
      units.bottle = profile.bottleMl;
      units.flask = profile.bottleMl;
      units['hydro flask'] = profile.bottleMl;
    }
    const tags = (base?.tags ?? inferTags(e.name + ' ' + e.aliases.join(' '), e.group ?? '', per100.lactose, per100.alcohol)) | (e.addTags ?? 0);
    const f = withSearch({
      id: e.id,
      name: e.name,
      group: base?.group ?? e.group ?? '',
      per100,
      tags: e.addTags && e.addTags & TAG.glutenFree ? tags & ~TAG.gluten : tags,
      units,
      unit: e.unit,
      liquid,
      aliases: e.id === 'water' ? [...e.aliases, 'flask', 'hydro flask', 'hydroflask', profile.bottleName.toLowerCase(), 'bottle of water'] : e.aliases,
      source: 'catalogue',
      baseId: base?.id,
      combo: e.combo,
      nameFromAlias: e.nameFromAlias,
    }, base?.name);
    foods.push(f);
    byId.set(f.id, f);
  }

  const cofid = foods.filter((f) => f.source === 'cofid');
  const cofidWords = new Set(cofid.flatMap((f) => f.tokens));
  const cofidIndex: FoodIndex = { foods: cofid, byId, aliasMap: new Map(), source: data.source };
  for (const c of custom) {
    if (c.deleted) continue;
    const f = customToFood(c);
    const fill = fillMissing(f, cofidIndex, cofidWords);
    if (fill) {
      f.per100 = { ...fill.from.per100, ...f.per100 };
      for (const k of Object.keys(f.per100)) if (!FILL_KEYS.includes(k) && c.per100[k] === undefined) delete f.per100[k];
      f.filled = { from: fill.from.name, keys: fill.keys };
    }
    foods.push(f);
    byId.set(f.id, f);
  }

  // Exact phrases: custom foods win over the catalogue, which wins over CoFID names.
  const aliasMap = new Map<string, Food>();
  for (const f of foods) if (f.source === 'cofid') aliasMap.set(normPhrase(f.name), f);
  for (const src of ['catalogue', 'custom'] as const) {
    for (const f of foods) if (f.source === src) for (const a of f.aliasNorm) aliasMap.set(a, f);
  }
  const milk = byId.get(profile.milkFoodId);
  if (milk) aliasMap.set('milk', milk);

  return { foods, byId, aliasMap, source: data.source };
}

// ---------- filling gaps in your foods ----------

/** What a label or Open Food Facts usually leaves out, and CoFID has. Never energy, macros or salt: those come from the packet. */
const FILL_KEYS = ['fibre', 'omega3', 'potassium', 'calcium', 'magnesium', 'iron', 'zinc', 'iodine', 'selenium', 'vitA', 'vitC', 'vitD', 'folate', 'b12'];

/** Label words that say nothing about what the food is ("GF", "made without wheat", "reduced fat"). */
const FILL_SKIP = new Set(['free', 'gluten', 'made', 'without', 'wheat', 'lactose', 'dairy', 'reduced', 'low', 'fat', 'sugar', 'salt', 'no', 'added', 'organic', 'british', 'fresh', 'finest', 'extra', 'light', 'lighter', 'large', 'small', 'mini', 'pack']);

const close = (a: number | undefined, b: number | undefined, abs: number, rel: number) =>
  a === undefined || b === undefined || Math.abs(a - b) <= Math.max(abs, rel * Math.max(a, b));

/**
 * The closest CoFID food to one of yours, used to estimate the vitamins and minerals its label didn't list.
 * Only words CoFID knows are searched (so brand names drop out), and the match must look like the same kind of food:
 * liquid or not, and similar energy, protein and fat. No good match: nothing is filled.
 */
function fillMissing(f: Food, cofid: FoodIndex, words: Set<string>): { from: Food; keys: string[] } | null {
  const missing = FILL_KEYS.filter((k) => f.per100[k] === undefined);
  if (missing.length < 3 || f.per100.kcal === undefined) return null;
  const query = normPhrase(f.name).split(' ').filter((w) => words.has(w) && !FILL_SKIP.has(w)).join(' ');
  if (!query) return null;
  let best = null as { from: Food; keys: string[]; score: number } | null;
  for (const h of searchFoods(cofid, query, { limit: 12 })) {
    const c = h.food;
    if (c.liquid !== f.liquid) continue;
    // Partial matches ("wholegrain crackers" → "Cream crackers") are fine when the nutrition lines up below.
    if (h.score <= 0) continue;
    const p = f.per100;
    const q = c.per100;
    if (!close(p.kcal, q.kcal, 40, 0.35) || !close(p.prot, q.prot, 3, 0.5) || !close(p.fat, q.fat, 3, 0.6)) continue;
    const keys = missing.filter((k) => q[k] !== undefined);
    if (!keys.length) continue;
    // Among about-equally good matches, take the one with the fullest data.
    if (!best || (h.score >= best.score - 6 && keys.length > best.keys.length)) best = { from: c, keys, score: best?.score ?? h.score };
  }
  return best ? { from: best.from, keys: best.keys } : null;
}

// ---------- search ----------

export interface SearchHit { food: Food; score: number; exact: boolean; allMatched: boolean }

const DAIRY_WORDS = /\b(dairy|cow|semi|skimmed|whole milk|lactose)\b/;

/** boost: how often you've had each food (from your meals). Foods you eat rank higher, among similar matches. */
export function searchFoods(index: FoodIndex, query: string, opts: { limit?: number; profile?: DietProfile; prefix?: boolean; boost?: Map<string, number> } = {}): SearchHit[] {
  const limit = opts.limit ?? 8;
  const norm = normPhrase(query);
  if (!norm) return [];
  const q = norm.split(' ');
  const exactFood = index.aliasMap.get(norm);
  const hits: SearchHit[] = [];
  const raw = q.includes('raw');
  const avoidLactose = opts.profile?.prefs.avoidLactose && !DAIRY_WORDS.test(query.toLowerCase());

  for (const f of index.foods) {
    let score = 0;
    let matched = 0;
    for (let i = 0; i < q.length; i++) {
      const t = q[i];
      const last = i === q.length - 1;
      if (f.aliasTokens.has(t) || f.tokens.includes(t)) {
        matched++;
        score += 10;
        if (f.firstTokens.has(t)) score += 4;
      } else if ((opts.prefix ? last : true) && t.length >= 3 && (f.tokens.some((x) => x.startsWith(t)) || [...f.aliasTokens].some((x) => x.startsWith(t)))) {
        matched++;
        score += last && opts.prefix ? 7 : 4;
      } else {
        score -= 9;
      }
    }
    if (!matched) continue;
    // Prefer short, specific names; prefer everyday foods; push raw ingredients down.
    const extra = Math.max(0, f.tokens.length - matched);
    score -= Math.min(extra, 12) * 0.6;
    if (f.source === 'catalogue') score += 7;
    if (f.source === 'custom') score += 9;
    if (f.aliasNorm.some((a) => a === norm)) score += 40;
    else if (f.aliasNorm.some((a) => a.startsWith(norm))) score += 6;
    if (!raw && f.tags & TAG.raw) score -= 6;
    if (avoidLactose && f.tags & TAG.lactose) score -= 3;
    const used = opts.boost?.get(f.id);
    // Only when every word matched: "chicken wrap" mustn't surface eggs ("Eggs, chicken, ...") just because you eat them.
    if (used && matched === q.length) score += Math.min(12, 5 + 2 * Math.log2(used));
    hits.push({ food: f, score, exact: f === exactFood, allMatched: matched === q.length });
  }
  if (exactFood && !hits.some((h) => h.food === exactFood)) hits.push({ food: exactFood, score: 999, exact: true, allMatched: true });
  for (const h of hits) if (h.exact) h.score += 1000;
  hits.sort((a, b) => b.score - a.score);

  // Hide a CoFID food when its everyday catalogue version is also listed.
  const shownBases = new Set(hits.slice(0, limit * 3).filter((h) => h.food.baseId).map((h) => h.food.baseId));
  return hits.filter((h) => !(h.food.source === 'cofid' && shownBases.has(h.food.id))).slice(0, limit);
}
