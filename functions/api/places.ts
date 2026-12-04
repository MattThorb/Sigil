/**
 * GET /api/places?q=b%26q&lat=51.46&lon=-0.14
 * Place-name autocomplete via Photon (free, OpenStreetMap based, no API key).
 */
import { json, type Env } from '../../server/env';

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: { name?: string; street?: string; housenumber?: string; city?: string; district?: string; postcode?: string; country?: string };
}

export const onRequestGet: PagesFunction<Env> = async ({ request }) => {
  const url = new URL(request.url);
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 100);
  if (q.length < 2) return json({ places: [] });

  const photon = new URL('https://photon.komoot.io/api/');
  photon.searchParams.set('q', q);
  photon.searchParams.set('limit', '6');
  photon.searchParams.set('lang', 'en');
  const lat = Number(url.searchParams.get('lat'));
  const lon = Number(url.searchParams.get('lon'));
  if (Number.isFinite(lat) && Number.isFinite(lon) && url.searchParams.has('lat')) {
    photon.searchParams.set('lat', String(lat));
    photon.searchParams.set('lon', String(lon));
  }

  try {
    const res = await fetch(photon.toString(), { headers: { 'user-agent': 'Sigil personal task app' } });
    if (!res.ok) return json({ places: [] });
    const body = (await res.json()) as { features?: PhotonFeature[] };
    const places = (body.features ?? []).map((f) => {
      const p = f.properties;
      const street = [p.housenumber, p.street].filter(Boolean).join(' ');
      const detail = [street, p.district, p.city].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', ');
      return { name: p.name || street || p.city || q, detail, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] };
    });
    return json({ places });
  } catch {
    return json({ places: [] });
  }
};
