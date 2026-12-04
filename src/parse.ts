/**
 * Quick-capture parser. Type naturally and add shortcuts anywhere in the text:
 *   £12 or £12.50   cost
 *   30m  1h  1h30m  estimated time
 *   #tag            tag (as many as you like)
 *   @health         area (matches the start of an area name)
 *   !nd !wd !nb !wb category: need do / want do / need buy / want buy
 *   *1 .. *4        importance (low → critical)
 *   ^today ^tomorrow ^mon..^sun ^2026-12-25   due date
 * No category → it goes to the Inbox to sort later.
 */
import type { Area, Category } from './types';

export interface Parsed {
  title: string;
  cost: number | null;
  estMinutes: number | null;
  tags: string[];
  areaId: string | null;
  category: Category | null;
  importance: 1 | 2 | 3 | 4 | null;
  dueDate: string | null;
}

const CAT: Record<string, Category> = {
  nd: 'need_do', needdo: 'need_do', need: 'need_do',
  wd: 'want_do', wantdo: 'want_do', want: 'want_do',
  nb: 'need_buy', needbuy: 'need_buy', buy: 'need_buy',
  wb: 'want_buy', wantbuy: 'want_buy', wish: 'want_buy',
};
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDue(token: string): string | null {
  const t = token.toLowerCase();
  const d = new Date();
  if (t === 'today') return isoDate(d);
  if (t === 'tomorrow' || t === 'tmr') {
    d.setDate(d.getDate() + 1);
    return isoDate(d);
  }
  const idx = DAYS.indexOf(t.slice(0, 3));
  if (idx >= 0) {
    const diff = (idx - d.getDay() + 7) % 7 || 7;
    d.setDate(d.getDate() + diff);
    return isoDate(d);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  return null;
}

export function parseCapture(input: string, areas: Area[]): Parsed {
  const out: Parsed = { title: '', cost: null, estMinutes: null, tags: [], areaId: null, category: null, importance: null, dueDate: null };
  const words: string[] = [];
  for (const raw of input.trim().split(/\s+/)) {
    if (!raw) continue;
    let m: RegExpMatchArray | null;
    if ((m = raw.match(/^£(\d+(?:\.\d{1,2})?)$/))) {
      out.cost = parseFloat(m[1]);
    } else if ((m = raw.match(/^(?:(\d+)h)?(?:(\d+)m)?$/i)) && (m[1] || m[2])) {
      out.estMinutes = (parseInt(m[1] || '0') * 60) + parseInt(m[2] || '0');
    } else if ((m = raw.match(/^#([\w-]+)$/))) {
      const tag = m[1].toLowerCase();
      if (!out.tags.includes(tag)) out.tags.push(tag);
    } else if ((m = raw.match(/^@([\w-]+)$/))) {
      const q = m[1].toLowerCase();
      const area = areas.find((a) => !a.deleted && a.name.toLowerCase().startsWith(q));
      if (area) out.areaId = area.id;
      else words.push(raw);
    } else if ((m = raw.match(/^!([a-z]+)$/i)) && CAT[m[1].toLowerCase()]) {
      out.category = CAT[m[1].toLowerCase()];
    } else if ((m = raw.match(/^\*([1-4])$/))) {
      out.importance = parseInt(m[1]) as 1 | 2 | 3 | 4;
    } else if ((m = raw.match(/^\^(.+)$/)) && parseDue(m[1])) {
      out.dueDate = parseDue(m[1]);
    } else {
      words.push(raw);
    }
  }
  out.title = words.join(' ');
  return out;
}
