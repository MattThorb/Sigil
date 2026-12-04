/**
 * Guesses a category and area for an Inbox item from its title.
 * Runs entirely on the device. Two sources of evidence:
 *   1. a built-in word list (below), so it's useful from day one;
 *   2. your own filed tasks: words you've used before vote for the category and area you filed them under.
 * Every task you file or accept becomes more evidence, so guesses improve over time.
 * It only suggests when one option clearly wins; otherwise it stays quiet.
 */
import type { Area, Category, Task } from './types';

export interface Suggestion {
  category: Category | null;
  areaId: string | null;
}

const STOP = new Set(
  'a an the to for and or of in on at by with my me i some off into from this that it is be get got go'.split(' '),
);

/** Very light stemming so "cables" matches "cable" and "batteries" matches "battery". */
function stem(w: string): string {
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

/** Words (stemmed, minus filler) plus two-word phrases such as "council tax". */
export function tokens(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map(stem);
  const pairs = words.slice(1).map((w, i) => `${words[i]} ${w}`);
  return [...new Set([...words, ...pairs])];
}

// ---------- built-in word list ----------

const CATEGORY_WORDS: [Category, number, string][] = [
  ['need_do', 1, 'fix repair pay book renew call ring email cancel sort clean tidy return submit apply register chase reply post send collect appointment mot service declutter paperwork hoover iron wash laundry tax bill backup update'],
  ['want_do', 1, 'learn try visit see watch read play trip gig concert holiday explore climb hike walk bake cook festival museum restaurant drinks meet film movie day out catch up'],
  ['need_buy', 1, 'replace replacement refill milk bread bulb battery batteries cable charger filter toilet roll shampoo toothpaste detergent grocery groceries plaster medicine ink sock gift present card bin bag'],
  ['need_buy', 0.7, 'buy order'],
  ['want_buy', 1, 'new upgrade gadget treat'],
  // product names alone are weaker evidence: "backup laptop" is a job, not a purchase
  ['want_buy', 0.6, 'headphone trainer smartwatch console lego vinyl jacket camera speaker monitor keyboard ipad laptop tv'],
  ['want_buy', 0.5, 'buy order'],
];

const AREA_WORDS: Record<string, string> = {
  health: 'dentist doctor gp hospital prescription medicine physio optician eye test vitamin blood therapy therapist sleep pharmacy jab vaccine health',
  fitness: 'gym run running jog swim swimming yoga pilates workout bike cycle cycling trainer protein football tennis padel 5k 10k marathon stretch weight hiit step',
  home: 'clean tidy hoover bin shelf garden kitchen bathroom plumber boiler laundry washing paint decorate bulb curtain sofa rent landlord flat house dishwasher fridge oven mould garage hedge lawn tap leak leaking milk bread grocery groceries food shopping',
  career: 'cv interview job work boss promotion linkedin meeting appraisal portfolio client salary contract recruiter',
  finance: 'pay bill bank tax isa pension budget saving invoice insurance credit mortgage council tax loan direct debit refund expense hmrc',
  travel: 'flight hotel trip holiday passport visa airbnb abroad travel luggage suitcase train eurostar airport',
  social: 'mum dad nan gran grandad brother sister birthday party friend mate wedding drinks pub family christmas',
  entertainment: 'gig concert film movie netflix ticket festival show album cinema theatre comedy podcast series music spotify game gaming',
  learning: 'learn course read reading spanish french german italian japanese language study tutorial lesson practice piano guitar class exam duolingo',
  tech: 'laptop phone iphone pc computer cable hdmi usb charger monitor keyboard mouse router wifi backup app software headphone ssd printer ink website domain',
};

/** Usual category for each starter area, used when the words only point to an area. */
const AREA_DEFAULT_CATEGORY: Record<string, Category> = {
  health: 'need_do', home: 'need_do', career: 'need_do', finance: 'need_do',
  fitness: 'want_do', travel: 'want_do', social: 'want_do', entertainment: 'want_do', learning: 'want_do',
};

/** Builds a lookup of phrase → weight, stemming each phrase the same way titles are. */
function wordMap(list: string): Map<string, number> {
  const m = new Map<string, number>();
  // keep known two-word phrases together, then stem each word
  const phrases = ['council tax', 'direct debit', 'eye test', 'toilet roll', 'bin bag', 'day out', 'catch up'];
  let rest = list;
  for (const p of phrases) {
    if (rest.includes(p)) {
      m.set(p.split(' ').map(stem).join(' '), 1.5);
      rest = rest.replace(p, ' ');
    }
  }
  for (const w of rest.split(/\s+/).filter(Boolean)) m.set(stem(w), 1);
  return m;
}

const CATEGORY_MAPS = CATEGORY_WORDS.map(([cat, weight, list]) => ({ cat, weight, words: wordMap(list) }));
const AREA_MAPS = Object.fromEntries(Object.entries(AREA_WORDS).map(([k, v]) => [k, wordMap(v)]));

// ---------- learning from your filed tasks ----------

export interface History {
  cat: Map<string, Map<Category, number>>;
  area: Map<string, Map<string, number>>;
  catByArea: Map<string, Map<Category, number>>;
}

function bump<K>(m: Map<string, Map<K, number>>, word: string, key: K) {
  let inner = m.get(word);
  if (!inner) m.set(word, (inner = new Map()));
  inner.set(key, (inner.get(key) ?? 0) + 1);
}

/** Learn from every task you've filed (anything with a category). Build once per render, reuse for each item. */
export function buildHistory(tasks: Task[]): History {
  const h: History = { cat: new Map(), area: new Map(), catByArea: new Map() };
  for (const t of tasks) {
    if (t.deleted || !t.category) continue;
    for (const w of tokens(t.title)) {
      bump(h.cat, w, t.category);
      if (t.areaId) bump(h.area, w, t.areaId);
    }
    if (t.areaId) bump(h.catByArea, t.areaId, t.category);
  }
  return h;
}

/** Each word votes in proportion to how often it went to each option. */
function addHistory<K>(scores: Map<K, number>, words: string[], m: Map<string, Map<K, number>>, weight: number) {
  for (const w of words) {
    const inner = m.get(w);
    if (!inner) continue;
    let total = 0;
    inner.forEach((n) => (total += n));
    inner.forEach((n, k) => scores.set(k, (scores.get(k) ?? 0) + (weight * n) / (total + 0.5)));
  }
}

/** The clear winner, or null if nothing scores enough or two options are too close. */
function winner<K>(scores: Map<K, number>, min = 0.9): K | null {
  const sorted = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  if (!sorted.length || sorted[0][1] < min) return null;
  if (sorted[1] && sorted[1][1] * 1.3 > sorted[0][1]) return null;
  return sorted[0][0];
}

export function suggest(task: Task, history: History, areas: Area[]): Suggestion {
  const words = tokens(task.title);
  const live = areas.filter((a) => !a.deleted);

  // Area: your history counts double; built-in words and the area's own name count too.
  let areaId = task.areaId;
  if (!areaId) {
    const scores = new Map<string, number>();
    addHistory(scores, words, history.area, 2);
    for (const a of live) {
      const name = a.name.toLowerCase();
      if (words.includes(stem(name))) scores.set(a.id, (scores.get(a.id) ?? 0) + 2);
      const builtin = AREA_MAPS[name];
      if (builtin) for (const w of words) if (builtin.has(w)) scores.set(a.id, (scores.get(a.id) ?? 0) + builtin.get(w)!);
    }
    areaId = winner(scores);
  }

  // Category
  const scores = new Map<Category, number>();
  addHistory(scores, words, history.cat, 2);
  for (const { cat, weight, words: map } of CATEGORY_MAPS) {
    for (const w of words) if (map.has(w)) scores.set(cat, (scores.get(cat) ?? 0) + weight * map.get(w)!);
  }
  if (task.cost) {
    scores.set('need_buy', (scores.get('need_buy') ?? 0) + 0.8);
    scores.set('want_buy', (scores.get('want_buy') ?? 0) + 0.5);
  }
  if (areaId) {
    // What you usually file in this area, then the area's usual category.
    const byArea = history.catByArea.get(areaId);
    if (byArea) {
      let total = 0;
      byArea.forEach((n) => (total += n));
      byArea.forEach((n, c) => scores.set(c, (scores.get(c) ?? 0) + (0.8 * n) / (total + 1)));
    }
    const name = live.find((a) => a.id === areaId)?.name.toLowerCase() ?? '';
    const def = AREA_DEFAULT_CATEGORY[name];
    if (def) scores.set(def, (scores.get(def) ?? 0) + 0.6);
  }

  return { category: winner(scores, 0.6), areaId: task.areaId ? null : areaId };
}
