// Server-side address lookup for the Search Properties map. Browsers call /api/geocode?q=<address, city>;
// the answer is cached at Vercel's edge for 30 days, so each address is looked up once for all visitors.
// Tries Natural Resources Canada's geolocation service first, then Photon and Nominatim (OpenStreetMap data).
// Only Ontario results are returned.
const UA = 'rgjcommercial.com map (rob@rgjcommercial.com)';
const inOntario = (lat, lng) => lat > 41.5 && lat < 57 && lng > -95.5 && lng < -74;

async function nrcan(q, fetcher) {
  const url = 'https://geogratis.gc.ca/services/geolocation/en/locate?' + new URLSearchParams({ q });
  const r = await fetcher(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw Error('nrcan ' + r.status);
  const list = await r.json();
  if (!Array.isArray(list)) throw Error('nrcan format');
  const num = (q.match(/^\s*(\d+)/) || [])[1];
  // Street-level matches only, and the street number must match when the query has one.
  const f = list.find(x => /Street$/.test(x?.type || '') && /Ontario/.test(x?.title || '') && (!num || new RegExp('^' + num + '\\b').test(x.title)));
  const [lng, lat] = f?.geometry?.coordinates || [];
  return Number.isFinite(lat) && Number.isFinite(lng) && inOntario(lat, lng) ? { lat, lng } : null;
}
async function photon(q, fetcher) {
  const url = 'https://photon.komoot.io/api/?' + new URLSearchParams({ q, limit: '1', lat: '43.65', lon: '-79.6' });
  const r = await fetcher(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw Error('photon ' + r.status);
  const f = (await r.json()).features?.[0];
  const [lng, lat] = f?.geometry?.coordinates || [];
  return f?.properties?.state === 'Ontario' && Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}
async function nominatim(q, fetcher) {
  const url = 'https://nominatim.openstreetmap.org/search?' + new URLSearchParams({ q, format: 'jsonv2', limit: '1', countrycodes: 'ca' });
  const r = await fetcher(url, { headers: { 'User-Agent': UA, Accept: 'application/json', Referer: 'https://rgjcommercial.com/' }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw Error('nominatim ' + r.status);
  const f = (await r.json())?.[0];
  const lat = Number(f?.lat), lng = Number(f?.lon);
  return Number.isFinite(lat) && Number.isFinite(lng) && inOntario(lat, lng) ? { lat, lng } : null;
}

export async function handle(request, fetcher = fetch) {
  const json = (body, status, cache) => Response.json(body, { status, headers: { 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' } });
  if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405, 'no-store');
  const params = new URL(request.url).searchParams, q = (params.get('q') || '').trim();
  if ([...params.keys()].some(k => k !== 'q') || q.length < 5 || q.length > 200 || !/,\s*Ontario$/i.test(q)) return json({ error: 'Invalid request' }, 400, 'no-store');
  let answered = false;
  for (const source of [nrcan, photon, nominatim]) {
    try {
      const p = await source(q, fetcher);
      answered = true;
      if (p) return json({ lat: Math.round(p.lat * 1e5) / 1e5, lng: Math.round(p.lng * 1e5) / 1e5 }, 200, 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=604800');
    } catch {}
  }
  // A definite "not found" is cached for a day; a failure of both services is not cached, so it is retried.
  return answered ? json({ lat: null, lng: null }, 200, 'public, max-age=3600, s-maxage=86400') : json({ error: 'Lookup unavailable' }, 503, 'no-store');
}
export default { fetch(request) { return handle(request); } };
