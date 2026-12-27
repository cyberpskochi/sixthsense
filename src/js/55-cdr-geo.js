/* ============================ CDR ANALYZER v2.2 — maps, journey and places ============================
   Brings the remaining place-and-travel capabilities of the SIXTH SENSE CDR Link Analyzer (desktop) into the
   online tool: a live map of every CDR (tracks, same-place meetings, calls between the numbers, who was near
   a scene, where each number was at a moment, play day by day), a journey map with a time slider and a
   saved HTML copy, common routes and changes, stay and night stay, same place at the same time, call then
   met, incident timeline, roaming ± hours, and one crime period applied to the analysis tabs.
   Wording rule: cell-site correlation only — the area of the tower, never an exact spot, never proof alone. */
const CG_DEF = { win: 30, km: 2, kmA: 3.5, merge: 2, far: 8, farA: 12, withH: 24, apart: true, cellm: true, longH: 3, repDays: 10, gapMin: 10, matchSec: 120, matchDur: 10, bankW: 30, roamH: 5, dwell: 40, minMove: 0.3, star: 2, minTog: 0, bridgeMin: 30 };
const CG = {
  per: { on: false, f: '', t: '' }, set: Object.assign({}, CG_DEF), loaded: '', off: new Set(), cache: null, live: null,
  map: { f: '', t: '', only: '', track: true, eps: true, calls: false, lat: '', lon: '', rad: 2, at: '', day: -1, pick: false },
  jm: { f: '', t: '', star: 2 }, rt: { num: '', f: '', t: '', day: '', route: '' }, st: { num: '' }, inc: { t: '', h: 2, place: '' },
  same: { pair: '*', min: 0 }, ctm: { pair: '*' }, roam: { i: 0, h: 5, at: 'in' }
};
function cgLoadSet() { const u = (S.user && S.user.email) || '-'; if (CG.loaded === u) return; CG.loaded = u; CG.set = Object.assign({}, CG_DEF, (S.prefs && S.prefs.cdrSet) || {}); }
async function cgSaveSet() { S.prefs.cdrSet = Object.assign({}, CG.set); CG.cache = null; CDA.cache = null; try { await savePrefs(); } catch (e) { console.warn(e); } }
/* ---------- crime period (wall-clock time, the same way every record is stored) ---------- */
const cgLocal = v => { const m = String(v || '').match(/^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d))?/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) : null; };
const cgToLocal = ts => new Date(ts).toISOString().slice(0, 16);
function cgPer() { if (!CG.per.on) return null; const f = cgLocal(CG.per.f), t = cgLocal(CG.per.t); return [f == null ? -Infinity : f, t == null ? Infinity : t + 59999]; }
const cgPerKey = () => CG.per.on ? CG.per.f + '>' + CG.per.t : '';
const cgInPer = ts => { const p = cgPer(); return !p || (ts >= p[0] && ts <= p[1]); };
/* ---------- the uploaded numbers as "subjects" (sorted records, positions, colour) ---------- */
function cgSubs() {
  cgLoadSet(); const c = S.cur; const key = c.meta.id + '|' + c.telecom.cdr.length + '|' + cgPerKey();
  if (CG.cache && CG.cache.key === key) return CG.cache.subs;
  const p = cgPer(); const by = new Map();
  for (const r of c.telecom.cdr) { if (p && (r.ts < p[0] || r.ts > p[1])) continue; let l = by.get(r.target); if (!l) by.set(r.target, l = []); l.push(r); }
  const order = T().targets.map(t => t.num).filter(n => by.has(n)); for (const n of by.keys()) if (!order.includes(n)) order.push(n);
  const subs = order.map((num, i) => { const recs = by.get(num).sort((a, b) => a.ts - b.ts); const nm = cpName(num);
    return { num, name: nm, short: nm || num, label: nm ? nm + ' (' + num + ')' : num, color: SERIES[i % SERIES.length], recs, obs: recs.filter(cgHasPos), obsC: recs.filter(r => cgHasPos(r) || cdaCell(r)) }; });
  CG.cache = { key, subs, _: {} }; return subs;
}
const cgMemo = (k, f) => { cgSubs(); const m = CG.cache._; return k in m ? m[k] : (m[k] = f()); };
const cgHasPos = r => r.lat != null && r.lon != null && isFinite(r.lat) && isFinite(r.lon);
const cgApprox = r => r.cellSrc === 'DB~';
const cgVis = () => cgSubs().filter(s => !CG.off.has(s.num));
const cgSubOf = num => cgSubs().find(s => s.num === num);
const cgD = ts => fmtDate(ts), cgT = ts => fmtTime(ts).slice(0, 5), cgDT = ts => fmtDate(ts) + ' ' + fmtTime(ts).slice(0, 5);
const cgMin = m => { m = Math.round(m); if (m < 60) return m + ' min'; const h = Math.floor(m / 60); return h >= 48 ? Math.floor(h / 24) + ' days ' + (h % 24) + ' h' : h + ' h ' + (m % 60 ? (m % 60) + ' min' : ''); };
const cgSpan = ms => cgMin(Math.abs(ms) / 6e4);
const cgKm = (a, b) => cpHav(a.lat, a.lon, b.lat, b.lon);
const cgNum = n => `<a href="#" data-num="${esc(n)}" class="mono">${esc(n)}</a>`;
const cgOtherLbl = n => { const nm = cpName(n); return nm ? n + ' (' + nm + ')' : n; };
const cgGmap = (la, lo) => `https://www.google.com/maps?q=${(+la).toFixed(6)},${(+lo).toFixed(6)}`;
const cgSv = (la, lo) => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${(+la).toFixed(6)},${(+lo).toFixed(6)}`;
const cgLinks = (la, lo) => `<a href="${cgGmap(la, lo)}" target="_blank" rel="noopener noreferrer">Google Maps</a> · <a href="${cgSv(la, lo)}" target="_blank" rel="noopener noreferrer">Street View</a>`;
function cgSameCell(a, b) { const x = cdaCell(a), y = cdaCell(b); return CG.set.cellm !== false && !!x && x.length >= 6 && x === y; }
function cgNearest(sub, t, W) { const o = sub.obsC; let lo = 0, hi = o.length - 1; if (hi < 0) return null; while (lo < hi) { const m = (lo + hi) >> 1; if (o[m].ts < t) lo = m + 1; else hi = m; }
  let best = null, bd = W + 1; for (const i of [lo - 1, lo]) if (i >= 0 && i < o.length) { const d = Math.abs(o[i].ts - t); if (d < bd) { bd = d; best = o[i]; } } return bd <= W ? best : null; }
function cgChips(list, attr = 'cgn') { return `<div class="cg-chips">${list.map(s => `<button class="chip ${CG.off.has(s.num) ? '' : 'on'}" data-${attr}="${esc(s.num)}" title="Show / hide this number"><i style="background:${s.color}"></i>${esc(s.short)}${s.name ? ` <span class="dim mono">${esc(s.num)}</span>` : ''}</button>`).join('')}</div>`; }
function cgBindChips(B, after, attr = 'cgn') { $$(`[data-${attr}]`, B).forEach(b => b.onclick = () => { const n = b.dataset[attr]; if (CG.off.has(n)) CG.off.delete(n); else CG.off.add(n); b.classList.toggle('on', !CG.off.has(n)); after(); }); }
function cgNoData(B, msg) { B.innerHTML = emptyState(msg || 'No record in the chosen period.'); }
function cgNeedPos(B) { B.innerHTML = emptyState('No tower position (latitude / longitude) in these CDRs yet. Jio and Airtel CDRs usually carry it; for Vi and others import the operator tower list once (Phone & Location → Cell ID database) — then every CDR is placed automatically.', `<button class="btn-p" data-v="celldb">Open Cell ID database</button> <button data-cgtab="missing">See towers without position</button>`); $$('[data-cgtab]', B).forEach(b => b.onclick = () => { CDA.tab = b.dataset.cgtab; go('cdrsum'); }); }

/* ---------- same place at the same time (co-location episodes between two numbers) ---------- */
function cgColoc(A, B) {
  const W = CG.set.win * 6e4, G = CG.set.merge * 36e5, ao = A.obsC, bo = B.obsC, M = []; let j0 = 0;
  for (const ra of ao) { while (j0 < bo.length && bo[j0].ts < ra.ts - W) j0++; let bj = null, bt = 1e18, bd = null, bc = 0;
    for (let j = j0; j < bo.length && bo[j].ts <= ra.ts + W; j++) { const rb = bo[j], sc = cgSameCell(ra, rb), both = cgHasPos(ra) && cgHasPos(rb), th = (cgApprox(ra) || cgApprox(rb)) ? CG.set.kmA : CG.set.km, d = both ? cgKm(ra, rb) : null;
      if (sc || (both && d <= th)) { const dt = Math.abs(rb.ts - ra.ts); if (dt < bt || (dt === bt && sc && !bc)) { bt = dt; bj = rb; bd = d; bc = sc ? 1 : 0; } } }
    if (bj) M.push([ra, bj, bd, bc]); }
  const eps = []; let cur = null;
  for (const m of M) { const t = Math.min(m[0].ts, m[1].ts); if (!cur || t - cur.e > G) { cur = { a: A, b: B, s: t, e: t, ma: [], mb: [], dmin: 1e9, dmax: 0, ap: 0, cm: 0, cc: {} }; eps.push(cur); }
    cur.e = Math.max(cur.e, m[0].ts, m[1].ts); cur.ma.push(m[0]); cur.mb.push(m[1]); if (m[2] != null) { cur.dmin = Math.min(cur.dmin, m[2]); cur.dmax = Math.max(cur.dmax, m[2]); } if (cgApprox(m[0]) || cgApprox(m[1])) cur.ap = 1; if (m[3]) { cur.cm++; const k = cdaCell(m[0]); cur.cc[k] = (cur.cc[k] || 0) + 1; } }
  for (const e of eps) { const ta = e.ma.map(r => r.ts), tb = e.mb.map(r => r.ts);
    e.ov = Math.max(0, Math.min(maxOf(ta), maxOf(tb)) - Math.max(minOf(ta), minOf(tb))) / 6e4;
    const c = {}; for (const r of e.ma) { const k = r.addr || e.mb[0].addr || (cdaCell(r) ? 'Cell ' + cdaCell(r) : '?'); c[k] = (c[k] || 0) + 1; } e.loc = Object.entries(c).sort((x, y) => y[1] - x[1])[0][0];
    e.nA = e.ma.length; e.nB = new Set(e.mb).size; const pc = countBy(e.ma.filter(cgHasPos).concat(e.mb.filter(cgHasPos)), r => r.lat.toFixed(4) + ',' + r.lon.toFixed(4)); const pk = Array.from(pc).sort((x, y) => y[1] - x[1])[0]; // the tower used most in the episode (an average would fall between towers)
    e.lat = pk ? +pk[0].split(',')[0] : null; e.lon = pk ? +pk[0].split(',')[1] : null;
    if (e.dmin > 1e8) e.dmin = 0; e.basis = e.cm * 2 >= e.nA ? 'Same cell ID' : e.cm ? 'Cell ID and distance' : 'Distance between towers'; e.cell = Object.entries(e.cc).sort((x, y) => y[1] - x[1])[0]?.[0] || '';
    e.rows = e.ma.concat(e.mb); delete e.ma; delete e.mb; delete e.cc; }
  return eps;
}
/* calls / SMS between two uploaded numbers, from both CDRs — the same call in both CDRs is counted once */
function cgContacts(A, B) {
  const a = A.recs.filter(r => r.other === B.num && r.kind !== 'DATA'), b = B.recs.filter(r => r.other === A.num && r.kind !== 'DATA'); const used = new Set(), ev = [];
  for (const r of a) ev.push({ t: r.ts, k: r.kind, d: r.dur || 0, from: r.dir === 'IN' ? B : A, to: r.dir === 'IN' ? A : B, r, src: A });
  const big = a.length * b.length > 4e6;
  for (const r of b) { const m = big ? null : a.find(x => !used.has(x) && x.kind === r.kind && Math.abs(x.ts - r.ts) <= CG.set.matchSec * 1000 && (r.kind === 'SMS' || Math.abs((x.dur || 0) - (r.dur || 0)) <= CG.set.matchDur) && x.dir !== r.dir);
    if (m) { used.add(m); const e = ev.find(e => e.r === m); if (e) { e.both = r; e.gapS = Math.round(Math.abs(m.ts - r.ts) / 1000); } continue; }
    ev.push({ t: r.ts, k: r.kind, d: r.dur || 0, from: r.dir === 'IN' ? A : B, to: r.dir === 'IN' ? B : A, r, src: B }); }
  return ev.sort((x, y) => x.t - y.t);
}
/* a call or SMS while the two were apart, then the same place within some hours */
function cgCallMeet(A, B, eps, ct) {
  const Wm = CG.set.win * 6e4, H = CG.set.withH * 36e5, by = new Map();
  for (const c of ct) { const pa = cgNearest(A, c.t, Wm), pb = cgNearest(B, c.t, Wm); if (!pa || !pb) continue; const both = cgHasPos(pa) && cgHasPos(pb), d = both ? cgKm(pa, pb) : null;
    if (CG.set.apart !== false) { if (cgSameCell(pa, pb)) continue; if (d != null && d < ((cgApprox(pa) || cgApprox(pb)) ? CG.set.farA : CG.set.far)) continue; if (d == null) continue; }
    const ep = eps.find(e => e.s > c.t && e.s - c.t <= H); if (!ep) continue; const row = { A, B, c, pa, pb, d, ep, gap: (ep.s - c.t) / 36e5, more: 0 }; const o = by.get(ep); if (o) row.more = o.more + 1; by.set(ep, row); }
  return Array.from(by.values()).sort((x, y) => x.c.t - y.c.t);
}
function cgPairs() { return cgMemo('pairs', () => { const L = cgSubs().slice(0, 14); const P = []; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j]; const eps = cgColoc(a, b); const ct = cgContacts(a, b); P.push({ a, b, eps, ct, cts: cgCallMeet(a, b, eps, ct) }); } return P; }); }
const cgPairName = p => p.a.short + ' & ' + p.b.short;

/* ---------- Leaflet map helpers (free map pictures, no key; "no picture" keeps the area private) ---------- */
const CG_ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
/* map pictures: the same free providers and fall-backs as the CDR Link Analyzer (see MAPT) */
const cgBase = () => MAPT.key();
const cgBaseSel = id => MAPT.sel(id);
function cgKill() { const l = CG.live; CG.live = null; if (!l) return; (l.timers || []).forEach(t => clearInterval(t)); try { l.map.off(); l.map.remove(); } catch { } }
function cgMakeMap(host, note) {
  cgKill(); if (typeof L === 'undefined') { host.innerHTML = emptyState('The map module could not load. Check the internet connection and reload.'); return null; }
  const map = L.map(host, { preferCanvas: true, zoomControl: true, attributionControl: true }).setView([10.0, 76.3], 8);
  const lg = L.layerGroup().addTo(map); const live = CG.live = { map, lg, timers: [], host };
  const mt = live.mt = MAPT.attach(map, { note, onBase: k => { const sl = document.querySelector('#cgBase,#cgJb'); if (sl && sl.value !== k) sl.value = k; } });
  live.setBase = k => mt.set(k); setTimeout(() => { try { map.invalidateSize(); } catch { } }, 120);
  live.tick = (f, ms) => { const t = setInterval(() => { if (!host.isConnected || CG.live !== live) { clearInterval(t); return; } f(); }, ms); live.timers.push(t); return t; };
  return live;
}
function cgBindBase(B, id) { const s = $('#' + id, B); if (s) s.onchange = async e => { S.prefs.mapBase = e.target.value; try { await savePrefs(); } catch { } if (CG.live && CG.live.setBase) CG.live.setBase(e.target.value); }; }
const cgPopRec = r => `${esc(cgDT(r.ts))} · ${r.kind === 'SMS' ? 'SMS' : r.kind === 'DATA' ? 'Data' : 'Call'} ${r.dir === 'IN' ? 'from' : r.dir === 'OUT' ? 'to' : 'with'} ${esc(cgOtherLbl(r.other || '—'))}${r.kind === 'CALL' && r.dur ? ' · ' + r.dur + ' s' : ''}`;
function cgFit(map, pts, maxZoom = 14) { if (pts.length) { try { map.fitBounds(pts, { padding: [36, 36], maxZoom }); } catch { } } }

/* ============================ MAP ============================ */
function cgMapDays() { const d = new Set(); for (const s of cgVis()) for (const r of s.obs) d.add(dayKey(r.ts)); return Array.from(d).sort(); }
function cgMapDraw(fit) {
  const live = CG.live; if (!live) return; const { map, lg } = live; lg.clearLayers(); const M = CG.map; const f = cgLocal(M.f), t = cgLocal(M.t) == null ? null : cgLocal(M.t) + 59999; const only = String(M.only || '').replace(/\D/g, '').slice(-10);
  const vis = cgVis(); const pts = []; let shown = 0;
  for (const s of vis) {
    const R = s.obs.filter(r => (f == null || r.ts >= f) && (t == null || r.ts <= t) && (!only || String(r.other || '').includes(only))); shown += R.length;
    const A = new Map(); for (const r of R) { const k = r.lat.toFixed(4) + ',' + r.lon.toFixed(4); let o = A.get(k); if (!o) A.set(k, o = { lat: r.lat, lon: r.lon, n: 0, first: r.ts, last: r.ts, r, ap: cgApprox(r), ev: [] }); o.n++; o.last = r.ts; if (o.ev.length < 8) o.ev.push(r); }
    for (const o of A.values()) { L.circleMarker([o.lat, o.lon], { radius: Math.min(18, 4 + Math.sqrt(o.n) * 1.3), color: '#ffffff', weight: 1, fillColor: s.color, fillOpacity: .8 }).addTo(lg)
      .bindPopup(`<b>${esc(s.label)}</b><br>${esc(cpPlace(o.r))}<br>${nfmt(o.n)} record(s) · ${esc(cgDT(o.first))} to ${esc(cgDT(o.last))}${o.ap ? '<br><i>approximate position (tower list)</i>' : ''}<br>${cgLinks(o.lat, o.lon)}<hr style="margin:4px 0">${o.ev.map(cgPopRec).join('<br>')}${o.n > 8 ? '<br>…' : ''}`); pts.push([o.lat, o.lon]); }
    if (M.track && R.length > 1) { const st = Math.max(1, Math.floor(R.length / 4000)); L.polyline(R.filter((_, i) => i % st === 0).map(r => [r.lat, r.lon]), { color: s.color, weight: 2, opacity: .55 }).addTo(lg); }
  }
  const visN = new Set(vis.map(s => s.num)); const P = (M.eps || M.calls) ? cgPairs().filter(p => visN.has(p.a.num) && visN.has(p.b.num)) : [];
  if (M.eps) for (const p of P) for (const e of p.eps) { if (e.lat == null || (f != null && e.e < f) || (t != null && e.s > t)) continue;
    L.circleMarker([e.lat, e.lon], { radius: 14, color: '#ffb300', weight: 3, fill: false }).addTo(lg).bindPopup(`<b>Same place: ${esc(cgPairName(p))}</b><br>${esc(cgDT(e.s))} to ${esc(e.e - e.s >= 864e5 ? cgDT(e.e) : cgT(e.e))}<br>${esc(e.loc)}<br>Together (overlap) ${esc(cgMin(e.ov))} · ${esc(e.basis)}<br>${cgLinks(e.lat, e.lon)}`); pts.push([e.lat, e.lon]); }
  if (M.calls) { let n = 0; for (const p of P) for (const c of p.ct) { if ((f != null && c.t < f) || (t != null && c.t > t) || n > 3000) continue; const pa = cgNearest(p.a, c.t, CG.set.win * 6e4), pb = cgNearest(p.b, c.t, CG.set.win * 6e4); if (!pa || !pb || !cgHasPos(pa) || !cgHasPos(pb)) continue; n++;
    const d = cgKm(pa, pb), far = d >= ((cgApprox(pa) || cgApprox(pb)) ? CG.set.farA : CG.set.far);
    L.polyline([[pa.lat, pa.lon], [pb.lat, pb.lon]], { color: far ? '#dc3c3d' : '#2fbf4a', weight: 1.6, opacity: .75, dashArray: '5 5' }).addTo(lg).bindPopup(`${esc(cgDT(c.t))} · ${c.k === 'SMS' ? 'SMS' : 'call ' + c.d + ' s'}<br>${esc(c.from.short)} → ${esc(c.to.short)}<br>${d.toFixed(1)} km apart at that time`); } }
  if (M.lat && M.lon) { const la = +M.lat, lo = +M.lon, rd = +M.rad || 2; if (isFinite(la) && isFinite(lo)) { L.circle([la, lo], { radius: rd * 1000, color: '#ff4d5e', weight: 2, fillOpacity: .06 }).addTo(lg); L.circleMarker([la, lo], { radius: 6, color: '#ff4d5e', fillColor: '#ff4d5e', fillOpacity: 1 }).addTo(lg).bindPopup('Scene / place checked'); } }
  if (fit) cgFit(map, pts);
  const inf = $('#cgMapInfo'); if (inf) inf.textContent = `${nfmt(shown)} positioned record(s) of ${vis.length} number(s)` + (M.f || M.t ? ` · ${M.f ? M.f.replace('T', ' ') : 'start'} to ${M.t ? M.t.replace('T', ' ') : 'end'}` : '');
}
function cgScene() { const M = CG.map; const la = +M.lat, lo = +M.lon, rd = +M.rad || 2; if (!isFinite(la) || !isFinite(lo) || !M.lat) return null; const f = cgLocal(M.f), t = cgLocal(M.t) == null ? null : cgLocal(M.t) + 59999;
  return cgVis().map(s => { const R = s.obs.filter(r => (f == null || r.ts >= f) && (t == null || r.ts <= t)); let best = null, bd = 1e9; const inn = []; for (const r of R) { const d = cpHav(la, lo, r.lat, r.lon); if (d < bd) { bd = d; best = r; } if (d <= rd) inn.push(r); }
    return { s, n: R.length, bd: best ? bd : null, best, inn }; }); }
function cgWhereAt(ts) { return cgVis().map(s => { let b = null, bd = 1e18; for (const r of s.recs) { const d = Math.abs(r.ts - ts); if (d < bd) { bd = d; b = r; } } return { s, r: b, gap: b ? bd : null }; }); }
CDA_PLUS.map = function (B) {
  const subs = cgSubs(); if (!subs.length) return cgNoData(B); if (!subs.some(s => s.obs.length)) return cgNeedPos(B); const M = CG.map;
  const days = cgMapDays();
  B.innerHTML = `<div class="card cg-bar"><div class="row sb" style="flex-wrap:wrap;gap:8px"><div><b>Numbers on the map</b> <span class="small dim">click to show / hide</span>${cgChips(subs)}</div>${cgBaseSel('cgBase')}</div>
    <div class="row" style="flex-wrap:wrap;gap:10px;margin-top:8px"><label class="row small">From <input type="datetime-local" id="cgMf" value="${esc(M.f)}"></label><label class="row small">to <input type="datetime-local" id="cgMt" value="${esc(M.t)}"></label>
      <label class="row small">Only contacts with <input id="cgMo" class="mono" style="width:130px" placeholder="number" value="${esc(M.only)}"></label>
      <label class="row small"><input type="checkbox" id="cgMtr" ${M.track ? 'checked' : ''}> Track lines</label><label class="row small"><input type="checkbox" id="cgMep" ${M.eps ? 'checked' : ''}> Same-place meetings</label><label class="row small"><input type="checkbox" id="cgMc" ${M.calls ? 'checked' : ''}> Calls between the numbers</label>
      <button class="btn-sm" id="cgMper" title="Use the crime period set at the top">Crime period</button><button class="btn-sm" id="cgMclr">All dates</button><button class="btn-sm" id="cgMfit">⤢ Fit</button><span class="grow"></span><button class="btn-sm" id="cgMx">⇩ Excel (places)</button></div>
    <div class="row" style="flex-wrap:wrap;gap:10px;margin-top:8px">${days.length ? `<b class="small">Day by day</b><button class="btn-sm" id="cgPlay">▶ Play</button><input type="range" id="cgDay" min="0" max="${days.length - 1}" value="${M.day >= 0 ? Math.min(M.day, days.length - 1) : 0}" style="flex:1;min-width:160px"><span class="small mono" id="cgDayL">${M.day >= 0 ? esc(fmtDate(Date.parse(days[Math.min(M.day, days.length - 1)] + 'T00:00:00Z'))) : 'all days'}</span>` : ''}<span class="small dim" id="cgMapInfo"></span></div>
    <div id="cgNote"></div></div>
    <div class="cg-mapwrap"><div id="cgMap" class="cg-map"></div></div>
    <div class="small dim" style="margin:6px 2px 12px">Dots = towers used (bigger = more records). Ring = both numbers on the same or a nearby tower at the same time. Dashed line = a call or SMS between two numbers: red when the two were ${CG.set.far} km or more apart, green when near. Cell-site areas only — not exact spots.</div>
    <div class="grid g2"><div class="card"><h3 style="margin-top:0">Who was near the scene?</h3><div class="small dim" style="margin-bottom:8px">Type the latitude and longitude of the scene (or pick it on the map) and a radius. The period above is used.</div>
      <div class="row" style="flex-wrap:wrap;gap:8px"><input id="cgSla" class="mono" style="width:120px" placeholder="Latitude" value="${esc(M.lat)}"><input id="cgSlo" class="mono" style="width:120px" placeholder="Longitude" value="${esc(M.lon)}"><label class="row small">Radius <select id="cgSr">${[0.5, 1, 2, 3, 5, 10, 20].map(v => `<option ${+M.rad === v ? 'selected' : ''}>${v}</option>`).join('')}</select> km</label><button class="btn-sm" id="cgPick">⌖ Pick on map</button><button class="btn-p btn-sm" id="cgScn">Check</button></div>
      <div class="row" style="margin-top:8px"><input id="cgFind" list="cgPlaces" placeholder="Go to a place: tower address or “lat, long”" style="flex:1"><datalist id="cgPlaces">${uniq(subs.flatMap(x => x.obs.map(r => r.addr).filter(Boolean))).slice(0, 2000).map(a => `<option value="${esc(a)}">`).join('')}</datalist><button class="btn-sm" id="cgFindGo">Go</button></div><div id="cgSres" style="margin-top:10px"></div></div>
      <div class="card"><h3 style="margin-top:0">Where was each number at…</h3><div class="small dim" style="margin-bottom:8px">The record nearest to the chosen moment, for every number shown on the map.</div><div class="row"><input type="datetime-local" id="cgAt" value="${esc(M.at)}"><button class="btn-p btn-sm" id="cgAtGo">Show</button></div><div id="cgAres" style="margin-top:10px"></div></div></div>`;
  const note = $('#cgNote', B); const live = cgMakeMap($('#cgMap', B), note); if (!live) return; cgBindBase(B, 'cgBase');
  const redraw = fit => cgMapDraw(fit); cgBindChips(B, () => redraw(true)); redraw(true);
  const setRange = (f, t) => { M.f = f; M.t = t; $('#cgMf', B).value = f; $('#cgMt', B).value = t; };
  $('#cgMf', B).onchange = e => { M.f = e.target.value; M.day = -1; redraw(true); }; $('#cgMt', B).onchange = e => { M.t = e.target.value; M.day = -1; redraw(true); };
  $('#cgMo', B).onchange = e => { M.only = e.target.value; redraw(true); };
  $('#cgMtr', B).onchange = e => { M.track = e.target.checked; redraw(false); }; $('#cgMep', B).onchange = e => { M.eps = e.target.checked; redraw(false); }; $('#cgMc', B).onchange = e => { M.calls = e.target.checked; redraw(false); };
  $('#cgMper', B).onclick = () => { if (!CG.per.f && !CG.per.t) return toast('Set the crime period in the bar at the top first.', 'warn'); setRange(CG.per.f || '', CG.per.t || ''); M.day = -1; redraw(true); };
  $('#cgMclr', B).onclick = () => { setRange('', ''); M.day = -1; const l = $('#cgDayL', B); if (l) l.textContent = 'all days'; redraw(true); }; $('#cgMfit', B).onclick = () => redraw(true);
  const showDay = i => { M.day = i; const d = days[i]; setRange(d + 'T00:00', d + 'T23:59'); $('#cgDayL', B).textContent = fmtDate(Date.parse(d + 'T00:00:00Z')) + ` (${i + 1} of ${days.length})`; redraw(true); };
  if (days.length) { $('#cgDay', B).oninput = e => showDay(+e.target.value); let tm = null; $('#cgPlay', B).onclick = e => { if (tm) { clearInterval(tm); tm = null; e.target.textContent = '▶ Play'; return; } e.target.textContent = '■ Stop'; let i = M.day < 0 || M.day >= days.length - 1 ? -1 : M.day; tm = live.tick(() => { i = (i + 1) % days.length; $('#cgDay', B).value = i; showDay(i); }, 1400); }; }
  $('#cgPick', B).onclick = () => { M.pick = true; live.map.getContainer().style.cursor = 'crosshair'; toast('Click the scene on the map', 'ok'); };
  live.map.on('click', e => { if (!M.pick) return; M.pick = false; live.map.getContainer().style.cursor = ''; $('#cgSla', B).value = e.latlng.lat.toFixed(5); $('#cgSlo', B).value = e.latlng.lng.toFixed(5); $('#cgScn', B).click(); });
  $('#cgScn', B).onclick = () => { M.lat = $('#cgSla', B).value.trim(); M.lon = $('#cgSlo', B).value.trim(); M.rad = +$('#cgSr', B).value; const R = cgScene(); if (!R) return toast('Type the latitude and longitude first.', 'warn'); redraw(false); live.map.setView([+M.lat, +M.lon], 12);
    const cols = [{ label: 'Number', get: x => x.s.label }, { label: 'Nearest approach', get: x => x.bd == null ? 'no position in this period' : x.bd.toFixed(2) + ' km' }, { label: 'When / tower', get: x => x.best ? cgDT(x.best.ts) + ' · ' + cpPlace(x.best) : '' }, { label: `Inside ${M.rad} km`, get: x => x.inn.length ? nfmt(x.inn.length) + ' record(s), ' + cgDT(x.inn[0].ts) + ' to ' + cgDT(x.inn[x.inn.length - 1].ts) : 'none' }];
    $('#cgSres', B).innerHTML = simpleTable(cols, R, { maxH: 300 }) + `<div class="row" style="margin-top:6px"><button class="btn-sm" id="cgSx">⇩ Excel</button><button class="btn-sm" id="cgSp">⇩ PDF</button></div>`; $('#cgSx', B).onclick = () => exportTable('Scene check', cols, R); $('#cgSp', B).onclick = () => exportTablePdf(`Scene check — ${M.rad} km around ${(+M.lat).toFixed(4)}, ${(+M.lon).toFixed(4)}`, cols, R); };
  $('#cgFindGo', B).onclick = () => { const v = $('#cgFind', B).value.trim(); const m = v.match(/(-?\d{1,2}\.\d+)\s*[, ]\s*(-?\d{2,3}\.\d+)/); if (m) { live.map.setView([+m[1], +m[2]], 14); return; }
    const u = v.toUpperCase(); if (!u) return; for (const s of cgSubs()) for (const r of s.obs) if (String(r.addr || '').toUpperCase().includes(u) || cdaCell(r) === v) { live.map.setView([r.lat, r.lon], 14); return; } toast('No tower address with “' + v + '” in these CDRs.', 'warn'); };
  $('#cgAtGo', B).onclick = () => { M.at = $('#cgAt', B).value; const ts = cgLocal(M.at); if (ts == null) return toast('Choose the date and time.', 'warn'); const R = cgWhereAt(ts);
    const cols = [{ label: 'Number', get: x => x.s.label }, { label: 'Nearest record', get: x => x.r ? cgDT(x.r.ts) + ' (' + cgSpan(x.gap) + (x.r.ts < ts ? ' before' : x.r.ts > ts ? ' after' : '') + ')' : 'no record' }, { label: 'Activity', get: x => x.r ? cpAct(x.r) : '' }, { label: 'Tower / place', html: x => x.r ? esc(cpPlace(x.r)) + (cgHasPos(x.r) ? '<br><span class="small">' + cgLinks(x.r.lat, x.r.lon) + '</span>' : '') : '', x: x => x.r ? cpPlace(x.r) : '' }];
    $('#cgAres', B).innerHTML = simpleTable(cols, R, { maxH: 300 }); const p = R.filter(x => x.r && cgHasPos(x.r)).map(x => [x.r.lat, x.r.lon]); if (p.length) cgFit(live.map, p, 13); };
  $('#cgMx', B).onclick = () => { const rows = []; for (const s of cgVis()) { const A = new Map(); for (const r of s.obs) { const k = r.lat.toFixed(5) + ',' + r.lon.toFixed(5); let o = A.get(k); if (!o) A.set(k, o = { s, r, n: 0, first: r.ts, last: r.ts }); o.n++; o.last = r.ts; } rows.push(...A.values()); }
    exportTable('Map places', [{ label: 'Number', get: x => x.s.label }, { label: 'Tower / place', get: x => cpPlace(x.r) }, { label: 'Cell ID', get: x => cdaCell(x.r) }, { label: 'Latitude', get: x => +x.r.lat.toFixed(6) }, { label: 'Longitude', get: x => +x.r.lon.toFixed(6) }, { label: 'Records', get: x => x.n }, { label: 'First', get: x => cgDT(x.first) }, { label: 'Last', get: x => cgDT(x.last) }, { label: 'Position', get: x => cgApprox(x.r) ? 'approximate' : 'from CDR / tower list' }], rows); };
  if (M.lat && M.lon) $('#cgScn', B).click();
};

/* ============================ JOURNEY MAP ============================ */
const CG_DASH = ['', '10 7', '2 7', '14 5 3 5', '6 4'];
function cgJmStops(s, f, t, km) { const out = []; for (const r of s.obs) { if ((f != null && r.ts < f) || (t != null && r.ts > t)) continue; const l = out[out.length - 1]; if (l && cpHav(l[2], l[3], r.lat, r.lon) < km) { l[1] = r.ts; continue; } out.push([r.ts, r.ts, r.lat, r.lon, cpPlace(r), cgApprox(r) ? 1 : 0]); } return out; }
function cgMeetClusters(minP, nums, f, t) {
  const L0 = []; for (const p of cgPairs()) { if (!nums.has(p.a.num) || !nums.has(p.b.num)) continue; for (const e of p.eps) if (e.lat != null && (f == null || e.e >= f) && (t == null || e.s <= t)) L0.push(e); } L0.sort((a, b) => a.s - b.s);
  const same = (a, b) => (a.loc && b.loc && a.loc === b.loc) || (a.lat != null && b.lat != null && cpHav(a.lat, a.lon, b.lat, b.lon) <= 1.5); const cl = [];
  for (const e of L0) { let c = null; for (let i = cl.length - 1; i >= 0; i--) { const x = cl[i]; if (x.e + 18e5 < e.s && cl.length - i > 60) break; if (e.s <= x.e + 18e5 && e.e >= x.s - 18e5 && same(x, e)) { c = x; break; } }
    if (!c) { c = { s: e.s, e: e.e, ps: new Set(), lat: e.lat, lon: e.lon, loc: e.loc }; cl.push(c); } c.s = Math.min(c.s, e.s); c.e = Math.max(c.e, e.e); c.ps.add(e.a.short); c.ps.add(e.b.short); }
  return cl.filter(c => c.ps.size >= minP).map(c => ({ s: c.s, e: c.e, la: c.lat, lo: c.lon, loc: c.loc, names: Array.from(c.ps) }));
}
function cgJmData() {
  const J = CG.jm; const f = cgLocal(J.f), t = cgLocal(J.t) == null ? null : cgLocal(J.t) + 864e5 - 1; const km = Math.max(0, +CG.set.minMove || 0.3);
  const P = cgVis().map((s, i) => ({ num: s.num, name: s.short, color: s.color, dash: CG_DASH[i % CG_DASH.length], stops: cgJmStops(s, f, t, km) })).filter(p => p.stops.length);
  const days = uniq(P.flatMap(p => p.stops.map(x => dayKey(x[0])))).sort(); const dc = {}; days.forEach((d, i) => dc[d] = SERIES[i % SERIES.length]);
  const cl = cgMeetClusters(Math.max(2, +CG.set.star || 2), new Set(P.map(p => p.num)), f, t); const all = P.flatMap(p => p.stops);
  return { P, days: dc, cl, tmin: all.length ? minOf(all.map(x => x[0])) : 0, tmax: all.length ? maxOf(all.map(x => x[1])) : 0 };
}
/* self-contained journey viewer — the same function runs inside the saved HTML copy, so it uses nothing else of the app */
function cgJmViewer(root, D, O) {
  O = O || {}; const P2 = n => String(n).padStart(2, '0'), fm = t => { const d = new Date(t); return P2(d.getUTCDate()) + '-' + P2(d.getUTCMonth() + 1) + '-' + d.getUTCFullYear() + ' ' + P2(d.getUTCHours()) + ':' + P2(d.getUTCMinutes()); }, dk = t => new Date(t).toISOString().slice(0, 10), ex = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const E = 'https://server.arcgisonline.com/ArcGIS/rest/services/', OP = o => Object.assign({ maxZoom: 19, crossOrigin: true, referrerPolicy: 'strict-origin-when-cross-origin' }, o), OSMA = '© OpenStreetMap contributors';
  const PV = [['https://tile.openstreetmap.de/{z}/{x}/{y}.png', 18], ['https://tile.openstreetmap.org/{z}/{x}/{y}.png', 19], ['https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', 17]];
  const street = cls => { let i = 0, bad = 0, good = 0; const l = L.tileLayer(PV[0][0], OP({ maxNativeZoom: PV[0][1], attribution: OSMA, className: cls || '' })); l.on('tileload', () => good++); l.on('tileerror', () => { bad++; if (bad >= 4 && good < 2 && i < PV.length - 1) { i++; bad = 0; good = 0; l.options.maxNativeZoom = PV[i][1]; try { l.setUrl(PV[i][0]); } catch (e) { } } }); return l; };
  const sat = () => L.tileLayer(E + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', OP({ maxNativeZoom: 18, attribution: 'Imagery © Esri' }));
  const GridL = L.GridLayer.extend({ createTile(c) { const t = document.createElement('canvas'), z = Math.pow(2, c.z), s = this.getTileSize(); t.width = s.x; t.height = s.y; const x = t.getContext('2d'); x.fillStyle = '#07102a'; x.fillRect(0, 0, s.x, s.y); x.strokeStyle = 'rgba(61,230,255,.3)'; x.strokeRect(.5, .5, s.x - 1, s.y - 1); const lon = c.x / z * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * c.y / z))) * 180 / Math.PI; x.fillStyle = '#6fa8c8'; x.font = '10px monospace'; x.fillText(lat.toFixed(2) + ', ' + lon.toFixed(2), 6, 14); return t; } });
  const TL = { s: () => street(''), a: () => L.layerGroup([sat(), L.tileLayer(E + 'Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', OP({ maxNativeZoom: 18 })), L.tileLayer(E + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', OP({ maxNativeZoom: 18 }))]), i: () => sat(), l: () => street('mt-light'), d: () => street('mt-dark'), n: () => new GridL({ maxZoom: 19 }) };
  root.innerHTML = '<div class="jv-bar" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:8px 10px;background:#0b1626;color:#dbe6ff;font:13px Arial,sans-serif;border-radius:10px 10px 0 0"><button class="jp" style="padding:6px 16px;border-radius:8px;border:1px solid #3a5a7a;background:#102438;color:#fff;cursor:pointer">▶ Play</button><input class="js" type="range" min="0" max="1000" value="1000" style="flex:1;min-width:160px"><b class="jt" style="min-width:130px;font-family:monospace"></b><select class="jb"><option value="s">Street map</option><option value="a">Satellite with road names</option><option value="i">Satellite</option><option value="l">Light</option><option value="d">Dark</option><option value="n">Offline grid (no internet)</option></select><label><input type="checkbox" class="jst" checked> Meetings</label><label><input type="checkbox" class="jlb" checked> Time labels</label></div><div class="jm" style="height:calc(100% - 46px);background:#07111e;background-image:linear-gradient(rgba(120,160,200,.08) 1px,transparent 1px),linear-gradient(90deg,rgba(120,160,200,.08) 1px,transparent 1px);background-size:48px 48px;border-radius:0 0 10px 10px"></div>';
  const q = s => root.querySelector(s), map = L.map(q('.jm'), { preferCanvas: true }).setView([10, 76.3], 8), lay = L.layerGroup().addTo(map); L.control.scale({ imperial: false }).addTo(map); let cur = null;
  q('.jb').value = O.base && TL[O.base] ? O.base : 's'; q('.jb').onchange = () => { if (cur) map.removeLayer(cur); cur = TL[q('.jb').value] ? TL[q('.jb').value]() : null; if (cur) cur.addTo(map); if (O.onBase) O.onBase(q('.jb').value); }; q('.jb').onchange();
  const span = Math.max(1, D.tmax - D.tmin); let tcur = D.tmax, tm = null;
  const star = () => L.divIcon({ className: '', html: '<div style="font-size:30px;line-height:30px;color:#ffd400;text-shadow:0 0 3px #000,0 0 3px #000;margin:-15px 0 0 -15px">&#9733;</div>', iconSize: [0, 0] });
  const lbl = (t, c) => L.divIcon({ className: '', html: '<div style="background:#fff;border:1px solid ' + c + ';color:#000;font:bold 11px Arial;padding:1px 4px;white-space:nowrap;display:inline-block;transform:translate(6px,-8px)">' + ex(t) + '</div>', iconSize: [0, 0] });
  function draw() { lay.clearLayers(); q('.jt').textContent = fm(tcur); const bnd = [];
    D.P.forEach(p => { const st = p.stops.filter(x => x[0] <= tcur); if (!st.length) return;
      for (let i = 1; i < st.length; i++) { const c = D.days[dk(st[i][0])] || '#888'; L.polyline([[st[i - 1][2], st[i - 1][3]], [st[i][2], st[i][3]]], { color: c, weight: 4, opacity: .9, dashArray: p.dash || null }).addTo(lay); }
      const lastAt = new Map(); st.forEach((x, i) => lastAt.set(x[2].toFixed(4) + ',' + x[3].toFixed(4), i)); // one time label per place: the latest visit (labels of repeated visits would pile up)
      st.forEach((x, i) => { bnd.push([x[2], x[3]]); const c = D.days[dk(x[0])] || '#888'; L.circleMarker([x[2], x[3]], { radius: 4, color: '#000', weight: 1, fillColor: c, fillOpacity: 1 }).bindPopup('<b>' + ex(p.name) + '</b><br>' + fm(x[0]) + (x[1] > x[0] ? ' to ' + fm(x[1]).slice(11) : '') + '<br>' + ex(x[4]) + (x[5] ? '<br><i>approximate position</i>' : '')).addTo(lay);
        if (q('.jlb').checked && i > 0 && i < st.length - 1 && lastAt.get(x[2].toFixed(4) + ',' + x[3].toFixed(4)) === i) L.marker([x[2], x[3]], { icon: lbl(fm(x[0]).slice(0, 5) + ' ' + fm(x[0]).slice(11), c), interactive: false }).addTo(lay); });
      L.marker([st[0][2], st[0][3]], { icon: lbl('START ' + p.name, '#000'), interactive: false }).addTo(lay); const l = st[st.length - 1]; L.circleMarker([l[2], l[3]], { radius: 9, color: p.color || '#000', weight: 3, fillColor: '#fff', fillOpacity: .6 }).addTo(lay); L.marker([l[2], l[3]], { icon: lbl((tcur >= D.tmax ? 'END ' : 'NOW ') + p.name, p.color || '#000'), interactive: false }).addTo(lay); });
    if (q('.jst').checked) D.cl.filter(c => c.s <= tcur).forEach(c => { if (c.la != null) L.marker([c.la, c.lo], { icon: star() }).bindPopup('<b>Together: ' + c.names.map(ex).join(', ') + '</b><br>' + fm(c.s) + ' to ' + fm(c.e).slice(11) + '<br>' + ex(c.loc)).addTo(lay); });
    return bnd; }
  let first = true; function go() { const b = draw(); if (first && b.length) { map.fitBounds(b, { padding: [40, 40], maxZoom: 15, animate: false }); first = false; } }
  q('.js').oninput = () => { tcur = D.tmin + span * q('.js').value / 1000; go(); }; q('.jst').onchange = go; q('.jlb').onchange = go;
  q('.jp').onclick = () => { if (tm) { clearInterval(tm); tm = null; q('.jp').textContent = '▶ Play'; return; } if (+q('.js').value >= 1000) q('.js').value = 0; q('.jp').textContent = '❚❚ Pause'; tm = setInterval(() => { if (!root.isConnected) { clearInterval(tm); return; } let v = +q('.js').value + 4; if (v >= 1000) { v = 1000; clearInterval(tm); tm = null; q('.jp').textContent = '▶ Play'; } q('.js').value = v; q('.js').oninput(); }, 120); };
  go(); setTimeout(() => { try { map.invalidateSize(); } catch (e) { } }, 200);
  return { map, destroy: () => { if (tm) clearInterval(tm); try { map.off(); map.remove(); } catch (e) { } root.innerHTML = ''; } };
}
function cgLeafletCss() { for (const st of document.querySelectorAll('style')) { const t = st.textContent || ''; const i = t.indexOf('/* Leaflet 1.9.4'); if (i >= 0) return t.slice(i); } return ''; }
async function cgJourneyHtml(D, title) {
  const s = (LIBS.scripts || []).find(x => x.g === 'leaflet'); if (!s) throw new Error('map module not found');
  const js = await (await fetch(s.src, { integrity: s.sri, mode: 'cors', credentials: 'omit' })).text();
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${cgLeafletCss()}html,body{margin:0;height:100%;background:#07111e;color:#dbe6ff;font-family:Arial,sans-serif}.mt-light img.leaflet-tile{filter:grayscale(1) brightness(1.06) contrast(.92)}.mt-dark img.leaflet-tile{filter:invert(1) hue-rotate(180deg) brightness(.85) contrast(.9) grayscale(.3)}.hd{padding:8px 12px;font:bold 15px Arial;color:#00e5ff;letter-spacing:.08em}</style></head><body><div class="hd">SIXTH SENSE · ${esc(title)} · cell-site positions, not exact spots</div><div id="r" style="height:calc(100vh - 36px)"></div>` +
    `<script>${js.replace(/<\/script/gi, '<\\/script')}<\/script><script>const D=${JSON.stringify(D).replace(/</g, '\\u003c')};${cgJmViewer.toString().replace(/<\/script/gi, '<\\/script')};cgJmViewer(document.getElementById('r'),D,{base:'s'});<\/script></body></html>`;
  downloadBlob(new Blob([html], { type: 'text/html' }), `${CONFIG.FILE_PREFIX}_${fileSafe(S.cur.meta.id)}_${fileSafe(title)}.html`); audit('Journey map saved (HTML)', title);
}
/* export for: the persons ticked, all numbers together, each person separately, or one person */
function cgJmEach(v, fn, done) {
  const all = cgSubs(); const keep = new Set(CG.off); let groups;
  if (v === 'each') groups = cgVis().map(s => [[s.num], s.short]); else if (v === '*') groups = [[all.map(s => s.num), '']]; else if (v === 'sel') groups = [[cgVis().map(s => s.num), '']]; else { const s = all.find(x => x.num === v); groups = [[[v], s ? s.short : v]]; }
  let n = 0; (async () => { for (const [nums, name] of groups) { CG.off = new Set(all.filter(s => !nums.includes(s.num)).map(s => s.num)); const D1 = cgJmData(); CG.off = new Set(keep); if (!D1.P.length) { toast('Nothing to export' + (name ? ' for ' + name : '') + ' in these dates.', 'warn'); continue; } await fn(D1, name); n++; await new Promise(r => setTimeout(r, 600)); } if (n && done) done(); })();
}
/* route picture on white paper without any map picture (for reports and the case diary) — as in the CDR Link Analyzer */
function cgJmCanvas(D, o = {}) {
  const all = D.P.flatMap(p => p.stops); if (!all.length) { toast('Nothing to draw.', 'warn'); return null; }
  let a = 1e9, b = -1e9, c0 = 1e9, d0 = -1e9; all.forEach(x => { a = Math.min(a, x[2]); b = Math.max(b, x[2]); c0 = Math.min(c0, x[3]); d0 = Math.max(d0, x[3]); }); const tall = (b - a) >= (d0 - c0) * Math.cos((a + b) * Math.PI / 360);
  const port = o.port === 'p' ? true : o.port === 'l' ? false : tall, bw = !!o.bw, W = port ? 1240 : 1754, H = port ? 1754 : 1240, F = 'Meera,"Noto Sans Malayalam",Arial,sans-serif';
  const days = Object.keys(D.days), legR = Math.ceil(days.length / 2), legH = bw ? 60 + D.P.length * 40 : 70 + legR * 40 + D.P.length * 40 + (D.cl.length ? 40 : 0), top = 190, m = 50, mh = H - top - legH - m, mw = W - 2 * m;
  const mer = la => Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)); let la0 = a, la1 = b, lo0 = c0, lo1 = d0;
  const pad = .12; let dx = Math.max(lo1 - lo0, .01), dy = Math.max(mer(la1) - mer(la0), .01 * Math.PI / 180 * 2); lo0 -= dx * pad; lo1 += dx * pad; const my1 = mer(la1) + dy * pad, my0 = mer(la0) - dy * pad; dx = lo1 - lo0; dy = my1 - my0;
  const k = Math.min(mw / (dx * Math.PI / 180), mh / dy), pw = dx * Math.PI / 180 * k, ph = dy * k, ox = m + (mw - pw) / 2, oy = top + (mh - ph) / 2; const X = lo => ox + (lo - lo0) * Math.PI / 180 * k, Y = la => oy + (my1 - mer(la)) * k;
  const P2 = n => String(n).padStart(2, '0'), dS = t => { const d = new Date(t); return P2(d.getUTCDate()) + '-' + P2(d.getUTCMonth() + 1) + '-' + d.getUTCFullYear(); }, tS = t => { const d = new Date(t); return P2(d.getUTCHours()) + ':' + P2(d.getUTCMinutes()); }, dk = t => new Date(t).toISOString().slice(0, 10);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#0b1430'; g.fillRect(0, 0, W, 126); g.fillStyle = '#00b8d9'; g.fillRect(0, 126, W, 8); g.textAlign = 'center'; g.fillStyle = '#3de6ff'; g.font = 'bold 30px Arial'; g.fillText('SIXTH SENSE   CDR ANALYZER', W / 2, 46); g.fillStyle = '#fff'; g.font = 'bold 38px ' + F; g.fillText(o.title || 'Journey map', W / 2, 98); g.fillStyle = '#000'; g.font = '26px ' + F; g.fillText(dS(D.tmin) + '  to  ' + dS(D.tmax) + '   ·   cell-site positions, not exact spots', W / 2, 172);
  g.strokeStyle = '#6a3df0'; g.lineWidth = 4; g.strokeRect(ox, oy, pw, ph); g.strokeStyle = '#ccc'; g.lineWidth = 1; g.fillStyle = '#555'; g.font = '20px Arial'; g.textAlign = 'left';
  for (let i = 1; i < 4; i++) { const gx = ox + pw * i / 4, gy = oy + ph * i / 4; g.beginPath(); g.moveTo(gx, oy); g.lineTo(gx, oy + ph); g.moveTo(ox, gy); g.lineTo(ox + pw, gy); g.stroke(); g.fillText((lo0 + (lo1 - lo0) * i / 4).toFixed(2) + 'E', gx + 4, oy + ph - 6); const lat = (2 * Math.atan(Math.exp(my1 - dy * i / 4)) - Math.PI / 2) * 180 / Math.PI; g.fillText(lat.toFixed(2) + 'N', ox + 6, gy - 5); }
  const arrow = (x1, y1, x2, y2, col) => { const an = Math.atan2(y2 - y1, x2 - x1), mx = (x1 + x2) / 2, my = (y1 + y2) / 2; g.fillStyle = col; g.beginPath(); g.moveTo(mx + 16 * Math.cos(an), my + 16 * Math.sin(an)); g.lineTo(mx - 12 * Math.cos(an) + 10 * Math.sin(an), my - 12 * Math.sin(an) - 10 * Math.cos(an)); g.lineTo(mx - 12 * Math.cos(an) - 10 * Math.sin(an), my - 12 * Math.sin(an) + 10 * Math.cos(an)); g.closePath(); g.fill(); };
  const dashA = d => d ? d.split(' ').map(x => +x * 2) : []; const lbls = [];
  D.P.forEach(p => { p.stops.forEach((x, i) => { if (!i) return; const pv = p.stops[i - 1], col = bw ? '#000' : (D.days[dk(x[0])] || '#000'); g.strokeStyle = col; g.lineWidth = 6; g.setLineDash(dashA(p.dash)); g.beginPath(); g.moveTo(X(pv[3]), Y(pv[2])); g.lineTo(X(x[3]), Y(x[2])); g.stroke(); g.setLineDash([]); if (cpHav(pv[2], pv[3], x[2], x[3]) > 0) arrow(X(pv[3]), Y(pv[2]), X(x[3]), Y(x[2]), col); });
    p.stops.forEach((x, i) => { g.fillStyle = bw ? '#fff' : (D.days[dk(x[0])] || '#000'); g.strokeStyle = '#000'; g.lineWidth = 3; g.beginPath(); g.arc(X(x[3]), Y(x[2]), 9, 0, 7); g.fill(); g.stroke();
      const first = !i || dk(p.stops[i - 1][0]) !== dk(x[0]); const tag = (i === 0 ? 'START ' : i === p.stops.length - 1 ? 'END ' : '') + (p.stops.length <= 14 && first || i === 0 || i === p.stops.length - 1 ? tS(x[0]) + (first ? ' ' + dS(x[0]).slice(0, 5) : '') : ''); if (tag) lbls.push([X(x[3]), Y(x[2]), (i === 0 || i === p.stops.length - 1 ? p.name + ' ' : '') + tag]); }); });
  g.font = 'bold 24px ' + F; g.textAlign = 'left'; const placed = []; for (const [x, y, t] of lbls) { const w = g.measureText(t).width + 10, lx = Math.max(ox + 4, Math.min(x + 10, ox + pw - w - 4)); let yy = y - 16, n = 0; while (placed.some(r => lx < r[0] + r[2] && lx + w > r[0] && yy - 24 < r[1] + 4 && yy > r[1] - 24) && n < 14) { yy -= 26; n++; } yy = Math.max(oy + 30, Math.min(yy, oy + ph - 8)); placed.push([lx, yy, w]); g.fillStyle = 'rgba(255,255,255,.9)'; g.strokeStyle = '#00b8d9'; g.lineWidth = 2; g.fillRect(lx, yy - 23, w, 29); g.strokeRect(lx, yy - 23, w, 29); g.fillStyle = '#0b1430'; g.fillText(t, lx + 5, yy); }
  let sn = 0; for (const cl of D.cl) { if (cl.la == null) continue; sn++; const x = X(cl.lo), y = Y(cl.la); g.fillStyle = '#ffd400'; g.strokeStyle = '#000'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 11 : 28, an = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(x + r * Math.cos(an), y + r * Math.sin(an)); } g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#000'; g.font = 'bold 22px Arial'; g.textAlign = 'center'; g.fillText(sn, x, y + 8); }
  let ly = oy + ph + 50; g.textAlign = 'left'; g.font = 'bold 26px ' + F; g.fillStyle = '#000';
  if (!bw) { g.fillText('Day', m, ly); g.font = '24px ' + F; days.forEach((d, i) => { const cx = m + 160 + (i % 2) * (mw / 2 - 80), cy = ly + Math.floor(i / 2) * 40; g.fillStyle = D.days[d]; g.fillRect(cx, cy - 12, 60, 10); g.fillStyle = '#000'; g.fillText(d.split('-').reverse().join('-'), cx + 74, cy); }); ly += legR * 40 + 30; }
  g.font = 'bold 26px ' + F; g.fillStyle = '#000'; g.fillText('Person', m, ly); g.font = '24px ' + F; D.P.forEach((p, i) => { const cy = ly + i * 40; g.strokeStyle = '#000'; g.lineWidth = 6; g.setLineDash(dashA(p.dash)); g.beginPath(); g.moveTo(m + 160, cy - 8); g.lineTo(m + 240, cy - 8); g.stroke(); g.setLineDash([]); g.fillStyle = '#000'; g.fillText(p.name + '  (' + p.num + ')', m + 256, cy); });
  if (sn) { g.font = '24px ' + F; g.fillText('Star = ' + (+CG.set.star || 2) + ' or more numbers at the same place and time', m, ly + D.P.length * 40 + 10); }
  return c;
}
CDA_PLUS.journey = function (B) {
  const subs = cgSubs(); if (!subs.length) return cgNoData(B); if (!subs.some(s => s.obs.length)) return cgNeedPos(B); const J = CG.jm;
  const allDays = uniq(cgVis().flatMap(s => s.obs.map(r => dayKey(r.ts)))).sort(); if (!J.f && !J.t && allDays.length) { const c = countBy(cgVis().flatMap(s => s.obs), r => dayKey(r.ts)); const top = Array.from(c).sort((a, b) => b[1] - a[1])[0]; J.f = J.t = top ? top[0] : allDays[0]; }
  const D = cgJmData(); cgKill();
  B.innerHTML = `<div class="card cg-bar"><div class="row sb" style="flex-wrap:wrap;gap:8px"><div><b>Persons on the journey</b> <span class="small dim">click to show / hide</span>${cgChips(subs, 'cgj')}</div><div class="row" style="flex-wrap:wrap;gap:6px"><label class="row small">Export <select id="cgJex"><option value="sel">Persons ticked</option><option value="*">All numbers together</option><option value="each">Each person separately (one file each)</option>${subs.map(x => `<option value="${esc(x.num)}">Only ${esc(x.short)}</option>`).join('')}</select></label><button class="btn-sm" id="cgJh">⇩ Journey map (HTML)</button><button class="btn-sm" id="cgJp">⇩ Route picture (PNG)</button><label class="row small"><select id="cgJpo"><option value="auto">Picture: auto</option><option value="p">Portrait</option><option value="l">Landscape</option></select></label><label class="row small"><input type="checkbox" id="cgJbw"> Black & white</label><button class="btn-sm" id="cgJx">⇩ Excel</button></div></div>
    <div class="row" style="flex-wrap:wrap;gap:10px;margin-top:8px"><label class="row small">From <input type="date" id="cgJf" value="${esc(J.f)}" min="${allDays[0] || ''}" max="${allDays[allDays.length - 1] || ''}"></label><label class="row small">to <input type="date" id="cgJt" value="${esc(J.t)}" min="${allDays[0] || ''}" max="${allDays[allDays.length - 1] || ''}"></label>
      <button class="btn-sm" id="cgJprev">‹ Day</button><button class="btn-sm" id="cgJnext">Day ›</button><button class="btn-sm" id="cgJbusy">Busiest day</button><button class="btn-sm" id="cgJall">All dates</button>
      <label class="row small">Ignore moves under <input type="number" id="cgJkm" min="0" step="0.1" value="${CG.set.minMove}" style="width:64px"> km</label><label class="row small">Star when <select id="cgJs">${[2, 3, 4, 5, 6].map(v => `<option ${+CG.set.star === v ? 'selected' : ''}>${v}</option>`).join('')}</select> or more are together</label></div>
    <div class="cg-legend small" style="margin-top:8px">${Object.entries(D.days).slice(0, 31).map(([d, c]) => `<span><i style="background:${c}"></i>${esc(fmtDate(Date.parse(d + 'T00:00:00Z')))}</span>`).join('')}${Object.keys(D.days).length > 31 ? '<span class="dim">…</span>' : ''}<span class="dim">·</span>${D.P.map(p => `<span><svg width="34" height="8"><line x1="0" y1="4" x2="34" y2="4" stroke="#dfe8f1" stroke-width="3" ${p.dash ? `stroke-dasharray="${p.dash}"` : ''}/></svg>${esc(p.name)}</span>`).join('')}<span>★ together</span></div></div>
    ${D.P.length ? `<div class="cg-mapwrap"><div id="cgJv" class="cg-jv"></div></div>` : emptyState('No positioned record in these dates for the persons ticked above.')}
    <div class="small dim" style="margin:6px 2px 12px">Lines join the towers in time order (colour = day, line style = person). The phone may have taken another road; check routes with CCTV, toll, ticket or witness evidence. Press Play to watch the movement.</div>
    <div class="grid g2"><div class="card"><h3 style="margin-top:0">Summary</h3><div id="cgJsum"></div></div><div class="card"><h3 style="margin-top:0">Meetings (★)</h3><div id="cgJcl"></div></div></div><div class="card" style="margin-top:12px"><h3 style="margin-top:0">Stops in time order</h3><div id="cgJst"></div></div>`;
  cgBindChips(B, () => go('cdrsum'), 'cgj');
  const set = (f, t) => { J.f = f; J.t = t; go('cdrsum'); };
  $('#cgJf', B).onchange = e => set(e.target.value, J.t && J.t >= e.target.value ? J.t : e.target.value); $('#cgJt', B).onchange = e => set(J.f && J.f <= e.target.value ? J.f : e.target.value, e.target.value);
  const di = allDays.indexOf(J.f); $('#cgJprev', B).onclick = () => { const d = allDays[Math.max(0, (di < 0 ? 0 : di) - 1)]; set(d, d); }; $('#cgJnext', B).onclick = () => { const d = allDays[Math.min(allDays.length - 1, (di < 0 ? -1 : di) + 1)]; set(d, d); };
  $('#cgJbusy', B).onclick = () => { J.f = J.t = ''; go('cdrsum'); }; $('#cgJall', B).onclick = () => set(allDays[0], allDays[allDays.length - 1]);
  $('#cgJkm', B).onchange = async e => { CG.set.minMove = Math.max(0, +e.target.value || 0); await cgSaveSet(); go('cdrsum'); }; $('#cgJs', B).onchange = async e => { CG.set.star = +e.target.value; await cgSaveSet(); go('cdrsum'); };
  if (D.P.length && typeof L !== 'undefined') { const v = cgJmViewer($('#cgJv', B), D, { base: { grid: 'n', street: 's', satl: 'a', sat: 'i', light: 'l', dark: 'd' }[cgBase()] || 's', onBase: async k => { S.prefs.mapBase = { n: 'grid', s: 'street', a: 'satl', i: 'sat', l: 'light', d: 'dark' }[k]; try { await savePrefs(); } catch { } } }); CG.live = { map: v.map, timers: [], host: $('#cgJv', B) }; }
  const sumRows = D.P.map(p => { let km = 0; p.stops.forEach((x, i) => { if (i) km += cpHav(p.stops[i - 1][2], p.stops[i - 1][3], x[2], x[3]); }); const f = p.stops[0], l = p.stops[p.stops.length - 1]; return { p, days: uniq(p.stops.map(x => dayKey(x[0]))).length, n: p.stops.length, km, f, l }; });
  const sCols = [{ label: 'Person', get: x => x.p.name }, { label: 'Days', num: 1, get: x => x.days }, { label: 'Stops', num: 1, get: x => x.n }, { label: 'Km between towers', num: 1, get: x => x.km.toFixed(1) }, { label: 'Start', get: x => cgDT(x.f[0]) + ' · ' + x.f[4] }, { label: 'End', get: x => cgDT(x.l[1]) + ' · ' + x.l[4] }];
  $('#cgJsum', B).innerHTML = simpleTable(sCols, sumRows, { maxH: 260, empty: 'No stop.' });
  const cCols = [{ label: 'From', get: c => cgDT(c.s) }, { label: 'Till', get: c => cgT(c.e) }, { label: 'Persons together', get: c => c.names.join(', ') }, { label: 'Place', get: c => c.loc }];
  $('#cgJcl', B).innerHTML = simpleTable(cCols, D.cl, { maxH: 260, empty: `No place where ${CG.set.star} or more persons were together in these dates.` });
  const stops = []; for (const p of D.P) p.stops.forEach((x, i) => { const pv = p.stops[i - 1]; stops.push({ p, x, km: pv ? cpHav(pv[2], pv[3], x[2], x[3]) : null }); }); stops.sort((a, b) => a.x[0] - b.x[0]);
  const tCols = [{ label: 'Person', get: o => o.p.name }, { label: 'Date', get: o => cgD(o.x[0]) }, { label: 'Arrived', get: o => cgT(o.x[0]) }, { label: 'Last seen here', get: o => o.x[1] > o.x[0] ? cgT(o.x[1]) : '' }, { label: 'Stayed (observed)', get: o => o.x[1] > o.x[0] ? cgSpan(o.x[1] - o.x[0]) : '' }, { label: 'Km from previous', num: 1, get: o => o.km == null ? '' : o.km.toFixed(1) }, { label: 'Place / tower', get: o => o.x[4] }, { label: 'Latitude', get: o => +o.x[2].toFixed(5) }, { label: 'Longitude', get: o => +o.x[3].toFixed(5) }, { label: 'Position', get: o => o.x[5] ? 'approximate' : '' }];
  $('#cgJst', B).innerHTML = simpleTable(tCols, stops, { maxH: 520, empty: 'No stop.' });
  $('#cgJx', B).onclick = () => xlsxBook('Journey', [{ name: 'Summary', cols: sCols, rows: sumRows }, { name: 'Stops', cols: tCols, rows: stops }, { name: 'Meetings', cols: cCols, rows: D.cl }]);
  const per = J.f === J.t ? J.f : J.f + ' to ' + J.t;
  $('#cgJh', B).onclick = () => cgJmEach($('#cgJex', B).value, async (D1, n) => { try { await cgJourneyHtml(D1, (n ? 'Journey ' + n + ' ' : 'Journey map ') + per); } catch (e) { console.error(e); toast('Could not save the map: ' + e.message, 'err'); } }, () => toast('Journey map saved — open it in any browser', 'ok'));
  $('#cgJp', B).onclick = () => cgJmEach($('#cgJex', B).value, (D1, n) => { const c = cgJmCanvas(D1, { title: n ? 'Journey: ' + n : 'Journey map', port: $('#cgJpo', B).value, bw: $('#cgJbw', B).checked }); if (!c) return; c.toBlob(b => downloadBlob(b, `${CONFIG.FILE_PREFIX}_${fileSafe(S.cur.meta.id)}_Journey_route_picture${n ? '_' + fileSafe(n) : ''}.png`)); audit('Journey route picture (PNG)', n || 'all'); });
};

