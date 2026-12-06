/**
 * GET /api/barcode?code=5449000000996
 * Looks a product up in Open Food Facts (free, open database, no API key) and returns it in Sigil's units:
 * nutrients per 100 g/ml with the same keys as the food list (kcal, prot, ... calcium in mg, vitamin D in µg).
 * Results are cached for a week at Cloudflare, so a product is only fetched from Open Food Facts now and then.
 */
import { json, type Env } from '../../server/env';
import { FIELDS, toProduct, type OffProduct } from '../../server/off';

export type { BarcodeProduct } from '../../server/off';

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
