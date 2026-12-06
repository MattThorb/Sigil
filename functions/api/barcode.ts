/**
 * GET /api/barcode?code=5449000000996
 * Looks a product up in Open Food Facts (free, open database, no API key) and returns it in Sigil's units:
 * nutrients per 100 g/ml with the same keys as the food list (kcal, prot, ... calcium in mg, vitamin D in µg).
 * Results are cached for a week at Cloudflare, so a product is only fetched from Open Food Facts now and then.
 */
import { json, type Env } from '../../server/env';

interface OffProduct {
  product_name?: string;
  product_name_en?: string;
  generic_name?: string;
  brands?: string;
  quantity?: string;
  product_quantity?: number | string;
  product_quantity_unit?: string;
  serving_size?: string;
  serving_quantity?: number | string;
  serving_quantity_unit?: string;
  nutriments?: Record<string, number | string | undefined>;
  allergens_tags?: string[];
  traces_tags?: string[];
  labels_tags?: string[];
  categories_tags?: string[];
  ingredients_text_en?: string;
  ingredients_text?: string;
}

export interface BarcodeProduct {
  code: string;
  name: string;
  brand: string;
  /** Has at least energy per 100 g/ml */
  hasNutrition: boolean;
  per100: Record<string, number>;
  liquid: boolean;
  /** A typical serving, or the whole pack when no serving is given */
  serving: number;
  servingLabel: string;
  pack: number | null;
  allergens: { gluten: boolean; glutenFree: boolean; milk: boolean; lactoseFree: boolean };
}

const FIELDS = 'product_name,product_name_en,generic_name,brands,quantity,product_quantity,product_quantity_unit,serving_size,serving_quantity,serving_quantity_unit,nutriments,allergens_tags,traces_tags,labels_tags,categories_tags,ingredients_text_en,ingredients_text';

/** Allergen tags are sometimes missing, so the ingredients are checked too. Plain "flour" in the UK means wheat. */
const GLUTEN_INGREDIENTS = /\b(wheat|barley|rye|spelt|semolina|durum|bulgur|couscous|malt(?:ed)?)\b|(?<!(?:rice|corn|maize|gram|chickpea|potato|tapioca|buckwheat|oat|almond|coconut|soya|soy|pea|banana|cassava)\s)\bflour\b/i;
const MILK_INGREDIENTS = /\b(milk|cream|butter|whey|lactose|cheese|yogh?urt)\b/i;
const NOT_DAIRY = /\b(soya|soy|oat|almond|coconut|rice|cocoa|shea|peanut|nut)\s+(milk|cream|butter|drink|yogh?urt)\b/gi;

/** Open Food Facts key → [Sigil key, multiplier]. OFF stores minerals and vitamins in grams. */
const NUTRIENTS: [string, string, number][] = [
  ['fat_100g', 'fat', 1],
  ['saturated-fat_100g', 'sat', 1],
  ['carbohydrates_100g', 'carb', 1],
  ['sugars_100g', 'sugar', 1],
  ['fiber_100g', 'fibre', 1],
  ['proteins_100g', 'prot', 1],
  ['salt_100g', 'salt', 1],
  ['calcium_100g', 'calcium', 1000],
  ['iron_100g', 'iron', 1000],
  ['potassium_100g', 'potassium', 1000],
  ['magnesium_100g', 'magnesium', 1000],
  ['zinc_100g', 'zinc', 1000],
  ['vitamin-c_100g', 'vitC', 1000],
  ['vitamin-d_100g', 'vitD', 1e6],
  ['vitamin-b12_100g', 'b12', 1e6],
  ['vitamin-b9_100g', 'folate', 1e6],
  ['folates_100g', 'folate', 1e6],
  ['iodine_100g', 'iodine', 1e6],
  ['selenium_100g', 'selenium', 1e6],
  ['vitamin-a_100g', 'vitA', 1e6],
];

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? parseFloat(v) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const round = (n: number) => Math.round(n * 1000) / 1000;

