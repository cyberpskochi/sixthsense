/* ============================ MAP PICTURES (same as the CDR Link Analyzer / NDPS app) ============================
   Free map pictures, no API key:
   - Street: OpenStreetMap Germany server first, then the main OpenStreetMap server, then OpenTopoMap — when a
     server does not answer, the layer moves to the next one by itself.
   - Light / Dark: the same street map with a filter (CARTO now needs a key, so it is not used).
   - Satellite (Esri World Imagery) and Satellite with road and place names (Esri reference layers).
   - Offline grid: no internet needed, nothing is requested (lat / long printed on each square).
   The page sends no referrer anywhere else; map tiles send only the site name ("strict-origin"), which the
   OpenStreetMap servers require. Only the map squares are requested — never any case data.                    */
const MAPT = {
  BASES: [['street', 'Street map'], ['satl', 'Satellite with road names'], ['sat', 'Satellite'], ['light', 'Light'], ['dark', 'Dark'], ['grid', 'Offline grid (no internet)']],
  OSM: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
  PROV: [{ url: 'https://tile.openstreetmap.de/{z}/{x}/{y}.png', max: 18 }, { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', max: 19 }, { url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', max: 17, sub: 'abc', att: ', SRTM | © OpenTopoMap (CC-BY-SA)' }],
  ESRI: 'https://server.arcgisonline.com/ArcGIS/rest/services/',
  key() { const k = S.prefs && S.prefs.mapBase; return MAPT.BASES.some(b => b[0] === k) ? k : 'street'; },
  label(k) { return (MAPT.BASES.find(b => b[0] === k) || [, k])[1]; },
  opt(o) { return Object.assign({ maxZoom: 19, crossOrigin: true, referrerPolicy: 'strict-origin-when-cross-origin' }, o); },
  street(style) {
    const P = MAPT.PROV; let i = 0; const p = P[0];
    const lay = L.tileLayer(p.url, MAPT.opt({ maxNativeZoom: p.max, subdomains: p.sub || 'abc', attribution: MAPT.OSM + (p.att || ''), className: style && style !== 'street' ? 'mt-' + style : '' }));
    let bad = 0, good = 0; lay.on('tileload', () => { good++; });
    lay.on('tileerror', () => { bad++; if (bad >= 4 && good < 2 && i < P.length - 1) { i++; const q = P[i]; bad = 0; good = 0; lay.options.maxNativeZoom = q.max; lay.options.subdomains = q.sub || 'abc'; lay.options.attribution = MAPT.OSM + (q.att || ''); try { lay.setUrl(q.url); } catch { } } });
    lay._mtLast = () => i >= P.length - 1; return lay;
  },
  sat() { return L.tileLayer(MAPT.ESRI + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', MAPT.opt({ maxNativeZoom: 18, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' })); },
  names() { return L.layerGroup([L.tileLayer(MAPT.ESRI + 'Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', MAPT.opt({ maxNativeZoom: 18 })), L.tileLayer(MAPT.ESRI + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', MAPT.opt({ maxNativeZoom: 18 }))]); },
  grid() {
    if (!MAPT.GridL) MAPT.GridL = L.GridLayer.extend({ createTile(c) { const t = document.createElement('canvas'), z = Math.pow(2, c.z), s = this.getTileSize(); t.width = s.x; t.height = s.y; const x = t.getContext('2d');
      x.fillStyle = '#07102a'; x.fillRect(0, 0, s.x, s.y); x.strokeStyle = 'rgba(61,230,255,.30)'; x.strokeRect(.5, .5, s.x - 1, s.y - 1);
      const lon = c.x / z * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * c.y / z))) * 180 / Math.PI; x.fillStyle = '#6fa8c8'; x.font = '10px monospace'; x.fillText(lat.toFixed(2) + ', ' + lon.toFixed(2), 6, 14); return t; } });
    return new MAPT.GridL({ maxZoom: 19, attribution: 'Offline grid — no map pictures requested' });
  },
  make(k) { return k === 'satl' ? L.layerGroup([MAPT.sat(), MAPT.names()]) : k === 'sat' ? MAPT.sat() : k === 'grid' ? MAPT.grid() : MAPT.street(k === 'light' || k === 'dark' ? k : 'street'); },
  /* the map picture with the box on the map to change it, the scale bar and the fall-back when a picture cannot load */
  attach(map, o = {}) {
    const bases = {}; const lay = {}; for (const [k, l] of MAPT.BASES) { lay[k] = MAPT.make(k); bases[l] = lay[k]; }
    let cur = o.base && lay[o.base] ? o.base : MAPT.key(); lay[cur].addTo(map);
    const narrow = (map.getContainer().clientWidth || 800) < 640;
    const ctl = L.control.layers(bases, null, { collapsed: narrow || !!o.collapsed, position: 'topright' }).addTo(map); if (o.scale !== false) L.control.scale({ imperial: false }).addTo(map);
    const order = ['street', 'satl', 'dark', 'grid'];
    const watch = k => { const ly = lay[k]; const each = f => (ly.eachLayer ? ly.eachLayer(f) : f(ly)); let ok = 0, er = 0;
      each(l => { if (!l.on) return; l.on('tileload', () => ok++); l.on('tileerror', () => { er++; const lastServer = !ly._mtLast || ly._mtLast(); if (er >= 8 && !ok && lastServer && map.hasLayer(ly)) { const nx = order[Math.min(order.length - 1, Math.max(0, order.indexOf(k)) + 1)] || 'grid'; if (nx === k) return; map.removeLayer(ly); lay[nx].addTo(map); cur = nx;
        if (o.note) o.note.innerHTML = `<div class="notice warn" style="margin:6px 0">${esc(MAPT.label(k))} could not load (blocked or no internet) — switched to ${esc(MAPT.label(nx))}. ${nx === 'grid' ? 'Points are still drawn on the grid.' : 'You can pick another map picture in the box on the map.'}</div>`; if (o.onBase) o.onBase(nx); } }); }); };
    for (const k of ['street', 'satl', 'sat', 'light', 'dark']) watch(k);
    map.on('baselayerchange', async e => { const k = Object.keys(lay).find(x => lay[x] === e.layer); if (!k) return; cur = k; if (o.note) o.note.innerHTML = ''; if (S.prefs) { S.prefs.mapBase = k; try { await savePrefs(); } catch { } } if (o.onBase) o.onBase(k); });
    return { set(k) { if (!lay[k] || k === cur) return; map.removeLayer(lay[cur]); lay[k].addTo(map); cur = k; if (o.note) o.note.innerHTML = ''; }, get: () => cur, ctl, lay };
  },
  sel(id) { return `<label class="row small">Map picture <select id="${id}">${MAPT.BASES.map(([k, l]) => `<option value="${k}" ${MAPT.key() === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`; }
};
