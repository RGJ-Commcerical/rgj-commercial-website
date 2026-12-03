// List / map toggle for the Search Properties page. Leaflet (BSD-2, self-hosted as leaflet-1.9.4.*) with
// OpenStreetMap tiles. Pins use feed coordinates when supplied; otherwise the public address is looked up
// with Photon (OpenStreetMap). Listings whose address may not be displayed are never placed on the map.
(() => {
  const listBtn = document.getElementById('view-list'), mapBtn = document.getElementById('view-map');
  const grid = document.getElementById('live-results'), panel = document.getElementById('live-map-panel');
  const mapBox = document.getElementById('live-map'), note = document.getElementById('map-note');
  if (!listBtn || !mapBtn || !grid || !panel) return;
  let view = new URLSearchParams(location.search).get('view') === 'map' ? 'map' : 'list';
  let listings = [], map, layer, leafletLoading, drawToken = 0;
  const geocoded = new Map();

  const loadLeaflet = () => leafletLoading ||= new Promise((resolve, reject) => {
    if (window.L) return resolve(window.L);
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'leaflet-1.9.4.css'; document.head.append(css);
    const js = document.createElement('script'); js.src = 'leaflet-1.9.4.js';
    js.onload = () => resolve(window.L); js.onerror = () => { leafletLoading = null; reject(Error('Map unavailable')); };
    document.head.append(js);
  });

  async function lookup(x) {
    const key = x.address + '|' + x.city;
    if (geocoded.has(key)) return geocoded.get(key);
    const url = new URL('https://photon.komoot.io/api/');
    url.search = new URLSearchParams({ q: x.address + ', ' + x.city.replace(/^Toronto [A-Z]\d+$/, 'Toronto') + ', Ontario', limit: '1', lat: '43.65', lon: '-79.6' });
    let point = null;
    try {
      const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
      const f = r.ok ? (await r.json()).features?.[0] : null;
      const [lng, lat] = f?.geometry?.coordinates || [];
      if (f?.properties?.state === 'Ontario' && Number.isFinite(lat) && Number.isFinite(lng)) point = { lat, lng, approx: true };
    } catch {}
    geocoded.set(key, point);
    return point;
  }

  const money = x => x.price === null ? 'Contact for asking price' : new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 2 }).format(x.price) + (x.priceUnit ? ' · ' + x.priceUnit : '');
  const size = x => x.area !== null ? Number(x.area).toLocaleString('en-CA', { maximumFractionDigits: x.type === 'Land' ? 4 : 2 }) + ' ' + (x.areaUnits || '') : 'Area not supplied';
  function popup(x) {
    const box = document.createElement('div'); box.className = 'map-popup';
    const add = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; box.append(e); return e; };
    if (x.image) { const img = document.createElement('img'); img.src = x.image; img.alt = 'Property at ' + x.address; img.referrerPolicy = 'no-referrer'; img.loading = 'lazy'; img.addEventListener('error', () => img.remove(), { once: true }); box.append(img); }
    add('div', (x.type || 'Industrial').toUpperCase() + ' · ' + (x.transactionLabel || x.transaction), 'demo-label');
    add('strong', x.address); add('span', x.city); add('span', size(x) + ' · ' + money(x));
    add('span', 'Listed by: ' + x.brokerage, 'listing-brokerage'); add('span', 'MLS® ' + x.key);
    const a = add('a', 'View property details →', 'listing-inquiry');
    const back = new URLSearchParams(location.search);
    a.href = 'property.html?' + new URLSearchParams({ listing: x.key, back: back.toString() });
    return box;
  }

  async function draw() {
    const token = ++drawToken;
    let L;
    try { L = await loadLeaflet(); } catch { note.textContent = 'The map could not be loaded. Switch to list view to see these listings.'; return; }
    if (token !== drawToken) return;
    if (!map) {
      map = L.map(mapBox, { scrollWheelZoom: false }).setView([43.68, -79.65], 9);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
      layer = L.layerGroup().addTo(map);
      map.on('focus', () => map.scrollWheelZoom.enable()); map.on('blur', () => map.scrollWheelZoom.disable());
    }
    map.invalidateSize();
    layer.clearLayers();
    const shown = listings.filter(x => x.address);
    if (!listings.length) { note.textContent = ''; return; }
    note.textContent = 'Placing listings on the map…';
    const points = await Promise.all(shown.map(async x => ({ x, p: Number.isFinite(x.lat) && Number.isFinite(x.lng) ? { lat: x.lat, lng: x.lng } : await lookup(x) })));
    if (token !== drawToken) return;
    const icon = L.divIcon({ className: 'map-pin', html: '<span></span>', iconSize: [26, 34], iconAnchor: [13, 34], popupAnchor: [0, -30] });
    const placed = points.filter(({ p }) => p);
    for (const { x, p } of placed) L.marker([p.lat, p.lng], { icon, title: x.address, keyboard: true }).bindPopup(() => popup(x), { maxWidth: 260 }).addTo(layer);
    if (placed.length) map.fitBounds(L.latLngBounds(placed.map(({ p }) => [p.lat, p.lng])).pad(0.15), { maxZoom: 14 });
    const missing = listings.length - placed.length;
    note.textContent = `${placed.length} of ${listings.length} listings on this page are shown on the map.` + (missing ? ` ${missing} without a mappable address appear in list view.` : '') + (placed.some(({ p }) => p.approx) ? ' Some pin locations are approximate.' : '');
  }

  function setView(next, updateUrl = true) {
    view = next;
    listBtn.setAttribute('aria-pressed', String(view === 'list')); mapBtn.setAttribute('aria-pressed', String(view === 'map'));
    grid.hidden = view === 'map'; panel.hidden = view !== 'map';
    if (updateUrl) { const q = new URLSearchParams(location.search); view === 'map' ? q.set('view', 'map') : q.delete('view'); history.replaceState(null, '', location.pathname + (q.size ? '?' + q : '')); }
    if (view === 'map') draw();
  }
  listBtn.addEventListener('click', () => setView('list'));
  mapBtn.addEventListener('click', () => setView('map'));

  // live-search.js announces each finished search with its listings.
  document.addEventListener('rgj:listings', e => {
    listings = e.detail || [];
    if (view === 'map') { const q = new URLSearchParams(location.search); if (q.get('view') !== 'map') { q.set('view', 'map'); history.replaceState(null, '', location.pathname + '?' + q); } draw(); }
  });
  setView(view, false);
})();
