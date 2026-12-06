/**
 * GET /api/foodsearch?q=crunchy+nut
 * Searches Open Food Facts by name (its search service, no API key) and returns products in Sigil's units,
 * the same shape as /api/barcode. UK products (barcodes starting 50) come first. Cached for a day at Cloudflare.
 */
import { json, type Env } from '../../server/env';
import { FIELDS, toProduct, type OffProduct } from '../../server/off';

export const onRequestGet: PagesFunction<Env> = async ({ request, waitUntil }) => {
  const q = (new URL(request.url).searchParams.get('q') ?? '').replace(/[^\p{L}\p{N}&' -]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (q.length < 2) return json({ error: 'Type a little more to search.' }, 400);

  const url = `https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&langs=en&page_size=40&fields=code,${FIELDS}`;
  const cache = (caches as unknown as { default: Cache }).default;
  const cacheKey = new Request(url);
  let res = await cache.match(cacheKey);
  if (!res) {
    try {
      // Open Food Facts asks apps to name themselves. Only the search words are sent, no personal details.
      res = await fetch(url, { headers: { 'user-agent': 'Sigil/1.0 (personal food log)' } });
    } catch {
      return json({ error: 'Couldn’t reach Open Food Facts.' }, 502);
    }
    if (!res.ok) return json({ error: `Open Food Facts returned ${res.status}.` }, 502);
    const copy = new Response(res.clone().body, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=86400' } });
    waitUntil(cache.put(cacheKey, copy));
  }

  const body = (await res.json()) as { hits?: (OffProduct & { code?: string })[] };
  const seen = new Set<string>();
  const products = (body.hits ?? [])
    .filter((h) => h.code && /^\d{8,14}$/.test(h.code))
    .map((h) => toProduct(h.code!, h))
    .filter((p) => p.hasNutrition && p.name)
    // The same product is often listed several times (different pack sizes): keep the first of each name.
    .filter((p) => {
      const k = `${p.brand} ${p.name}`.toLowerCase().replace(/\s+/g, ' ');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    // Stable sort: UK barcodes (GS1 UK, 50…) first, keeping the search's own order within each group.
    .map((p, i) => ({ p, i, uk: p.code.startsWith('50') ? 0 : 1 }))
    .sort((a, b) => a.uk - b.uk || a.i - b.i)
    .slice(0, 15)
    .map((x) => x.p);
  return json({ products });
};