/* ============================ COMMON ROUTES AND CHANGES ============================ */
const cgSite = r => cdaCell(r) || (r.addr ? 'A:' + r.addr : '');
function cgRoutes(s, from, to, dwellMin) {
  const iso = t => new Date(t).toISOString().slice(0, 10); const R = s.recs.filter(r => (!from || r.ts >= from) && (!to || r.ts <= to) && cgSite(r)); const SI = new Map();
  for (const r of R) { const k = cgSite(r); let x = SI.get(k); if (!x) SI.set(k, x = { k, name: cpPlace(r), lat: 0, lon: 0, nc: 0, n: 0, days: new Set(), first: r.ts }); x.n++; x.days.add(iso(r.ts)); if (cgHasPos(r)) { x.lat += r.lat; x.lon += r.lon; x.nc++; } }
  for (const x of SI.values()) { if (x.nc) { x.lat /= x.nc; x.lon /= x.nc; } else { x.lat = null; x.lon = null; } }
  const V2 = []; for (const r of R) { const k = cgSite(r), v = V2[V2.length - 1]; if (v && v.k === k && r.ts - v.l <= 4 * 36e5) { v.l = r.ts; v.n++; } else V2.push({ k, f: r.ts, l: r.ts, n: 1, day: iso(r.ts) }); }
  const isStay = (v, i) => v.l - v.f >= dwellMin * 6e4 || i === 0 || V2[i - 1].day !== v.day || i === V2.length - 1 || V2[i + 1].day !== v.day;
  const trips = []; let cur = null;
  V2.forEach((v, i) => { const st = isStay(v, i); if (!cur) { if (st) cur = { from: v, path: [v.k], t0: v.l }; return; } if (v.day !== cur.from.day && v.f - cur.t0 > 12 * 36e5) { cur = st ? { from: v, path: [v.k], t0: v.l } : null; return; }
    cur.path.push(v.k); if (st) { if (v.k !== cur.from.k && cur.path.length >= 2) trips.push({ a: cur.from.k, b: v.k, path: cur.path.slice(), t0: cur.t0, t1: v.f, day: v.day }); cur = { from: v, path: [v.k], t0: v.l }; } });
  const RT = new Map(); for (const t of trips) { const key = t.a + '>' + t.b; let x = RT.get(key); if (!x) RT.set(key, x = { key, a: t.a, b: t.b, n: 0, days: new Set(), hrs: [], vr: new Map(), trips: [] }); x.n++; x.days.add(t.day); const d = new Date(t.t0); x.hrs.push(d.getUTCHours() + d.getUTCMinutes() / 60); x.trips.push(t); const vk = t.path.join('>'); x.vr.set(vk, (x.vr.get(vk) || 0) + 1); }
  const RL = Array.from(RT.values()).filter(x => x.n >= 2).sort((a, b) => b.n - a.n); RL.forEach(x => { x.hrs.sort((p, q) => p - q); x.med = x.hrs[x.hrs.length >> 1]; const top = Array.from(x.vr).sort((p, q) => q[1] - p[1])[0]; x.path = top[0].split('>'); x.pathN = top[1]; });
  const days = uniq(R.map(r => iso(r.ts))).sort(); const usual = new Set(Array.from(SI.values()).filter(x => x.days.size >= Math.max(3, days.length * .1)).map(x => x.k)); const UL = Array.from(usual).map(k => SI.get(k)).filter(x => x.lat != null);
  const distU = x => x.lat == null || !UL.length ? null : minOf(UL.map(u => cpHav(x.lat, x.lon, u.lat, u.lon)));
  const unusual = []; for (const d of days) { const ks = uniq(R.filter(r => iso(r.ts) === d).map(cgSite)); const odd = ks.map(k => SI.get(k)).filter(x => !usual.has(x.k) && x.days.size <= 3).map(x => ({ x, d: distU(x) })).filter(o => o.d != null && o.d >= 10); if (odd.length) unusual.push({ d, odd, far: maxOf(odd.map(o => o.d || 0)) }); }
  unusual.sort((a, b) => b.far - a.far);
  const wk = t => { const d = new Date(t); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return iso(d); }; const W = new Map();
  for (const r of R) { const h = new Date(r.ts).getUTCHours(), k = wk(r.ts); let w = W.get(k); if (!w) W.set(k, w = { k, night: new Map(), day: new Map() }); const m = cdaNight(h) ? w.night : (h >= 9 && h < 18 ? w.day : null); if (m) m.set(cgSite(r), (m.get(cgSite(r)) || 0) + 1); }
  const WL = Array.from(W.values()).sort((a, b) => a.k < b.k ? -1 : 1).map(w => ({ k: w.k, night: Array.from(w.night).sort((a, b) => b[1] - a[1])[0]?.[0] || '', day: Array.from(w.day).sort((a, b) => b[1] - a[1])[0]?.[0] || '' }));
  const changes = []; for (const fk of ['night', 'day']) { let cur2 = null, run = 0, cand = null; for (let i = 0; i < WL.length; i++) { const v = WL[i][fk]; if (!v) continue; if (!cur2) { cur2 = v; continue; } if (v === cur2) { cand = null; run = 0; continue; } if (v === cand) run++; else { cand = v; run = 1; }
    if (run >= 3) { const a = SI.get(cur2), b = SI.get(v), far = a && b && a.lat != null && b.lat != null ? cpHav(a.lat, a.lon, b.lat, b.lon) : 99; if (far >= 3) changes.push({ f: fk, from: cur2, to: v, week: WL[i - 2].k, km: far }); cur2 = v; cand = null; run = 0; } } }
  const qd = days[Math.floor(days.length / 4)] || days[0]; const newP = Array.from(SI.values()).filter(x => iso(x.first) > qd && x.n >= 3 && x.days.size >= 2 && (distU(x) ?? 0) >= 10).sort((a, b) => a.first - b.first);
  return { R, SI, RL, trips, days, usual, unusual, changes, newP };
}
function cgOneSub(key) { const subs = cgSubs(); const want = CG[key].num || (CDA.num !== '*' ? CDA.num : ''); const s = subs.find(x => x.num === want) || subs[0]; CG[key].num = s.num; return s; }
const cgSubSel = (id, s) => `<label class="row small">Number <select id="${id}">${cgSubs().map(x => `<option value="${esc(x.num)}" ${x === s ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select></label>`;
CDA_PLUS.routes = function (B) {
  const subs = cgSubs(); if (!subs.length) return cgNoData(B); const s = cgOneSub('rt'); const RT = CG.rt; const iso = t => new Date(t).toISOString().slice(0, 10);
  const D0 = s.recs.length ? iso(s.recs[0].ts) : '', D1 = s.recs.length ? iso(s.recs[s.recs.length - 1].ts) : ''; const f = RT.f ? cgLocal(RT.f) : 0, t = RT.t ? cgLocal(RT.t) + 864e5 - 1 : 0;
  const X = cgRoutes(s, f, t, CG.set.dwell); const nm2 = k => { const x = X.SI.get(k); const n = x ? (x.name || k) : k; return n.length > 60 ? n.slice(0, 58) + '…' : n; };
  B.innerHTML = `<div class="card cg-bar"><div class="row" style="flex-wrap:wrap;gap:10px">${cgSubSel('cgRn', s)}<label class="row small">From <input type="date" id="cgRf" value="${esc(RT.f || D0)}" min="${D0}" max="${D1}"></label><label class="row small">to <input type="date" id="cgRt" value="${esc(RT.t || D1)}" min="${D0}" max="${D1}"></label>
    <label class="row small">A stop is a stay of <select id="cgRd">${[20, 30, 40, 60, 90].map(v => `<option ${v === +CG.set.dwell ? 'selected' : ''}>${v}</option>`).join('')}</select> min or more</label><label class="row small">Show <select id="cgRday"><option value="">Common routes</option>${X.days.slice().reverse().map(d => `<option value="${d}" ${d === RT.day ? 'selected' : ''}>${esc(fmtDate(Date.parse(d + 'T00:00:00Z')))}${X.unusual.some(u => u.d === d) ? ' · unusual' : ''}</option>`).join('')}</select></label>${cgBaseSel('cgRb')}<span class="grow"></span><button class="btn-sm" id="cgRx">⇩ Excel</button></div></div>
    <div class="grid g6" style="margin:12px 0">${kpi('Routes travelled 2+ times', nfmt(X.RL.length))}${kpi('Trips between stops', nfmt(X.trips.length))}${kpi('Usual places', nfmt(X.usual.size), 'seen on 10% of days or more')}${kpi('Unusual days', nfmt(X.unusual.length), 'rare places 10 km+ away', 'rgba(220,60,61,.35)')}${kpi('Pattern changes', nfmt(X.changes.length), 'night-stay or daytime place', 'rgba(255,179,0,.35)')}${kpi('New places', nfmt(X.newP.length), 'first seen later in the period')}</div>
    <div class="cg-split"><div class="cg-mapwrap" style="margin:0"><div id="cgRmap" class="cg-map" style="height:520px"></div></div><div class="card" id="cgRside" style="max-height:540px;overflow:auto"></div></div>
    <div class="card" style="margin-top:12px"><h3 style="margin-top:0">Common routes <span class="small dim">(click a row to draw it)</span></h3><div id="cgRT"></div></div>
    <div class="grid g2" style="margin-top:12px"><div class="card"><h3 style="margin-top:0">Unusual days <span class="small dim">(click to draw the day)</span></h3><div id="cgRU"></div></div><div class="card"><h3 style="margin-top:0">Changes in the usual pattern</h3><div id="cgRC"></div></div></div>
    <p class="small dim">A CDR records the tower only when a call or SMS happens. Lines join the towers in time order; the phone may have taken another road. Use routes and changes as leads and check them with CCTV, toll, ticket or witness evidence.</p>`;
  $('#cgRn', B).onchange = e => { RT.num = e.target.value; RT.day = ''; RT.route = ''; RT.f = RT.t = ''; go('cdrsum'); };
  $('#cgRf', B).onchange = e => { RT.f = e.target.value; go('cdrsum'); }; $('#cgRt', B).onchange = e => { RT.t = e.target.value; go('cdrsum'); }; $('#cgRd', B).onchange = async e => { CG.set.dwell = +e.target.value; await cgSaveSet(); go('cdrsum'); };
  const rCols = [{ label: 'From', get: x => nm2(x.a) }, { label: 'To', get: x => nm2(x.b) }, { label: 'Times', num: 1, get: x => x.n }, { label: 'Different days', num: 1, get: x => x.days.size }, { label: 'Usual start', get: x => String(Math.floor(x.med)).padStart(2, '0') + ':' + String(Math.round(x.med % 1 * 60)).padStart(2, '0') }, { label: 'Most used path (towers)', get: x => x.path.map(nm2).join(' → ') }, { label: 'Same path times', num: 1, get: x => x.pathN }, { label: 'First', get: x => cgDT(x.trips[0].t0) }, { label: 'Last', get: x => cgDT(x.trips[x.trips.length - 1].t0) }];
  const uCols = [{ label: 'Date', get: u => fmtDate(Date.parse(u.d + 'T00:00:00Z')) }, { label: 'Unusual places', get: u => u.odd.map(o => o.x.name).slice(0, 4).join('; ') + (u.odd.length > 4 ? ' …' : '') }, { label: 'Farthest from usual', num: 1, get: u => u.far.toFixed(1) + ' km' }];
  const cRows = X.changes.map(c => ({ w: c.week, what: c.f === 'night' ? 'Night-stay place changed' : 'Daytime place changed', a: nm2(c.from), b: nm2(c.to) })).concat(X.newP.map(x => ({ w: iso(x.first), what: 'New place first seen', a: '', b: x.name + ' (' + x.days.size + ' days, ' + x.n + ' records)' }))).sort((a, b) => a.w < b.w ? -1 : 1);
  const cCols = [{ label: 'From the week of', get: c => fmtDate(Date.parse(c.w + 'T00:00:00Z')) }, { label: 'What changed', get: c => c.what }, { label: 'Before', get: c => c.a }, { label: 'After', get: c => c.b }];
  $('#cgRT', B).innerHTML = simpleTable(rCols, X.RL, { maxH: 380, click: 1, empty: 'No route was travelled twice in this period.' }); $('#cgRU', B).innerHTML = simpleTable(uCols, X.unusual, { maxH: 320, click: 1, empty: 'No unusual day.' }); $('#cgRC', B).innerHTML = simpleTable(cCols, cRows, { maxH: 320, empty: 'No change found.' });
  $('#cgRx', B).onclick = () => xlsxBook('Common routes ' + s.num, [{ name: 'Routes', cols: rCols, rows: X.RL }, { name: 'Unusual days', cols: uCols, rows: X.unusual }, { name: 'Changes', cols: cCols, rows: cRows }]);
  const live = cgMakeMap($('#cgRmap', B)); cgBindBase(B, 'cgRb'); if (!live) return; const side = $('#cgRside', B);
  const ll = k => { const x = X.SI.get(k); return x && x.lat != null ? [x.lat, x.lon] : null; };
  const draw = () => { live.lg.clearLayers(); const pts = [];
    for (const k of X.usual) { const p = ll(k); if (p) { L.circleMarker(p, { radius: 7, color: '#ffffff', weight: 2, fillColor: '#5b6b80', fillOpacity: .9 }).addTo(live.lg).bindPopup('<b>Usual place</b><br>' + esc(nm2(k)) + '<br>' + X.SI.get(k).days.size + ' day(s)'); pts.push(p); } }
    if (RT.day) { const R = X.R.filter(r => iso(r.ts) === RT.day); const seq = []; for (const r of R) { const k = cgSite(r); if (seq.length && seq[seq.length - 1].k === k) { seq[seq.length - 1].l = r.ts; continue; } seq.push({ k, f: r.ts, l: r.ts }); } const u = X.unusual.find(x => x.d === RT.day); const odd = new Set(u ? u.odd.map(o => o.x.k) : []);
      const line = seq.map(v => ll(v.k)).filter(Boolean); if (line.length > 1) L.polyline(line, { color: '#00e5ff', weight: 3, opacity: .85 }).addTo(live.lg);
      seq.forEach((v, i) => { const p = ll(v.k); if (!p) return; pts.push(p); L.circleMarker(p, { radius: 8, color: '#020912', weight: 2, fillColor: odd.has(v.k) ? '#dc3c3d' : '#00e5ff', fillOpacity: 1 }).addTo(live.lg).bindPopup(`<b>${i + 1}. ${esc(nm2(v.k))}</b><br>${esc(cgT(v.f))}${v.l > v.f ? ' to ' + esc(cgT(v.l)) : ''}${odd.has(v.k) ? '<br><b>rare place</b>' : ''}`); });
      side.innerHTML = `<h4 style="margin-top:0">${esc(fmtDate(Date.parse(RT.day + 'T00:00:00Z')))} — ${seq.length} place(s)</h4>` + seq.map((v, i) => `<div class="cg-step ${odd.has(v.k) ? 'odd' : ''}"><b>${i + 1}</b> <span class="mono">${esc(cgT(v.f))}${v.l > v.f ? '–' + esc(cgT(v.l)) : ''}</span> ${esc(nm2(v.k))}</div>`).join(''); }
    else { const list = RT.route ? X.RL.filter(x => x.key === RT.route) : X.RL.slice(0, 8);
      list.forEach((x, i) => { const line = x.path.map(ll).filter(Boolean); const col = SERIES[i % SERIES.length]; if (line.length > 1) L.polyline(line, { color: col, weight: 2 + Math.min(6, x.n / 2), opacity: .85 }).addTo(live.lg).bindPopup(`<b>${esc(nm2(x.a))} → ${esc(nm2(x.b))}</b><br>${x.n} times on ${x.days.size} day(s)`); line.forEach(p => pts.push(p)); const a = ll(x.a), b = ll(x.b); if (a) L.circleMarker(a, { radius: 6, color: col, fillColor: '#00ff9d', fillOpacity: 1 }).addTo(live.lg); if (b) L.circleMarker(b, { radius: 6, color: col, fillColor: '#ff4d5e', fillOpacity: 1 }).addTo(live.lg); });
      side.innerHTML = `<h4 style="margin-top:0">${RT.route ? 'Route' : 'Top routes'}</h4>` + (list.length ? list.map((x, i) => `<div class="cg-step"><i style="background:${SERIES[i % SERIES.length]}"></i><b>${esc(nm2(x.a))} → ${esc(nm2(x.b))}</b><div class="small dim">${x.n} times · ${x.days.size} day(s) · usually ${String(Math.floor(x.med)).padStart(2, '0')}:${String(Math.round(x.med % 1 * 60)).padStart(2, '0')}</div><div class="small">${esc(x.path.map(nm2).join(' → '))}</div></div>`).join('') : '<p class="small dim">No repeated route. Pick a day above to see that day.</p>') + (RT.route ? '<button class="btn-sm" id="cgRall">Show all routes</button>' : ''); const a = $('#cgRall', side); if (a) a.onclick = () => { RT.route = ''; draw(); }; }
    cgFit(live.map, pts); };
  bindRows($('#cgRT', B), X.RL, x => { RT.day = ''; $('#cgRday', B).value = ''; RT.route = x.key; draw(); }); bindRows($('#cgRU', B), X.unusual, u => { RT.day = u.d; RT.route = ''; $('#cgRday', B).value = u.d; draw(); });
  $('#cgRday', B).onchange = e => { RT.day = e.target.value; RT.route = ''; draw(); }; draw();
};

/* ============================ STAY AND NIGHT STAY ============================ */
function cgNightKey(ts) { const d = new Date(ts); const h = d.getUTCHours(); return dayKey(h < CDA.nEnd && CDA.nStart > CDA.nEnd ? ts - 864e5 : ts); }
function cgStay(s) {
  const R = s.recs.filter(cgSite), M = new Map(); let run = null; const runs = [];
  for (const r of R) { const k = cgSite(r); let x = M.get(k); if (!x) M.set(k, x = { k, name: cpPlace(r), cells: new Set(), lat: r.lat, lon: r.lon, n: 0, days: new Set(), nights: new Set(), nObs: 0, f: r.ts, l: r.ts, long: [], maxRun: 0 });
    x.n++; if (cdaCell(r)) x.cells.add(cdaCell(r)); x.days.add(dayKey(r.ts)); if (cdaNight(cdaHr(r.ts))) { x.nObs++; x.nights.add(cgNightKey(r.ts)); } x.l = Math.max(x.l, r.ts); x.f = Math.min(x.f, r.ts); if (x.lat == null && cgHasPos(r)) { x.lat = r.lat; x.lon = r.lon; }
    if (run && run.k === k && r.ts - run.l <= 4 * 36e5) { run.mg = Math.max(run.mg, r.ts - run.l); run.l = r.ts; run.n++; } else { if (run) runs.push(run); run = { k, f: r.ts, l: r.ts, n: 1, mg: 0 }; } }
  if (run) runs.push(run); for (const u of runs) { const x = M.get(u.k); const sp = u.l - u.f; x.maxRun = Math.max(x.maxRun, sp); if (sp >= CG.set.longH * 36e5) x.long.push(u); }
  const Tl = Array.from(M.values()); const byN = Tl.slice().sort((a, b) => b.nights.size - a.nights.size || b.nObs - a.nObs); const home = byN[0] && byN[0].nights.size ? byN[0] : null;
  const dc = new Map(); for (const r of R) { const d = new Date(r.ts), h = d.getUTCHours(); if (!cdaNight(h) && d.getUTCDay() % 6 !== 0 && h >= 9 && h < 18) { const k = cgSite(r); dc.set(k, (dc.get(k) || 0) + 1); } } const dk = Array.from(dc).sort((a, b) => b[1] - a[1])[0];
  const mv = new Map(); for (let i = 1; i < R.length; i++) { const a = cgSite(R[i - 1]), b = cgSite(R[i]); if (a !== b) { const k = a < b ? a + '>' + b : b + '>' + a; mv.set(k, (mv.get(k) || 0) + 1); } }
  return { T: Tl, home, work: dk ? M.get(dk[0]) : null, long: Tl.filter(x => x.long.length), rep: Tl.filter(x => x.days.size >= CG.set.repDays), mv: Array.from(mv).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, c]) => { const [a, b] = k.split('>'); return { a: M.get(a), b: M.get(b), c }; }), first: R[0], last: R[R.length - 1] };
}
CDA_PLUS.stay = function (B) {
  const subs = cgSubs(); if (!subs.length) return cgNoData(B); const s = cgOneSub('st'); const R = cgStay(s); const hm = x => x ? (x.name || x.k) : '—';
  B.innerHTML = `<div class="card cg-bar"><div class="row" style="flex-wrap:wrap;gap:10px">${cgSubSel('cgSn', s)}<label class="row small">Night from <select id="cgSa">${Array.from({ length: 24 }, (_, h) => `<option ${CDA.nStart === h ? 'selected' : ''}>${h}</option>`).join('')}</select> to <select id="cgSb">${Array.from({ length: 24 }, (_, h) => `<option ${CDA.nEnd === h ? 'selected' : ''}>${h}</option>`).join('')}</select> h</label>
    <label class="row small">Long stay from <select id="cgSl">${[2, 3, 4, 6, 8, 12].map(v => `<option ${+CG.set.longH === v ? 'selected' : ''}>${v}</option>`).join('')}</select> hours</label><label class="row small">Repeated on <select id="cgSr2">${[3, 5, 7, 10, 15, 20].map(v => `<option ${+CG.set.repDays === v ? 'selected' : ''}>${v}</option>`).join('')}</select> or more days</label><span class="grow"></span><button class="btn-sm" id="cgSx">⇩ Excel</button></div></div>
    <div class="grid g6" style="margin:12px 0">${kpi('Night-stay place', hm(R.home), R.home ? R.home.nights.size + ' night(s)' : '')}${kpi('Daytime place', R.work ? (R.work === R.home ? 'Same as night-stay' : hm(R.work)) : '—', 'weekdays 9 am – 6 pm')}${kpi('Long stays', nfmt(R.long.length), CG.set.longH + ' h or more at one tower')}${kpi('Repeated towers', nfmt(R.rep.length), 'seen on ' + CG.set.repDays + '+ days')}${kpi('First tower', R.first ? hm({ name: cpPlace(R.first) }) : '—', R.first ? cgDT(R.first.ts) : '')}${kpi('Last tower', R.last ? hm({ name: cpPlace(R.last) }) : '—', R.last ? cgDT(R.last.ts) : '')}</div>
    <div class="card"><h3 style="margin-top:0">Towers (most nights first)</h3><div id="cgST"></div></div><div class="grid g2" style="margin-top:12px"><div class="card"><h3 style="margin-top:0">Long stays</h3><div id="cgSL"></div></div><div class="card"><h3 style="margin-top:0">Most frequent movements between two towers</h3><div id="cgSM"></div></div></div>
    <p class="small dim">Confidence of a long stay: Higher = 4 or more records with no gap over 1 hour; Medium = 3 or more records with no gap over 2 hours; Low = fewer records or long gaps. The night-stay place is where the phone was seen on most nights — not proof of residence. “Observed span” is the time between the first and last record at that tower in one stretch, not a measured stay.</p>`;
  $('#cgSn', B).onchange = e => { CG.st.num = e.target.value; go('cdrsum'); }; $('#cgSa', B).onchange = e => { CDA.nStart = +e.target.value; go('cdrsum'); }; $('#cgSb', B).onchange = e => { CDA.nEnd = +e.target.value; go('cdrsum'); };
  $('#cgSl', B).onchange = async e => { CG.set.longH = +e.target.value; await cgSaveSet(); go('cdrsum'); }; $('#cgSr2', B).onchange = async e => { CG.set.repDays = +e.target.value; await cgSaveSet(); go('cdrsum'); };
  const tCols = [{ label: 'Tower / place', get: x => x.name }, { label: 'Cell IDs', get: x => Array.from(x.cells).slice(0, 6).join(', ') + (x.cells.size > 6 ? ' …' : '') }, { label: 'Records', num: 1, get: x => x.n }, { label: 'Days', num: 1, get: x => x.days.size }, { label: 'Nights', num: 1, get: x => x.nights.size }, { label: 'Night records', num: 1, get: x => x.nObs }, { label: 'Longest observed span', get: x => cgSpan(x.maxRun) }, { label: 'First seen', get: x => cgDT(x.f) }, { label: 'Last seen', get: x => cgDT(x.l) }, { label: 'Map', html: x => x.lat != null ? cgLinks(x.lat, x.lon) : '', x: x => x.lat != null ? x.lat.toFixed(5) + ', ' + x.lon.toFixed(5) : '' }];
  const tRows = R.T.slice().sort((a, b) => b.nights.size - a.nights.size || b.n - a.n);
  const lRows = R.long.flatMap(x => x.long.map(u => ({ x, u, c: u.n >= 4 && u.mg <= 36e5 ? 'Higher' : u.n >= 3 && u.mg <= 2 * 36e5 ? 'Medium' : 'Low' }))).sort((a, b) => b.u.l - b.u.f - (a.u.l - a.u.f));
  const lCols = [{ label: 'Tower / place', get: o => o.x.name }, { label: 'From', get: o => cgDT(o.u.f) }, { label: 'To', get: o => cgDT(o.u.l) }, { label: 'Observed span', get: o => cgSpan(o.u.l - o.u.f) }, { label: 'Records', num: 1, get: o => o.u.n }, { label: 'Longest gap', get: o => cgSpan(o.u.mg) }, { label: 'Confidence', get: o => o.c }];
  const mCols = [{ label: 'Tower 1', get: m => m.a.name }, { label: 'Tower 2', get: m => m.b.name }, { label: 'Times', num: 1, get: m => m.c }];
  $('#cgST', B).innerHTML = simpleTable(tCols, tRows, { maxH: 420 }); $('#cgSL', B).innerHTML = simpleTable(lCols, lRows, { maxH: 360, empty: 'No long stay found.' }); $('#cgSM', B).innerHTML = simpleTable(mCols, R.mv, { maxH: 360, empty: 'No movement between towers.' });
  $('#cgSx', B).onclick = () => xlsxBook('Stay ' + s.num, [{ name: 'Towers', cols: tCols, rows: tRows }, { name: 'Long stays', cols: lCols, rows: lRows }, { name: 'Movements', cols: mCols, rows: R.mv }]);
};

/* ============================ SAME PLACE / CALL THEN MET ============================ */
function cgPairSel(id, P, v) { return `<label class="row small">Pair <select id="${id}"><option value="*">All pairs</option>${P.map((p, i) => `<option value="${i}" ${String(i) === String(v) ? 'selected' : ''}>${esc(cgPairName(p))}</option>`).join('')}</select></label>`; }
function cgNeedTwo(B) { B.innerHTML = emptyState('This tab compares two or more CDRs. Upload the CDR of another number (accused, suspect, complainant or an alternate number).', `<button class="btn-p" data-v="up_cdr">⇪ Upload CDR</button>`); }
function cgFocusMap(nums, s, e) { CG.off = new Set(cgSubs().map(x => x.num).filter(n => !nums.includes(n))); CG.map.f = cgToLocal(s - 36e5); CG.map.t = cgToLocal(e + 36e5); CG.map.eps = true; CG.map.day = -1; CDA.tab = 'map'; go('cdrsum'); }
CDA_PLUS.same = function (B) {
  const subs = cgSubs(); if (subs.length < 2) return cgNeedTwo(B); const P = cgPairs(); const Sm = CG.same;
  const sel = Sm.pair === '*' ? P : [P[+Sm.pair]].filter(Boolean); const L0 = sel.flatMap(p => p.eps.map(e => Object.assign(e, { p }))).filter(e => e.ov >= (+Sm.min || 0)).sort((a, b) => a.s - b.s);
  const sum0 = P.map(p => ({ p, n: p.eps.length, tog: sum(p.eps, e => e.ov), cts: p.cts.length, direct: p.ct.length }));
  B.innerHTML = `<div class="card cg-bar"><div class="row" style="flex-wrap:wrap;gap:10px">${cgPairSel('cgPp', P, Sm.pair)}<label class="row small">Together at least <select id="cgPm">${[0, 5, 15, 30, 60, 120].map(v => `<option value="${v}" ${+Sm.min === v ? 'selected' : ''}>${v ? v + ' min' : 'any time'}</option>`).join('')}</select></label>
    <label class="row small">Records within <select id="cgPw">${[5, 10, 15, 30, 60, 120].map(v => `<option ${+CG.set.win === v ? 'selected' : ''}>${v}</option>`).join('')}</select> min</label><label class="row small">Towers within <select id="cgPk">${[0.5, 1, 2, 3, 5].map(v => `<option ${+CG.set.km === v ? 'selected' : ''}>${v}</option>`).join('')}</select> km</label><span class="grow"></span><button class="btn-sm" id="cgPx">⇩ Excel</button></div>
    <div class="small dim" style="margin-top:6px">Both phones used the same cell ID, or towers within ${CG.set.km} km (${CG.set.kmA} km when a position is approximate), within ${CG.set.win} minutes of each other. Episodes closer than ${CG.set.merge} h are joined. A common tower is a possible meeting — not proof that they met.</div></div>
    <div class="card" style="margin:12px 0"><h3 style="margin-top:0">Pairs</h3><div id="cgPs"></div></div><div class="card"><h3 style="margin-top:0">Same place, same time <span class="small dim">(click a row to see it on the map)</span></h3><div id="cgPe"></div></div>`;
  $('#cgPp', B).onchange = e => { Sm.pair = e.target.value; go('cdrsum'); }; $('#cgPm', B).onchange = e => { Sm.min = +e.target.value; go('cdrsum'); };
  $('#cgPw', B).onchange = async e => { CG.set.win = +e.target.value; await cgSaveSet(); go('cdrsum'); }; $('#cgPk', B).onchange = async e => { CG.set.km = +e.target.value; await cgSaveSet(); go('cdrsum'); };
  const sCols = [{ label: 'Pair', get: x => cgPairName(x.p) }, { label: 'Same-place episodes', num: 1, get: x => x.n }, { label: 'Time together (overlap)', get: x => cgMin(x.tog) }, { label: 'Call, then met', num: 1, get: x => x.cts }, { label: 'Direct calls / SMS', num: 1, get: x => x.direct }];
  const eCols = [{ label: 'Pair', get: e => cgPairName(e.p) }, { label: 'Date', get: e => cgD(e.s) }, { label: 'From', get: e => cgT(e.s) }, { label: 'To', get: e => e.e - e.s >= 864e5 ? cgDT(e.e) : cgT(e.e) }, { label: 'Place', get: e => e.loc }, { label: 'Together', get: e => cgMin(e.ov) }, { label: 'Records A / B', get: e => e.nA + ' / ' + e.nB }, { label: 'Distance (km)', get: e => e.dmin.toFixed(1) + ' – ' + e.dmax.toFixed(1) }, { label: 'Basis', get: e => e.basis + (e.ap ? ' (approx.)' : '') }];
  $('#cgPs', B).innerHTML = simpleTable(sCols, sum0, { maxH: 260 }); $('#cgPe', B).innerHTML = simpleTable(eCols, L0, { maxH: 560, click: 1, empty: 'No same-place episode with these settings.' });
  bindRows($('#cgPe', B), L0, e => cgFocusMap([e.p.a.num, e.p.b.num], e.s, e.e));
  $('#cgPx', B).onclick = () => xlsxBook('Same place', [{ name: 'Pairs', cols: sCols, rows: sum0 }, { name: 'Episodes', cols: eCols, rows: L0 }]);
};
CDA_PLUS.ctm = function (B) {
  const subs = cgSubs(); if (subs.length < 2) return cgNeedTwo(B); const P = cgPairs(); const C = CG.ctm;
  const sel = C.pair === '*' ? P : [P[+C.pair]].filter(Boolean); const L0 = sel.flatMap(p => p.cts).sort((a, b) => a.c.t - b.c.t);
  B.innerHTML = `<div class="card cg-bar"><div class="row" style="flex-wrap:wrap;gap:10px">${cgPairSel('cgCp', P, C.pair)}<label class="row small">Apart at the call: <select id="cgCf">${[3, 5, 8, 10, 20, 50].map(v => `<option ${+CG.set.far === v ? 'selected' : ''}>${v}</option>`).join('')}</select> km or more</label><label class="row small">Met within <select id="cgCh">${[2, 4, 6, 12, 24, 48].map(v => `<option ${+CG.set.withH === v ? 'selected' : ''}>${v}</option>`).join('')}</select> hours</label><label class="row small"><input type="checkbox" id="cgCa" ${CG.set.apart !== false ? 'checked' : ''}> Only when they were apart at the call</label><span class="grow"></span><button class="btn-sm" id="cgCx">⇩ Excel</button></div>
    <div class="small dim" style="margin-top:6px">A call or SMS between the two while they were apart, and then both on the same or a nearby tower within ${CG.set.withH} hours — a common pattern before a hand-over or a meeting. A lead to check, not proof.</div></div>
    <div class="card" style="margin-top:12px"><h3 style="margin-top:0">${nfmt(L0.length)} time(s): call, then met <span class="small dim">(click a row to see it on the map)</span></h3><div id="cgCt"></div></div>`;
  $('#cgCp', B).onchange = e => { C.pair = e.target.value; go('cdrsum'); };
  $('#cgCf', B).onchange = async e => { CG.set.far = +e.target.value; CG.set.farA = Math.round(+e.target.value * 1.5); await cgSaveSet(); go('cdrsum'); }; $('#cgCh', B).onchange = async e => { CG.set.withH = +e.target.value; await cgSaveSet(); go('cdrsum'); }; $('#cgCa', B).onchange = async e => { CG.set.apart = e.target.checked; await cgSaveSet(); go('cdrsum'); };
  const cols = [{ label: 'Pair', get: r => r.A.short + ' & ' + r.B.short }, { label: 'Call / SMS', get: r => cgDT(r.c.t) + ' ' + (r.c.k === 'SMS' ? 'SMS' : 'call') }, { label: 'Direction', get: r => r.c.from.short + ' → ' + r.c.to.short }, { label: 'Duration', get: r => r.c.k === 'CALL' ? r.c.d + ' s' : '' }, { label: 'A was at', get: r => cpPlace(r.pa) }, { label: 'B was at', get: r => cpPlace(r.pb) }, { label: 'Apart', num: 1, get: r => r.d == null ? '' : r.d.toFixed(0) + ' km' }, { label: 'Met at', get: r => cgDT(r.ep.s) + ' to ' + cgT(r.ep.e) }, { label: 'Place', get: r => r.ep.loc }, { label: 'Basis', get: r => r.ep.basis }, { label: 'Together', get: r => r.ep.ov ? cgMin(r.ep.ov) : 'no overlap' }, { label: 'After', get: r => r.gap.toFixed(1) + ' h' + (r.more ? ' (+' + r.more + ' earlier contacts)' : '') }];
  $('#cgCt', B).innerHTML = simpleTable(cols, L0, { maxH: 600, click: 1, empty: 'No such pattern with the current settings.' }); bindRows($('#cgCt', B), L0, r => cgFocusMap([r.A.num, r.B.num], r.c.t, r.ep.e));
  $('#cgCx', B).onclick = () => exportTable('Call then met', cols, L0);
};

/* ============================ INCIDENT TIMELINE ============================ */
const cgBankHdr = o => { if (!cdaIsHdr(o)) return false; const d = SMSDB.look(o); return /bank|payment|upi|wallet|loan|card|finance/i.test(((d && d.cat) || '') + ' ' + cdaHdrCat(o)); };
const cgSrc = r => r.src ? [r.src.file, r.src.sheet && r.src.sheet !== 'Sheet1' ? r.src.sheet : '', r.src.page ? 'page ' + r.src.page : '', r.src.row ? 'row ' + r.src.row : ''].filter(Boolean).join(' · ') : '';
CDA_PLUS.incident = async function (B) {
  const subs = cgSubs(); if (!subs.length) return cgNoData(B); if (!SMSDB.d) await SMSDB.load(); if (S.view !== 'cdrsum') return; const I = CG.inc;
  if (!I.t) { const p = cgPer(); I.t = p && isFinite(p[0]) ? cgToLocal(p[0]) : ''; }
  B.innerHTML = `<div class="card cg-bar"><div class="row" style="flex-wrap:wrap;gap:10px"><label class="row small">Incident date and time <input type="datetime-local" id="cgIt" value="${esc(I.t)}"></label><label class="row small">Hours before and after <select id="cgIh">${[0.5, 1, 2, 3, 6, 12, 24].map(v => `<option ${+I.h === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label class="row small">Place or tower (optional) <input id="cgIp" value="${esc(I.place)}" placeholder="e.g. KAKKANAD or a cell ID" style="width:220px"></label><button class="btn-p btn-sm" id="cgIgo">Show</button><span class="grow"></span><button class="btn-sm" id="cgIx">⇩ Excel</button></div>
    <div class="small dim" style="margin-top:6px">Everything from all the uploaded CDRs around the incident time in one list: calls, SMS, bank SMS, towers. Type the place or tower of the incident to see which numbers were there.</div></div><div id="cgIB" style="margin-top:12px"></div>`;
  const run = () => { I.t = $('#cgIt', B).value; I.h = +$('#cgIh', B).value; I.place = $('#cgIp', B).value.trim(); const c = cgLocal(I.t); const box = $('#cgIB', B); if (c == null) { box.innerHTML = emptyState('Choose the incident date and time.'); return []; }
    const W = I.h * 36e5, pl = I.place.toUpperCase(); const ev = []; for (const s of subs) for (const r of s.recs) if (Math.abs(r.ts - c) <= W) ev.push({ s, r, at: !!pl && ((r.addr && String(r.addr).toUpperCase().includes(pl)) || (cdaCell(r) && cdaCell(r).toUpperCase() === pl)), bank: r.kind === 'SMS' && cgBankHdr(r.other) });
    ev.sort((a, b) => a.r.ts - b.r.ts); const atP = uniq(ev.filter(e => e.at).map(e => e.s.short));
    box.innerHTML = `<div class="grid g4" style="margin-bottom:12px">${kpi('Records in the window', nfmt(ev.length), cgDT(c - W) + ' to ' + cgDT(c + W))}${kpi('Numbers active', nfmt(uniq(ev.map(e => e.s.num)).length), 'of ' + subs.length)}${kpi('Bank / payment SMS', nfmt(ev.filter(e => e.bank).length), '', 'rgba(255,179,0,.35)')}${kpi('At the place', pl ? (atP.length ? atP.join(', ') : 'none') : '—', pl ? 'tower address / cell matching “' + I.place + '”' : 'type a place above', 'rgba(220,60,61,.35)')}</div>
      <div class="card"><div class="cg-tl">${ev.slice(0, 300).map(e => `<div style="--c:${e.s.color}"><b class="mono">${esc(cgT(e.r.ts))}</b> <span class="small dim">${esc(cgD(e.r.ts))} · ${e.r.ts < c ? esc(cgSpan(c - e.r.ts)) + ' before' : e.r.ts > c ? esc(cgSpan(e.r.ts - c)) + ' after' : 'at the time'}</span> · <b style="color:${e.s.color}">${esc(e.s.short)}</b> ${esc(cpAct(e.r).replace(/^(\w+) /, (m, a) => a.toLowerCase() + ' '))}${cpName(e.r.other) ? ' (' + esc(cpName(e.r.other)) + ')' : ''}${e.r.kind === 'CALL' ? ' · ' + (e.r.dur || 0) + ' s' : ''}${e.bank ? ' <span class="chip adm">bank / payment SMS</span>' : ''}${e.at ? ' <span class="chip" style="border-color:#dc3c3d;color:#ff8a8a">at the place</span>' : ''}<div class="small dim">${esc(cpPlace(e.r))}${cgSrc(e.r) ? ' · ' + esc(cgSrc(e.r)) : ''}</div></div>`).join('') || '<p class="small dim">No record in this window.</p>'}</div>${ev.length > 300 ? '<p class="small dim">Showing 300 — narrow the hours to see all, or use Excel.</p>' : ''}</div>`;
    return ev; };
  let ev = I.t ? run() : (($('#cgIB', B).innerHTML = emptyState('Choose the incident date and time and press Show.')), []);
  $('#cgIgo', B).onclick = () => { ev = run(); };
  $('#cgIx', B).onclick = () => exportTable('Incident timeline', [{ label: 'Date & time', get: e => fmtDT(e.r.ts) }, { label: 'Number', get: e => e.s.label }, { label: 'Activity', get: e => cpAct(e.r) }, { label: 'Name', get: e => cpName(e.r.other) }, { label: 'Duration (s)', get: e => e.r.kind === 'CALL' ? e.r.dur || 0 : '' }, { label: 'Tower / place', get: e => cpPlace(e.r) }, { label: 'Bank SMS', get: e => e.bank ? 'yes' : '' }, { label: 'At the place', get: e => e.at ? 'yes' : '' }, { label: 'Source', get: e => cgSrc(e.r) }], ev);
};

/* ============================ ROAMING ± HOURS (added to the roaming tab) ============================ */
const cgRoam0 = CDA_PLUS.roam;
CDA_PLUS.roam = function (B, X) {
  cgRoam0(B, X); const R = cpRoam(X); if (!R.eps.length) return; const Q = CG.roam; if (Q.i >= R.eps.length) Q.i = 0;
  B.insertAdjacentHTML('beforeend', `<div class="card" style="margin-top:14px"><h3 style="margin-top:0">Calls and SMS around a roaming period</h3><div class="row" style="flex-wrap:wrap;gap:10px"><select id="cgRe">${R.eps.map((e, i) => `<option value="${i}" ${i === Q.i ? 'selected' : ''}>${esc(e.t)} · ${esc(e.label)} · ${esc(cgDT(e.start))} to ${esc(cgDT(e.end))}</option>`).join('')}</select>
    <select id="cgRa"><option value="in" ${Q.at === 'in' ? 'selected' : ''}>around entering</option><option value="out" ${Q.at === 'out' ? 'selected' : ''}>around leaving</option><option value="all" ${Q.at === 'all' ? 'selected' : ''}>the whole stay</option></select><label class="row small"><select id="cgRh">${[1, 2, 3, 5, 6, 12, 24].map(v => `<option ${+Q.h === v ? 'selected' : ''}>${v}</option>`).join('')}</select> hours before and after</label><button class="btn-sm" id="cgRex">⇩ Excel</button></div><div id="cgRet" style="margin-top:10px"></div></div>`);
  const draw = () => { const e = R.eps[Q.i]; const H = Q.h * 36e5; const ref = Q.at === 'out' ? e.end : e.start; const a = Q.at === 'all' ? e.start - H : ref - H, b = Q.at === 'all' ? e.end + H : ref + H;
    const L0 = X.rows.filter(r => r.target === e.t && r.ts >= a && r.ts <= b).sort((x, y) => x.ts - y.ts);
    const cols = [{ label: 'When', get: r => Q.at === 'all' && r.ts >= e.start && r.ts <= e.end ? 'During' : r.ts < ref ? '-' + cgSpan(ref - r.ts) : '+' + cgSpan(r.ts - ref) }, { label: 'Date & time', get: r => fmtDT(r.ts) }, { label: 'Activity', get: r => cpAct(r) }, { label: 'Name', get: r => cpName(r.other) }, { label: 'Duration (s)', num: 1, get: r => r.kind === 'CALL' ? r.dur || 0 : '' }, { label: 'Roaming', get: r => r.roam || '' }, { label: 'Tower / place', get: r => cpPlace(r) }];
    $('#cgRet', B).innerHTML = simpleTable(cols, L0, { maxH: 420, empty: 'No call or SMS in this time.' }); $('#cgRex', B).onclick = () => exportTable('Around roaming', cols, L0); bindNumsIn($('#cgRet', B)); };
  $('#cgRe', B).onchange = e => { Q.i = +e.target.value; draw(); }; $('#cgRa', B).onchange = e => { Q.at = e.target.value; draw(); }; $('#cgRh', B).onchange = e => { Q.h = +e.target.value; draw(); }; draw();
};
const bindNumsIn = host => $$('[data-num]', host).forEach(x => x.onclick = e => { e.preventDefault(); openNumber(x.dataset.num); });

/* ============================ CRIME PERIOD BAR (top of the CDR Analyzer) ============================ */
function cgPerBar(c) {
  const cdr = c.telecom.cdr; let a = Infinity, b = -Infinity; for (const r of cdr) { if (r.ts < a) a = r.ts; if (r.ts > b) b = r.ts; } const P = CG.per;
  return `<div class="card cg-per ${P.on ? 'on' : ''}"><div class="row" style="flex-wrap:wrap;gap:8px"><b>Crime period</b><input type="datetime-local" id="cgPf" value="${esc(P.f)}"><span class="small dim">to</span><input type="datetime-local" id="cgPt" value="${esc(P.t)}">
    <button class="btn-sm ${P.on ? 'on' : 'btn-p'}" id="cgPon">${P.on ? '✓ Applied' : 'Apply to all tabs'}</button><button class="btn-sm" id="cgPoff" ${P.on ? '' : 'disabled'}>Show all dates</button>
    <span class="small">${[7, 30, 90].map(d => `<a href="#" data-pq="${d}" style="margin-left:6px">Last ${d} days</a>`).join('')}</span><span class="grow"></span>
    <span class="small ${P.on ? '' : 'dim'}">${P.on ? `<b style="color:var(--amber)">Only ${esc(P.f ? P.f.replace('T', ' ') : 'the start')} to ${esc(P.t ? P.t.replace('T', ' ') : 'the end')} is analysed</b> · ` : ''}${isFinite(a) ? 'CDRs cover ' + esc(cgD(a)) + ' to ' + esc(cgD(b)) : ''}</span></div></div>`;
}
function cgPerBind(el) {
  const P = CG.per; const f = $('#cgPf', el), t = $('#cgPt', el); if (!f) return; const apply = on => { P.f = f.value; P.t = t.value; P.on = on && !!(P.f || P.t); CG.cache = null; CDA.cache = null; go('cdrsum'); };
  $('#cgPon', el).onclick = () => { if (!f.value && !t.value) return toast('Choose the start and / or end of the crime period first.', 'warn'); apply(true); }; $('#cgPoff', el).onclick = () => apply(false);
  f.onchange = () => { if (P.on) apply(true); }; t.onchange = () => { if (P.on) apply(true); };
  $$('[data-pq]', el).forEach(x => x.onclick = e => { e.preventDefault(); let b = -Infinity; for (const r of S.cur.telecom.cdr) if (r.ts > b) b = r.ts; if (!isFinite(b)) return; const d0 = new Date(b); const end = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), d0.getUTCDate(), 23, 59); f.value = cgToLocal(end - (+x.dataset.pq) * 864e5 + 6e4); t.value = cgToLocal(end); apply(true); });
}
