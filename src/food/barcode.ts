/**
 * Barcode lookups. A scanned product is saved as one of your foods (a `food` record, id `bc-<barcode>`), so the next
 * scan works offline and food memory treats it like any other food. Unknown barcodes go to the packet-label form.
 */
import type { CustomFood, Nutrients } from '../types';
import { db, saveFood } from '../db';
import { inferTags, TAG } from './tags';

/** Same shape as BarcodeProduct in functions/api/barcode.ts (keep the two in step). */
export interface BarcodeProduct {
  code: string;
  name: string;
  brand: string;
  hasNutrition: boolean;
  per100: Nutrients;
  liquid: boolean;
  serving: number;
  servingLabel: string;
  pack: number | null;
  allergens: { gluten: boolean; glutenFree: boolean; milk: boolean; lactoseFree: boolean };
}

export type LookupResult = { found: true; product: BarcodeProduct } | { found: false } | { error: string };

export const barcodeFoodId = (code: string) => `bc-${code}`;

/** One of your foods with this barcode (scanned before, or added from its label). */
export async function findLocalBarcode(code: string): Promise<CustomFood | undefined> {
  const byId = await db.foods.get(barcodeFoodId(code));
  if (byId && !byId.deleted) return byId;
  return db.foods.filter((f) => f.barcode === code && !f.deleted).first();
}

export async function lookupBarcode(code: string): Promise<LookupResult> {
  try {
    const res = await fetch(`/api/barcode?code=${encodeURIComponent(code)}`, { headers: { accept: 'application/json' } });
    // Cloudflare Access sends a login page when the session has expired.
    if (!(res.headers.get('content-type') ?? '').includes('application/json')) return { error: 'Sign in again (open Sigil while online), then scan again.' };
    const body = (await res.json()) as LookupResult | { error?: string };
    if (!res.ok) return { error: ('error' in body && body.error) || `Lookup failed (${res.status}).` };
    return body as LookupResult;
  } catch {
    return { error: 'No connection, so the barcode couldn’t be looked up.' };
  }
}

/** "Coca-Cola", "M&S Percy Pig fruit gums": the brand only when the name doesn't already say it. */
export function productName(p: { name: string; brand: string }): string {
  const name = p.name.replace(/\s+/g, ' ').trim();
  const brand = p.brand.replace(/\s+/g, ' ').trim();
  if (!brand) return name;
  const short = /marks\s*(&|and)\s*spencer/i.test(brand) ? 'M&S' : brand;
  const words = short.toLowerCase().split(/[^a-z0-9&]+/).filter((w) => w.length > 2 || w === 'm&s');
  if (!name) return short;
  if (name.toLowerCase().includes(short.toLowerCase()) || words.some((w) => name.toLowerCase().includes(w))) return name;
  return short.length <= 24 ? `${short} ${name}` : name;
}

export function productToFood(p: BarcodeProduct): CustomFood {
  const name = productName(p);
  let tags = inferTags(name, '', p.per100.lactose, p.per100.alcohol);
  if (p.allergens.gluten) tags |= TAG.gluten;
  if (p.allergens.glutenFree) tags &= ~TAG.gluten;
  if (p.allergens.milk && !p.allergens.lactoseFree) tags |= TAG.lactose;
  if (p.allergens.lactoseFree) tags &= ~TAG.lactose;
  const plain = p.name.toLowerCase().replace(/[,;+]/g, ' ').replace(/\s+/g, ' ').trim();
  return {
    id: barcodeFoodId(p.code),
    name,
    aliases: [...new Set([plain, name.toLowerCase().replace(/[,;+]/g, ' ').replace(/\s+/g, ' ').trim()].filter(Boolean))],
    per100: p.per100,
    serving: p.serving,
    servingLabel: p.servingLabel,
    liquid: p.liquid,
    tags,
    barcode: p.code,
    ...(p.pack && p.pack > 0 ? { pack: p.pack } : {}),
    source: 'openfoodfacts',
    updatedAt: Date.now(),
    deleted: false,
    dirty: 1,
  };
}

export type SearchResult = { products: BarcodeProduct[] } | { error: string };

/** Search Open Food Facts by name (through /api/foodsearch). Needs a connection. */
export async function searchProducts(q: string): Promise<SearchResult> {
  try {
    const res = await fetch(`/api/foodsearch?q=${encodeURIComponent(q)}`, { headers: { accept: 'application/json' } });
    if (!(res.headers.get('content-type') ?? '').includes('application/json')) return { error: 'Sign in again (open Sigil while online), then search again.' };
    const body = (await res.json()) as { products?: BarcodeProduct[]; error?: string };
    if (!res.ok || !body.products) return { error: body.error || `Search failed (${res.status}).` };
    return { products: body.products };
  } catch {
    return { error: 'No connection, so Open Food Facts couldn’t be searched.' };
  }
}

/** Save a product as one of your foods (or reuse it if you already have it), ready to add to a meal. */
export async function saveProduct(p: BarcodeProduct): Promise<CustomFood> {
  const mine = await findLocalBarcode(p.code);
  if (mine) return mine;
  // Search results can miss allergen tags and categories, so take the full product record when it's there.
  const full = await lookupBarcode(p.code);
  const best = 'found' in full && full.found && full.product.hasNutrition ? full.product : p;
  const food = productToFood(best);
  await saveFood(food);
  return food;
}