function toProduct(code: string, p: OffProduct): BarcodeProduct {
  const n = p.nutriments ?? {};
  const per100: Record<string, number> = {};
  const kcal = num(n['energy-kcal_100g']) ?? (num(n['energy-kj_100g']) ?? num(n['energy_100g']) ?? -1) / 4.184;
  if (kcal >= 0) per100.kcal = Math.round(kcal);
  for (const [from, to, mult] of NUTRIENTS) {
    const v = num(n[from]);
    if (v !== null && per100[to] === undefined) per100[to] = round(v * mult);
  }
  // OFF gives alcohol as % volume; Sigil uses grams per 100 ml.
  const abv = num(n['alcohol_100g']);
  if (abv) per100.alcohol = round(abv * 0.789);

  const cats = p.categories_tags ?? [];
  const units = `${p.quantity ?? ''} ${p.serving_size ?? ''} ${p.product_quantity_unit ?? ''} ${p.serving_quantity_unit ?? ''}`.toLowerCase();
  const liquid = /\d\s*(ml|cl|l)\b|\bml\b/.test(units) || (cats.includes('en:beverages') && !/\d\s*k?g\b/.test(units));

  const pack = num(p.product_quantity);
  const servingQty = num(p.serving_quantity);
  // Drinks sold in these sizes are nearly always cans.
  const containerWord = liquid && pack && [150, 250, 330, 440, 500].includes(Math.round(pack)) && !/bottle/i.test(`${p.quantity} ${p.serving_size}`) ? 'can' : liquid ? 'bottle' : 'pack';
  let serving: number;
  let servingLabel: string;
  if (servingQty && servingQty > 0) {
    serving = servingQty;
    servingLabel = pack && Math.abs(pack - servingQty) < 1 ? containerWord : 'serving';
  } else if (pack && pack > 0 && pack <= (liquid ? 600 : 200)) {
    // A single item: a bar, a sandwich, a can.
    serving = pack;
    servingLabel = containerWord;
  } else {
    // A big pack with no serving size: a modest starting point, to adjust.
    serving = liquid ? 250 : 50;
    servingLabel = liquid ? 'glass' : 'portion';
  }

  const tags = [...(p.allergens_tags ?? [])];
  const labels = p.labels_tags ?? [];
  const ingredients = p.ingredients_text_en || p.ingredients_text || '';
  const glutenFree = labels.includes('en:gluten-free') || labels.includes('en:no-gluten') || /gluten[\s-]free/i.test(`${p.product_name} ${p.product_name_en}`);
  const lactoseFree = labels.includes('en:lactose-free') || labels.includes('en:no-lactose');
  const brand = (p.brands ?? '').split(',')[0].trim();
  const name = (p.product_name_en || p.product_name || p.generic_name || '').trim();

  return {
    code,
    name,
    brand,
    hasNutrition: per100.kcal !== undefined,
    per100,
    liquid,
    serving: Math.round(serving),
    servingLabel,
    pack: pack ? Math.round(pack) : null,
    allergens: {
      gluten: !glutenFree && (tags.includes('en:gluten') || GLUTEN_INGREDIENTS.test(ingredients)),
      glutenFree,
      milk: !lactoseFree && (tags.includes('en:milk') || MILK_INGREDIENTS.test(ingredients.replace(NOT_DAIRY, ''))),
      lactoseFree,
    },
  };
}

export const onRequestGet: PagesFunction<Env> = async ({ request, waitUntil }) => {
  const code = (new URL(request.url).searchParams.get('code') ?? '').replace(/\D/g, '');
  if (code.length < 8 || code.length > 14) return json({ error: 'That doesn’t look like a barcode.' }, 400);

  const off = `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${FIELDS}`;
  const cache = (caches as unknown as { default: Cache }).default;
  const cacheKey = new Request(off);
  let res = await cache.match(cacheKey);
  if (!res) {
    try {
      // Open Food Facts asks apps to name themselves. No personal details are sent.
      res = await fetch(off, { headers: { 'user-agent': 'Sigil/1.0 (personal food log)' } });
    } catch {
      return json({ error: 'Couldn’t reach Open Food Facts.' }, 502);
    }
    if (res.status === 404) return json({ found: false });
    if (!res.ok) return json({ error: `Open Food Facts returned ${res.status}.` }, 502);
    const copy = new Response(res.clone().body, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=604800' } });
    waitUntil(cache.put(cacheKey, copy));
  }

  const body = (await res.json()) as { status?: number; product?: OffProduct };
  if (body.status !== 1 || !body.product) return json({ found: false });
  return json({ found: true, product: toProduct(code, body.product) });
};
