// Map above the results list on the Search Properties page. Leaflet (BSD-2, self-hosted as leaflet-1.9.4.*)
// with OpenStreetMap tiles. Pins are numbered to match the list; the first click on a pin shows a photo and address, the second opens the property.
// Pins use feed coordinates when supplied; otherwise the public address is looked up with Photon
// (OpenStreetMap). Listings whose address may not be displayed are never placed on the map.
(() => {
  const mapBox = document.getElementById('live-map'), note = document.getElementById('map-note');
  if (!mapBox) return;
  let map, layer, leafletLoading, drawToken = 0;
  const geocoded = new Map(), markers = new Map();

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
  // A few lookups at a time, to stay polite to the free geocoding service.
  async function locateAll(list) {
    const out = new Array(list.length); let next = 0;
    const worker = async () => { while (next < list.length) { const i = next++, x = list[i]; out[i] = Number.isFinite(x.lat) && Number.isFinite(x.lng) ? { lat: x.lat, lng: x.lng } : x.address ? await lookup(x) : null; } };
    await Promise.all([worker(), worker(), worker(), worker()]);
    return out;
  }

  const money = x => x.price === null ? 'Contact for price' : new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 2 }).format(x.price) + (x.priceUnit ? ' ' + x.priceUnit : '');
  const size = x => x.area !== null ? Number(x.area).toLocaleString('en-CA', { maximumFractionDigits: x.type === 'Land' ? 4 : 2 }) + ' ' + (x.areaUnits === 'Square Feet' ? 'SF' : x.areaUnits || '') : 'Size not supplied';
  // First click on a pin: popup with photo and address. Second click (or a click on the popup): listing details.
  function card(x, n) {
    const box = document.createElement('a'); box.className = 'map-card'; box.href = detailsUrl(x);
    if (x.image) { const img = document.createElement('img'); img.src = x.image; img.alt = 'Property at ' + x.address; img.referrerPolicy = 'no-referrer'; img.addEventListener('error', () => img.remove(), { once: true }); box.append(img); }
    for (const [text, tag] of [[n + '. ' + x.address, 'strong'], [x.city + ' · ' + size(x) + ' · ' + money(x), 'span'], ['Listing brokerage: ' + x.brokerage, 'small'], ['Click the pin again for details →', 'em']]) { const e = document.createElement(tag); e.textContent = text; box.append(e); }
    return box;
  }
  const detailsUrl = x => 'property.html?' + new URLSearchParams({ listing: x.key, back: location.search.slice(1) });

  async function draw(listings) {
    const token = ++drawToken;
    let L;
    try { L = await loadLeaflet(); } catch { note.textContent = 'The map could not be loaded. All listings are shown in the list below.'; return; }
    if (token !== drawToken) return;
    if (!map) {
      map = L.map(mapBox, { scrollWheelZoom: false }).setView([43.68, -79.65], 9);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
      layer = L.layerGroup().addTo(map);
      map.on('focus', () => map.scrollWheelZoom.enable()); map.on('blur', () => map.scrollWheelZoom.disable());
    }
    layer.clearLayers(); markers.clear();
    if (!listings.length) { note.textContent = ''; return; }
    note.textContent = 'Placing listings on the map…';
    const points = await locateAll(listings);
    if (token !== drawToken) return;
    const placed = [], seen = new Map();
    listings.forEach((x, i) => {
      let p = points[i]; if (!p) return;
      // Several units in one building share coordinates: fan them out slightly so every pin can be selected.
      const spot = p.lat.toFixed(4) + ',' + p.lng.toFixed(4), n = seen.get(spot) || 0; seen.set(spot, n + 1);
      if (n) { const a = n * 2.4, r = 0.00035 * Math.sqrt(n); p = { ...p, lat: p.lat + r * Math.sin(a), lng: p.lng + r * 1.4 * Math.cos(a) }; }
      placed.push(p);
      const icon = L.divIcon({ className: 'map-pin', html: '<span>' + (i + 1) + '</span>', iconSize: [30, 30], iconAnchor: [15, 15] });
      const m = L.marker([p.lat, p.lng], { icon, title: (i + 1) + '. ' + x.address, keyboard: true, riseOnHover: true })
        .bindPopup(() => card(x, i + 1), { maxWidth: 260, minWidth: 220, offset: [0, -10], autoPanPadding: [20, 20] })
        .addTo(layer);
      m.off('click', m._openPopup);
      m.on('click', () => { if (m.isPopupOpen()) location.href = detailsUrl(x); else m.openPopup(); });
      markers.set(x.key, m);
    });
    if (placed.length) map.fitBounds(L.latLngBounds(placed.map(p => [p.lat, p.lng])).pad(0.1), { maxZoom: 14 });
    const missing = listings.length - placed.length;
    note.textContent = (missing ? `${placed.length} of ${listings.length} listings are on the map; ${missing} without a mappable address appear in the list only.` : '') + (placed.some(p => p.approx) ? (missing ? ' ' : '') + 'Some pin locations are approximate.' : '');
  }

  document.addEventListener('rgj:listings', e => draw(e.detail || []));
  // Hovering a row in the list highlights its pin.
  document.addEventListener('rgj:hover', e => {
    for (const [key, m] of markers) m.getElement()?.classList.toggle('active', key === e.detail);
    const m = markers.get(e.detail); if (m) m.setZIndexOffset(1000); else for (const x of markers.values()) x.setZIndexOffset(0);
  });
  loadLeaflet().catch(() => {});
})();
