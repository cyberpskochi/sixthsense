/* ============================ CDR ANALYZER — v2 additions ============================
   Brings the capabilities of the SIXTH SENSE CDR Link Analyzer (desktop suite) into the online tool:
   silent gaps (phone off / not used) with the place before and after, roaming and other-state
   numbers, SMS headers and service numbers (TRAI header list), call forwarding, short and long
   calls, day journey, call chains (relay through the target, bridges between targets), link
   analysis between many CDRs, handset model from the TAC database (dual-SIM aware), and a CDR
   analysis report in Malayalam, English or both (Word / print).
   Wording rule: cell-site correlation only — never an exact location, never proof by itself.     */
const TACDB = {
  T: null, I: null, S: null, v: '', p: null, err: '',
  load() { if (this.T || this.p) return this.p; this.p = (async () => { try { const r = await fetch(CONFIG.TAC_DB_URL, { cache: 'default', credentials: 'omit' }); if (!r.ok) throw new Error('TAC database not found (' + r.status + ')');
      const j = JSON.parse(await gunzip(new Uint8Array(await r.arrayBuffer()))); const parts = j.t.split(','); const T = new Int32Array(parts.length), I = new Int32Array(parts.length); let p = 0;
      for (let k = 0; k < parts.length; k++) { const c = parts[k].indexOf(':'); p += parseInt(parts[k].slice(0, c), 16); T[k] = p; I[k] = parseInt(parts[k].slice(c + 1), 16); }
      this.T = T; this.I = I; this.S = j.s; this.v = j.v; CDA.cache = null; } catch (e) { this.err = e.message; this.p = null; console.warn('TAC DB', e); } })(); return this.p; },
  find(tac) { if (!this.T) return null; const t = +tac; let lo = 0, hi = this.T.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (this.T[m] === t) { const s = this.S[this.I[m]]; const i = s.indexOf(','); return { model: (i > 0 ? s.slice(0, i) : s).trim(), detail: i > 0 ? s.slice(i + 1).trim() : '' }; } if (this.T[m] < t) lo = m + 1; else hi = m - 1; } return null; },
  model(tac) { const u = CDA.tac && CDA.tac.get(String(tac)); if (u) return u; const f = this.find(tac); return f ? f.model : ''; },
  kind(m) { m = String(m || ''); return !m ? '' : /watch/i.test(m) ? 'Smart watch' : /\b(tab|ipad|pad|tablet)\b/i.test(m) ? 'Tablet' : /modem|module|router|dongle|quectel|simcom|telit|m2m|iot|data card|hotspot|wingle|jiofi|wifi/i.test(m) ? 'Data device / modem' : 'Phone'; }
};
const SMSDB = {
  d: null, p: null,
  load() { if (this.d || this.p) return this.p; this.p = (async () => { try { const r = await fetch(CONFIG.SMSHDR_URL, { cache: 'default', credentials: 'omit' }); if (!r.ok) throw new Error(r.status); this.d = JSON.parse(await gunzip(new Uint8Array(await r.arrayBuffer()))); CDA.cache = null; } catch (e) { this.p = null; console.warn('SMS header list', e); } })(); return this.p; },
  look(h) { const d = this.d; if (!d) return null; const k = String(h || '').toUpperCase().replace(/^[A-Z]{2}-/, '').replace(/-[A-Z]$/, '').replace(/[^A-Z0-9]/g, ''); const i = d.h[k] ?? d.h[k.slice(0, 6)]; if (i == null) return null; const e = d.ents[i]; return e ? { name: e[0], cat: d.cats[e[1]] || '' } : null; }
};
/* ---------- helpers ---------- */
const cpHav = (a, b, c, d) => { const R = 6371, r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const cpPlace = r => r.addr || (cdaCell(r) ? 'Cell ' + cdaCell(r) : 'place not in CDR');
const cpHrs = ms => { const h = Math.floor(ms / 36e5), m = Math.round(ms % 36e5 / 6e4); return h ? h + ' h ' + (m ? m + ' m' : '') : m + ' m'; };
const cpAct = r => (r.kind === 'SMS' ? 'SMS ' : r.kind === 'DATA' ? 'Data ' : 'Call ') + (r.dir === 'IN' ? 'from ' : r.dir === 'OUT' ? 'to ' : 'with ') + (r.other || '—');
function cpNightMs(st, en) { let ms = 0; const d0 = new Date(st); let d = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), d0.getUTCDate()) - 864e5; const a = CDA.nStart, b = CDA.nEnd;
  const spans = a > b ? [[0, b], [a, 24]] : [[a, b]]; for (; d < en; d += 864e5) for (const [h1, h2] of spans) { const x = Math.max(st, d + h1 * 36e5), y = Math.min(en, d + h2 * 36e5); if (y > x) ms += y - x; } return ms; }
function cpTelType(x) { x = String(x || ''); if (/^[6-9]\d{9}$/.test(x)) return 'Mobile'; if (/^(1800|1860|1900)\d+$/.test(x)) return 'Toll-free / customer care'; if (/^140\d+$/.test(x)) return 'Telemarketing (140 series)'; if (/^0\d{10}$/.test(x) || /^[1-5]\d{9}$/.test(x)) return 'Landline'; if (/^\d{3,7}$/.test(x)) return 'Short code / service'; if (/^\d{8,}$/.test(x)) return 'Other number'; return /[A-Z]/i.test(x) ? 'SMS header' : 'Other'; }
const CP_ST = [['Kerala', /^(ker|kl|kerala)\b|kerala/i], ['Tamil Nadu', /^(tn|tam|chennai|chn)\b|tamil|chennai/i], ['Karnataka', /^(kar|kn|ka|ktk)\b|karnataka|bangalore|bengaluru/i], ['Andhra Pradesh / Telangana', /^(ap|and|ape|apw|ts|tel)\b|andhra|telangana|hyderabad/i], ['Maharashtra & Goa', /^(mh|mah|maha)\b|maharashtra|goa|pune|nagpur/i], ['Mumbai', /^(mum|mb|bom)\b|mumbai/i], ['Delhi', /^(del|dl|ncr)\b|delhi|noida|gurgaon|gurugram/i], ['Gujarat', /^(guj|gj)\b|gujarat|ahmedabad|surat/i], ['Rajasthan', /^(raj|rj)\b|rajasthan|jaipur/i], ['Punjab', /^(pun|pb)\b|punjab|chandigarh/i], ['Haryana', /^(har|hr)\b|haryana/i], ['Uttar Pradesh (East)', /^(upe|up\s*e)\b|uttar pradesh.*east|up east|lucknow|varanasi/i], ['Uttar Pradesh (West)', /^(upw|up\s*w)\b|uttar pradesh.*west|up west|uttarakhand/i], ['Uttar Pradesh', /^up\b|uttar pradesh/i], ['Bihar & Jharkhand', /^(bih|br|bh|jh)\b|bihar|jharkhand|patna|ranchi/i], ['Kolkata', /^(kol|kk|cal)\b|kolkata|calcutta/i], ['West Bengal', /^(wb|wbg)\b|west bengal|bengal/i], ['Odisha', /^(ori|or|od)\b|orissa|odisha/i], ['Assam', /^(asm|as|ass)\b|assam|guwahati/i], ['North East', /^(ne|nes)\b|north east|manipur|meghalaya|mizoram|nagaland|tripura|arunachal/i], ['Madhya Pradesh & Chhattisgarh', /^(mp|mpc|cg)\b|madhya|chhattisgarh|bhopal|indore/i], ['Himachal Pradesh', /^(hp|him)\b|himachal/i], ['Jammu & Kashmir', /^(jk|jnk|j&k)\b|jammu|kashmir/i]];
const CP_LRN = { 3093: 'Kerala', 3003: 'Kerala', 3579: 'Kerala', 2491: 'Kerala', 3002: 'Karnataka', 3092: 'Karnataka', 4121: 'Karnataka', 3020: 'Tamil Nadu', 3100: 'Tamil Nadu', 3025: 'Rajasthan', 4103: 'Rajasthan', 2727: 'Delhi', 3103: 'Delhi', 4108: 'Delhi', 4125: 'Assam', 4126: 'Bihar & Jharkhand', 3104: 'Kolkata', 3097: 'Odisha', 2493: 'Madhya Pradesh & Chhattisgarh' };
const CP_KDIST = /\b(kerala|ernakulam|kochi|cochin|thiruvananthapuram|trivandrum|kollam|quilon|pathanamthitta|alappuzha|alleppey|kottayam|idukki|thrissur|trichur|palakkad|palghat|malappuram|kozhikode|calicut|wayanad|kannur|cannanore|kasaragod|aluva|perumbavoor|muvattupuzha|angamaly|kakkanad|thodupuzha)\b/i;
function cpStateOf(v) { v = String(v || '').trim(); if (!v || /^-+$/.test(v) || /unknown|^na$/i.test(v)) return ''; if (CP_KDIST.test(v)) return 'Kerala'; for (const [n, re] of CP_ST) if (re.test(v)) return n; return ''; }
function cpNumState(num, r) { // state / circle of the other party: CDR column → LRN → subscriber details
  if (r && r.bcirc) { const s = cpStateOf(String(r.bcirc).split(/mobile-/i).pop()); if (s) return { st: s, src: 'CDR (B-party circle)' }; }
  if (r && r.lrn) { const k = String(r.lrn).replace(/\D/g, '').slice(0, 4); if (CP_LRN[k]) return { st: CP_LRN[k], src: 'LRN ' + k }; }
  const sd = typeof CELLDB !== 'undefined' ? CELLDB.getSdr(num) : null; if (sd) { const s = cpStateOf(sd.circle) || cpStateOf(String(sd.address || '').split(',').slice(-3).join(' ')); if (s) return { st: s, src: 'SDR' }; }
  return null; }
function cpName(n) { const m = (S.cur.telecom.meta || {})[n] || {}; const sd = typeof CELLDB !== 'undefined' ? CELLDB.getSdr(n) : null; const i = IX.numInfo.get(n); return m.name || (sd && sd.name) || (i && i.links[0] && (i.links[0].label || i.links[0].role)) || ''; }
const cpTargets = X => uniq(X.rows.map(r => r.target));

/* ---------- 1. silent gaps ---------- */
function cpGapsFor(rows, H) { const l = rows.slice().sort((a, b) => a.ts - b.ts); const out = [];
  for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], d = b.ts - a.ts; if (d < H) continue; const nt = cpNightMs(a.ts, b.ts), pn = nt / d; let mv = 'Not known';
    if (a.lat != null && b.lat != null) { const k = cpHav(a.lat, a.lon, b.lat, b.lon); mv = k < 1 ? 'Same area' : k.toFixed(1) + ' km away'; } else if (cdaCell(a) && cdaCell(a) === cdaCell(b)) mv = 'Same cell ID'; else if (a.addr && a.addr === b.addr) mv = 'Same place';
    out.push({ t: a.target, a, b, d, st: a.ts, en: b.ts, nt, kind: pn >= .9 ? 'Night' : pn <= .05 ? 'Day' : 'Day and night', mv }); }
  return out; }
function cpGaps(X) { return cdaMemo(X, 'gaps' + CDA.gapH + '|' + CDA.nStart, () => { const H = CDA.gapH * 36e5; const all = []; const byT = groupBy(S.cur.telecom.cdr, r => r.target);
  const G = new Map(); for (const [t, rows] of byT) G.set(t, cpGapsFor(rows, H)); const mine = new Set(cpTargets(X));
  for (const [t, gs] of G) if (mine.has(t)) for (const g of gs) { g.also = []; for (const [t2, g2] of G) { if (t2 === t) continue; if (g2.some(h => Math.min(g.en, h.en) - Math.max(g.st, h.st) >= .5 * Math.min(g.d, h.d))) g.also.push(t2); } all.push(g); }
  return all.sort((a, b) => a.st - b.st); }); }
/* ---------- 2. roaming and states ---------- */
function cpRoam(X) { return cdaMemo(X, 'roam', () => {
  const eps = []; const roamSum = new Map();
  for (const [t, rows0] of groupBy(X.rows, r => r.target)) { const rows = rows0.slice().sort((a, b) => a.ts - b.ts); const R = rows.filter(r => r.roam && !/^(-|na|no|n|home)$/i.test(String(r.roam).trim())); if (!R.length) continue;
    const c = countBy(R, r => String(r.roam).trim().toUpperCase()); const top = Array.from(c).sort((a, b) => b[1] - a[1])[0]; const home = top && top[1] > R.length * .5 && R.length > rows.length * .5 ? top[0] : '';
    let cur = null; for (const r of rows) { const v = r.roam ? String(r.roam).trim().toUpperCase() : ''; const rm = v && v !== home && !/^(-|NA|NO|N|HOME)$/.test(v);
      if (rm && cur && cur.v === v) { cur.end = r.ts; cur.n++; cur.lastPlace = cpPlace(r); continue; } if (cur) { eps.push(cur); cur = null; } if (rm) cur = { t, v, label: String(r.roam).trim(), st: cpStateOf(r.roam), start: r.ts, end: r.ts, n: 1, home, firstPlace: cpPlace(r), lastPlace: cpPlace(r) }; }
    if (cur) eps.push(cur); }
  for (const e of eps) { const k = e.st || e.label; let x = roamSum.get(k); if (!x) { x = { k, n: 0, eps: 0, first: e.start, last: e.end, nums: new Set() }; roamSum.set(k, x); } x.n += e.n; x.eps++; x.first = Math.min(x.first, e.start); x.last = Math.max(x.last, e.end); x.nums.add(e.t); }
  const nums = new Map(); for (const r of X.rows) { if (!isMobile(r.other || '')) continue; let x = nums.get(r.other); if (!x) { x = { num: r.other, n: 0, calls: 0, sms: 0, first: r.ts, last: r.ts, st: null, targets: new Set() }; nums.set(r.other, x); } x.n++; if (r.kind === 'SMS') x.sms++; else if (r.kind !== 'DATA') x.calls++; x.first = Math.min(x.first, r.ts); x.last = Math.max(x.last, r.ts); x.targets.add(r.target); if (!x.st) x.st = cpNumState(r.other, r); }
  const known = Array.from(nums.values()).filter(x => x.st); const other = known.filter(x => x.st.st !== 'Kerala').sort((a, b) => b.n - a.n);
  const byState = Array.from(groupBy(known, x => x.st.st)).map(([st, l]) => ({ st, nums: l.length, n: sum(l, x => x.n) })).sort((a, b) => b.nums - a.nums);
  return { eps: eps.sort((a, b) => a.start - b.start), roamSum: Array.from(roamSum.values()).sort((a, b) => b.n - a.n), other, byState, unknown: nums.size - known.length, total: nums.size }; }); }
/* ---------- 3. headers, service numbers, forwarding ---------- */
function cpSvc(X) { return cdaMemo(X, 'svc' + (SMSDB.d ? 1 : 0), () => {
  const m = new Map(); for (const r of X.rows) { const o = r.other; if (!o || r.kind === 'DATA') continue; const ty = cpTelType(o); if (ty === 'Mobile') continue; let x = m.get(o); if (!x) { const db = ty === 'SMS header' ? SMSDB.look(o) : null; x = { num: o, ty, name: db ? db.name : '', cat: db ? db.cat : ty === 'SMS header' ? cdaHdrCat(o) : ty, sms: 0, calls: 0, first: r.ts, last: r.ts, targets: new Set() }; m.set(o, x); } if (r.kind === 'SMS') x.sms++; else x.calls++; x.first = Math.min(x.first, r.ts); x.last = Math.max(x.last, r.ts); x.targets.add(r.target); }
  const L = Array.from(m.values()).sort((a, b) => (b.sms + b.calls) - (a.sms + a.calls)); const cats = Array.from(groupBy(L, x => x.cat || 'Other')).map(([c, l]) => ({ c, n: l.length, ev: sum(l, x => x.sms + x.calls) })).sort((a, b) => b.n - a.n);
  const fw = new Map(); for (const r of X.rows) { const f = r.fwd || (/FORWARD|DIVERT|REDIRECT|\bCF[UBN]?\b/i.test(r.ct || '') ? r.other : ''); if (!f) continue; let x = fw.get(f); if (!x) { x = { num: f, n: 0, first: r.ts, last: r.ts, targets: new Set() }; fw.set(f, x); } x.n++; x.first = Math.min(x.first, r.ts); x.last = Math.max(x.last, r.ts); x.targets.add(r.target); }
  return { L, cats, fwd: Array.from(fw.values()).sort((a, b) => b.n - a.n) }; }); }
/* ---------- 4. short and long calls ---------- */
function cpCalls(X) { return cdaMemo(X, 'calls' + CDA.shortS, () => { const calls = X.calls.filter(r => r.dur > 0 || r.dir); const sh = new Map();
  for (const r of calls) { if (!(r.dur <= CDA.shortS) || !r.other) continue; let x = sh.get(r.other); if (!x) { x = { num: r.other, n: 0, inn: 0, out: 0, zero: 0, first: r.ts, last: r.ts }; sh.set(r.other, x); } x.n++; if (r.dir === 'IN') x.inn++; else if (r.dir === 'OUT') x.out++; if (!r.dur) x.zero++; x.first = Math.min(x.first, r.ts); x.last = Math.max(x.last, r.ts); }
  const longest = calls.filter(r => r.dur > 0).sort((a, b) => b.dur - a.dur).slice(0, 60); return { short: Array.from(sh.values()).filter(x => x.n >= 2).sort((a, b) => b.n - a.n), longest, shortN: sum(Array.from(sh.values()), x => x.n) }; }); }
/* ---------- 5. journey of one day ---------- */
function cpDays(X) { return cdaMemo(X, 'jdays', () => Array.from(countBy(X.rows, r => dayKey(r.ts))).sort((a, b) => a[0] < b[0] ? -1 : 1)); }
function cpJourney(X, day, target) { const rows = X.rows.filter(r => dayKey(r.ts) === day && (!target || r.target === target)).sort((a, b) => a.ts - b.ts); const stays = [];
  for (const r of rows) { const k = cdaCell(r) || r.addr || ''; if (!k) continue; const l = stays[stays.length - 1]; if (l && l.k === k) { l.to = r.ts; l.n++; continue; } stays.push({ k, place: cpPlace(r), cell: cdaCell(r), from: r.ts, to: r.ts, n: 1, lat: r.lat, lon: r.lon }); }
  let km = 0; for (let i = 1; i < stays.length; i++) { const a = stays[i - 1], b = stays[i]; if (a.lat != null && b.lat != null) { b.km = cpHav(a.lat, a.lon, b.lat, b.lon); km += b.km; } }
  return { rows, stays, km }; }
function cpJourneySvg(stays) {
  const P = stays.map((s0, i) => Object.assign({ n0: i + 1 }, s0)).filter(p => p.lat != null && p.lon != null); if (P.length < 2) return '';
  const U = new Map(); for (const p of P) { const k = p.lat.toFixed(4) + ',' + p.lon.toFixed(4); let u = U.get(k); if (!u) { u = { lat: p.lat, lon: p.lon, place: p.place, stops: [] }; U.set(k, u); } u.stops.push(p); }
  const L = Array.from(U.values()); if (L.length < 2) return '';
  const W = 900, H = 400, pad = 56; const ml = L.reduce((a, u) => a + u.lat, 0) / L.length, kx = Math.cos(ml * Math.PI / 180);
  const xs = L.map(u => u.lon * kx), ys = L.map(u => u.lat); const cx = (minOf(xs) + maxOf(xs)) / 2, cy = (minOf(ys) + maxOf(ys)) / 2;
  const span = Math.max(maxOf(xs) - minOf(xs), (maxOf(ys) - minOf(ys)) * (W - 2 * pad) / (H - 2 * pad), .01); const k = (W - 2 * pad) / span;
  const X = u => W / 2 + (u.lon * kx - cx) * k, Y = u => H / 2 - (u.lat - cy) * k; const pos = new Map(L.map(u => [u, [X(u), Y(u)]]));
  const order = P.map(p => U.get(p.lat.toFixed(4) + ',' + p.lon.toFixed(4))); const seg = []; for (let i = 1; i < order.length; i++) if (order[i] !== order[i - 1]) seg.push([pos.get(order[i - 1]), pos.get(order[i])]);
  const first = order[0], last = order[order.length - 1]; const cut = (t, n) => { t = String(t || ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
  return `<svg viewBox="0 0 ${W} ${H}" class="cp-jsvg" role="img" aria-label="Route sketch"><defs><marker id="cpAr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#00e5ff"/></marker></defs>
    <rect x="0" y="0" width="${W}" height="${H}" rx="14" fill="rgba(0,229,255,.03)" stroke="rgba(0,229,255,.18)"/>
    ${seg.map(([a, b]) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#00e5ff" stroke-width="2" stroke-dasharray="6 5" opacity=".7" marker-end="url(#cpAr)"/>`).join('')}
    ${L.map(u => { const [x, y] = pos.get(u); const c = u === first ? '#00ff9d' : u === last ? '#ff4d5e' : '#ffb300'; const right = x < W - 260; const nums = u.stops.map(s0 => s0.n0).join(', ');
      return `<g><circle cx="${x}" cy="${y}" r="9" fill="${c}" stroke="#020912" stroke-width="2"/><text x="${right ? x + 14 : x - 14}" y="${y - 4}" text-anchor="${right ? 'start' : 'end'}" fill="#dff6ff" font-size="13" font-weight="700" font-family="Rajdhani,sans-serif">${esc(cut(u.place, 38))}</text><text x="${right ? x + 14 : x - 14}" y="${y + 12}" text-anchor="${right ? 'start' : 'end'}" fill="#8fb3c9" font-size="11.5" font-family="Rajdhani,sans-serif">stop ${esc(cut(nums, 30))} · ${esc(fmtTime(u.stops[0].from).slice(0, 5))}${u.stops.length > 1 ? ' …' : ''}</text></g>`; }).join('')}
    <text x="14" y="${H - 12}" fill="#8fb3c9" font-size="11">Sketch from cell-site positions (not a road map) · green = first place of the day · red = last · numbers = order in the table below</text></svg>`; }
/* ---------- 6. call chains ---------- */
function cpChains(X) { return cdaMemo(X, 'chains' + CDA.chainW, () => { const W = CDA.chainW * 6e4; const relay = new Map(); let relayN = 0;
  for (const [t, rows0] of groupBy(X.rows.filter(r => r.kind !== 'DATA' && r.other && !cdaIsHdr(r.other)), r => r.target)) { const rows = rows0.slice().sort((a, b) => a.ts - b.ts);
    for (let i = 0; i < rows.length; i++) { const a = rows[i]; if (a.dir !== 'IN') continue; for (let j = i + 1; j < rows.length && rows[j].ts - a.ts <= W; j++) { const b = rows[j]; if (b.dir !== 'OUT' || b.other === a.other) continue; const k = t + '|' + a.other + '>' + b.other; let x = relay.get(k); if (!x) { x = { t, from: a.other, to: b.other, n: 0, gaps: [], first: a.ts, last: a.ts }; relay.set(k, x); } x.n++; relayN++; x.gaps.push((b.ts - a.ts) / 6e4); x.last = a.ts; break; } } }
  const bridges = []; const tg = uniq(S.cur.telecom.cdr.map(r => r.target)); const mine = new Set(cpTargets(X));
  if (tg.length > 1) { const byO = groupBy(S.cur.telecom.cdr.filter(r => r.other && r.kind !== 'DATA' && !cdaIsHdr(r.other) && !tg.includes(r.other)), r => r.other);
    for (const [o, rows0] of byO) { const ts = uniq(rows0.map(r => r.target)); if (ts.length < 2) continue; const rows = rows0.slice().sort((a, b) => a.ts - b.ts);
      for (let i = 0; i < rows.length && bridges.length < 2000; i++) { const a = rows[i]; if (!mine.has(a.target)) continue; for (let j = i + 1; j < rows.length && rows[j].ts - a.ts <= W; j++) { const b = rows[j]; if (b.target === a.target) continue; bridges.push({ x: o, A: a.target, B: b.target, a, b, gap: (b.ts - a.ts) / 6e4 }); break; } } } }
  return { relay: Array.from(relay.values()).sort((a, b) => b.n - a.n), relayN, bridges: bridges.sort((a, b) => a.a.ts - b.a.ts) }; }); }
/* ---------- 7. handsets (dual SIM aware) ---------- */
function cpHandsets(X) { return cdaMemo(X, 'hs' + (TACDB.T ? 1 : 0), () => { const I = cdaImei(X); const ims = I.imeis.map(x => x.k); const grp = new Map(); let g = 0;
  for (const a of ims) { if (grp.has(a)) continue; grp.set(a, ++g); for (const b of ims) if (!grp.has(b) && a.slice(0, 8) === b.slice(0, 8) && Math.abs(+a.slice(8) - +b.slice(8)) <= 10) grp.set(b, g); }
  const phones = Array.from(groupBy(I.imeis, x => grp.get(x.k)).values()).map(l => ({ imeis: l, model: TACDB.model(l[0].tac) || l[0].model || '', n: sum(l, x => x.n), first: minOf(l.map(x => x.first)), last: maxOf(l.map(x => x.last)), dual: l.length > 1 })).sort((a, b) => a.first - b.first);
  return { phones, imsis: I.imsis, chg: I.chg }; }); }

/* ---------- tab bar (grouped) ---------- */
const CDA_GROUPS = [ // v2.2: seven sections, as in the desktop CDR Link Analyzer
  ['Overview', [['find', 'Key findings'], ['summary', 'Call summary'], ['days', 'Date-wise']]],
  ['Number profile', [['contacts', 'Contacts'], ['imei', 'IMEI & phones'], ['pd', 'Compare periods'], ['gaps', 'Silent gaps'], ['calls', 'Short & long calls']]],
  ['Places & travel', [['map', 'Map'], ['journey', 'Journey map'], ['routes', 'Common routes'], ['stay', 'Stay & night stay'], ['loc', 'Day / night location'], ['roam', 'Roaming & states'], ['same', 'Same place'], ['ctm', 'Call then met'], ['incident', 'Incident timeline']]],
  ['Links', [['links', 'Links between numbers'], ['graph', 'Link graph'], ['tgap', 'Time gap A-B-C'], ['chains', 'Call chains & delay'], ['comb', 'All CDRs combined']]],
  ['Patterns', [['bank', 'Bank SMS + calls'], ['sms', 'SMS analysis'], ['svc', 'Headers & services']]],
  ['Data', [['log', 'Search & filter'], ['missing', 'Missing towers & SDR'], ['set', 'Settings']]],
  ['Report', [['report', 'CDR report']]]];
function cdaTabsHtml() { const cur = (CDA_GROUPS.flatMap(g => g[1]).find(t => t[0] === CDA.tab) || [])[1] || '';
  return `<div class="cp-tabs">${CDA_GROUPS.map(([g, l]) => `<div class="cp-tg"><div class="cp-th">${esc(g)}</div><div class="cp-tb">${l.map(([k, t]) => `<button data-tab="${k}" class="${CDA.tab === k ? 'on' : ''}">${esc(t)}</button>`).join('')}</div></div>`).join('')}</div>` +
    // phones: the 33 tab buttons take three screens, so they become one list; the chosen tab opens right below it
    `<div class="cp-tsel" id="cdaTsel"><label for="cdaTs">Analysis</label><select id="cdaTs" aria-label="Choose the analysis">${CDA_GROUPS.map(([g, l]) => `<optgroup label="${esc(g)}">${l.map(([k, t]) => `<option value="${k}" ${CDA.tab === k ? 'selected' : ''}>${esc(t)}</option>`).join('')}</optgroup>`).join('')}</select><span class="cp-tcur">${esc(cur)}</span></div>`; }
function cdaTabsBind(el) {
  $$('[data-tab]', el).forEach(b => b.onclick = () => { CDA.tab = b.dataset.tab; CDA.jump = true; go('cdrsum'); });
  const s = $('#cdaTs', el); if (s) s.onchange = () => { CDA.tab = s.value; CDA.jump = true; go('cdrsum'); };
  if (CDA.jump) { CDA.jump = false; CDA.jumpUntil = Date.now() + 1800; cdaJump(el); }
}
/* phones: bring the chosen analysis to the top of the screen (again once its map / table has been drawn) */
function cdaJump(el) {
  if (!(CDA.jumpUntil > Date.now()) || !matchMedia('(max-width:760px)').matches) return;
  const t = $('#cdaTsel', el); if (!t || !t.offsetParent) return; const top = $('.top');
  window.scrollTo(0, Math.max(0, t.getBoundingClientRect().top + window.scrollY - (top ? top.getBoundingClientRect().height : 0) - 6));
}
Object.assign(CDA, { gapH: 4, shortS: 10, chainW: 10, jDay: '', jT: '', lang: 'both', rep: null });
const cpCols = { num: (l, k = 'num') => ({ label: l, html: x => `<a href="#" data-num="${esc(x[k])}" class="mono">${esc(x[k])}</a>`, x: x => x[k] }) };
const cpExpBtn = id => `<button class="btn-sm" id="${id}">⇩ Excel</button>`;

/* ---------- tab renderers ---------- */
const CDA_PLUS = {
  gaps(B, X) {
    const L = cpGaps(X); const multi = cpTargets(X).length > 1 || uniq(S.cur.telecom.cdr.map(r => r.target)).length > 1;
    const cols = [{ label: 'Number', get: g => g.t + (cpName(g.t) ? ' · ' + cpName(g.t) : '') }, { label: 'Silent from', get: g => fmtDT(g.st) }, { label: 'Silent till', get: g => fmtDT(g.en) }, { label: 'Duration', get: g => cpHrs(g.d), x: g => Math.round(g.d / 6e4) + ' min' }, { label: 'Day / night', get: g => g.kind + (g.nt && g.kind !== 'Night' ? ' (' + cpHrs(g.nt) + ' night)' : '') },
      { label: 'Last activity before', get: g => cpAct(g.a) }, { label: 'Place before', get: g => cpPlace(g.a) }, { label: 'First activity after', get: g => cpAct(g.b) }, { label: 'Place after', get: g => cpPlace(g.b) }, { label: 'Movement while silent', get: g => g.mv }].concat(multi ? [{ label: 'Also silent (other CDRs)', get: g => g.also.join(', ') || '—' }] : []);
    const longest = L.slice().sort((a, b) => b.d - a.d)[0];
    B.innerHTML = `<div class="card"><div class="row sb" style="flex-wrap:wrap"><div class="row"><b>Silent gaps of</b><select id="cpGh">${[2, 3, 4, 6, 8, 12, 24].map(h => `<option ${CDA.gapH === h ? 'selected' : ''} value="${h}">${h} hours</option>`).join('')}</select><b>or more</b><span class="small dim">${nfmt(L.length)} gap(s)${longest ? ' · longest ' + cpHrs(longest.d) + ' on ' + fmtDate(longest.st) : ''}</span></div>${cpExpBtn('cpGx')}</div>
      <p class="small dim" style="margin:8px 0 12px">No call, SMS or data record for the period. The phone may have been switched off, out of coverage, or simply not used — check with the place before and after.${multi ? ' “Also silent” shows other CDRs of this case that were silent at the same time.' : ''}</p><div id="cpGt"></div></div>`;
    $('#cpGt', B).innerHTML = simpleTable(cols, L, { maxH: 560, empty: 'No silent period of ' + CDA.gapH + ' hours or more.' });
    $('#cpGh', B).onchange = e => { CDA.gapH = +e.target.value; go('cdrsum'); }; $('#cpGx', B).onclick = () => exportTable('Silent gaps', cols, L);
  },
  roam(B, X) {
    const R = cpRoam(X);
    const eCols = [{ label: 'Number', get: e => e.t }, { label: 'Roaming in', get: e => e.label + (e.st && e.st.toUpperCase() !== e.label.toUpperCase() ? ' (' + e.st + ')' : '') }, { label: 'From', get: e => fmtDT(e.start) }, { label: 'Till', get: e => fmtDT(e.end) }, { label: 'Duration', get: e => cpHrs(e.end - e.start) }, { label: 'Records', num: 1, get: e => e.n }, { label: 'First place', get: e => e.firstPlace }, { label: 'Last place', get: e => e.lastPlace }];
    const oCols = [cpCols.num('Number'), { label: 'Name', get: x => cpName(x.num) }, { label: 'State / circle', get: x => x.st.st }, { label: 'Found from', get: x => x.st.src }, { label: 'Calls', num: 1, get: x => x.calls }, { label: 'SMS', num: 1, get: x => x.sms }, { label: 'First', get: x => fmtDate(x.first) }, { label: 'Last', get: x => fmtDate(x.last) }];
    B.innerHTML = `<div class="grid g2"><div class="card"><div class="row sb"><h3 style="margin:0">Roaming — outside the home circle</h3>${cpExpBtn('cpRx')}</div><div class="small dim" style="margin:6px 0 10px">From the roaming column of the CDR. ${R.eps.length ? nfmt(R.eps.length) + ' period(s) away from home.' : 'No roaming record in this CDR.'}</div>
      ${R.roamSum.length ? `<div class="cp-chips">${R.roamSum.map(x => `<span class="chip on">${esc(x.k)} · ${nfmt(x.eps)} time(s) · ${esc(fmtDate(x.first))} – ${esc(fmtDate(x.last))}</span>`).join('')}</div>` : ''}<div id="cpRe"></div></div>
      <div class="card"><div class="row sb"><h3 style="margin:0">Contacts outside Kerala</h3>${cpExpBtn('cpOx')}</div><div class="small dim" style="margin:6px 0 10px">State of the other number from the CDR (B-party circle / LRN) or the subscriber details. Known for ${nfmt(R.total - R.unknown)} of ${nfmt(R.total)} mobile numbers.</div>
      ${R.byState.length ? `<div class="cp-chips">${R.byState.map(x => `<span class="chip ${x.st === 'Kerala' ? '' : 'adm'}">${esc(x.st)} · ${nfmt(x.nums)} no.</span>`).join('')}</div>` : ''}<div id="cpOt"></div></div></div>`;
    $('#cpRe', B).innerHTML = simpleTable(eCols, R.eps, { maxH: 460, empty: 'No roaming period.' }); $('#cpOt', B).innerHTML = simpleTable(oCols, R.other, { maxH: 460, empty: 'No contact found outside Kerala (or the state is not in the data).' });
    $('#cpRx', B).onclick = () => exportTable('Roaming periods', eCols, R.eps); $('#cpOx', B).onclick = () => exportTable('Other-state contacts', oCols, R.other);
  },
  async svc(B, X) {
    if (!SMSDB.d) { B.innerHTML = `<div class="empty"><div class="spin"></div>Loading the SMS header list…</div>`; await SMSDB.load(); if (S.view !== 'cdrsum') return; X._ = Object.assign({}, X._); delete X._['svc0']; }
    const V = cpSvc(X); const hot = /Gaming|Loan|Shares|crypto|Payments/i;
    const cols = [{ label: 'Sender / number', get: x => x.num }, { label: 'Type', get: x => x.ty }, { label: 'Name', get: x => x.name || '' }, { label: 'Category', html: x => hot.test(x.cat) ? `<b style="color:var(--amber)">${esc(x.cat)}</b>` : esc(x.cat || ''), x: x => x.cat }, { label: 'SMS', num: 1, get: x => x.sms }, { label: 'Calls', num: 1, get: x => x.calls }, { label: 'First', get: x => fmtDate(x.first) }, { label: 'Last', get: x => fmtDate(x.last) }];
    const fCols = [cpCols.num('Forwarded to'), { label: 'Name', get: x => cpName(x.num) }, { label: 'Records', num: 1, get: x => x.n }, { label: 'First', get: x => fmtDT(x.first) }, { label: 'Last', get: x => fmtDT(x.last) }];
    B.innerHTML = `<div class="card"><div class="row sb" style="flex-wrap:wrap"><div><h3 style="margin:0">SMS headers, banks, apps and service numbers</h3><div class="small dim">Names from the TRAI header list (${esc(SMSDB.d ? SMSDB.d.v : 'not loaded')}). Loan, betting, trading / crypto and payment senders are marked — useful to know which apps and banks the person uses.</div></div>${cpExpBtn('cpSx')}</div>
      <div class="cp-chips" style="margin:10px 0">${V.cats.map(c => `<span class="chip ${hot.test(c.c) ? 'adm' : 'on'}" data-cat="${esc(c.c)}" style="cursor:pointer">${esc(c.c)} · ${nfmt(c.n)}</span>`).join('')}<span class="chip" data-cat="" style="cursor:pointer">All</span></div><div id="cpSt"></div></div>
      <div class="card" style="margin-top:14px"><h3 style="margin-top:0">Call forwarding</h3><div class="small dim" style="margin-bottom:8px">Numbers to which calls were forwarded (from the forwarding column or the call type of the CDR).</div><div id="cpFt"></div></div>`;
    let cat = ''; const draw = () => { const l = cat ? V.L.filter(x => x.cat === cat) : V.L; $('#cpSt', B).innerHTML = simpleTable(cols, l, { maxH: 520, empty: 'No SMS header or service number.' }); };
    $$('[data-cat]', B).forEach(c => c.onclick = () => { cat = c.dataset.cat; draw(); }); draw();
    $('#cpFt', B).innerHTML = simpleTable(fCols, V.fwd, { maxH: 300, empty: 'No call forwarding record in this CDR.' }); $('#cpSx', B).onclick = () => exportTable('Headers and services', cols, V.L);
  },
  calls(B, X) {
    const C = cpCalls(X); const sCols = [cpCols.num('Number'), { label: 'Name', get: x => cpName(x.num) }, { label: 'Short calls', num: 1, get: x => x.n }, { label: 'Incoming', num: 1, get: x => x.inn }, { label: 'Outgoing', num: 1, get: x => x.out }, { label: '0 second', num: 1, get: x => x.zero }, { label: 'First', get: x => fmtDT(x.first) }, { label: 'Last', get: x => fmtDT(x.last) }];
    const lCols = [{ label: 'Date & time', get: r => fmtDT(r.ts) }, { label: 'Number', get: r => r.target }, { label: 'Direction', get: r => r.dir === 'IN' ? 'Incoming' : r.dir === 'OUT' ? 'Outgoing' : '—' }, cpCols.num('Other number', 'other'), { label: 'Name', get: r => cpName(r.other) }, { label: 'Duration', get: r => cdaDur(r.dur), x: r => r.dur }, { label: 'Place', get: r => cpPlace(r) }];
    B.innerHTML = `<div class="grid g2"><div class="card"><div class="row sb" style="flex-wrap:wrap"><div class="row"><h3 style="margin:0">Short calls</h3><select id="cpSs">${[5, 10, 15, 20, 30].map(v => `<option ${CDA.shortS === v ? 'selected' : ''} value="${v}">up to ${v} s</option>`).join('')}</select></div>${cpExpBtn('cpSsx')}</div><div class="small dim" style="margin:6px 0 10px">${nfmt(C.shortN)} short calls. Repeated very short calls with one number can be a signal (missed-call code, OTP talk, “call me back”).</div><div id="cpSst"></div></div>
      <div class="card"><div class="row sb"><h3 style="margin:0">Longest calls</h3>${cpExpBtn('cpLx')}</div><div class="small dim" style="margin:6px 0 10px">The 60 longest calls.</div><div id="cpLt"></div></div></div>`;
    $('#cpSst', B).innerHTML = simpleTable(sCols, C.short, { maxH: 520, empty: 'No repeated short calls.' }); $('#cpLt', B).innerHTML = simpleTable(lCols, C.longest, { maxH: 520, empty: 'No calls with duration.' });
    $('#cpSs', B).onchange = e => { CDA.shortS = +e.target.value; go('cdrsum'); }; $('#cpSsx', B).onclick = () => exportTable('Short calls', sCols, C.short); $('#cpLx', B).onclick = () => exportTable('Longest calls', lCols, C.longest);
  },
  journey(B, X) {
    const days = cpDays(X); if (!days.length) { B.innerHTML = emptyState('No dated records.'); return; } const tg = cpTargets(X);
    if (!CDA.jT || !tg.includes(CDA.jT)) CDA.jT = tg[0]; if (!CDA.jDay || !days.some(d => d[0] === CDA.jDay)) CDA.jDay = days.slice().sort((a, b) => b[1] - a[1])[0][0];
    const J = cpJourney(X, CDA.jDay, CDA.jT); const svg = cpJourneySvg(J.stays); const di = days.findIndex(d => d[0] === CDA.jDay);
    const cols = [{ label: '#', get: (s) => J.stays.indexOf(s) + 1 }, { label: 'From', get: s => fmtTime(s.from).slice(0, 5) }, { label: 'Till', get: s => fmtTime(s.to).slice(0, 5) }, { label: 'Stayed', get: s => s.to > s.from ? cpHrs(s.to - s.from) : 'one record' }, { label: 'Place (cell-site)', get: s => s.place }, { label: 'Cell ID', get: s => s.cell || '' }, { label: 'Records', num: 1, get: s => s.n }, { label: 'Distance from previous', get: s => s.km != null ? s.km.toFixed(1) + ' km' : '' }];
    B.innerHTML = `<div class="card"><div class="row" style="flex-wrap:wrap;gap:8px">${tg.length > 1 ? `<b>Number</b><select id="cpJt">${tg.map(t => `<option ${t === CDA.jT ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : ''}<b>Day</b><button class="btn-sm" id="cpJp" ${di <= 0 ? 'disabled' : ''}>◀</button><select id="cpJd">${days.map(([d, n]) => `<option value="${d}" ${d === CDA.jDay ? 'selected' : ''}>${esc(fmtDate(Date.parse(d + 'T00:00:00Z')))} · ${n} records</option>`).join('')}</select><button class="btn-sm" id="cpJn" ${di >= days.length - 1 ? 'disabled' : ''}>▶</button>
      <span class="small dim">${J.stays.length} place change(s)${J.km ? ' · about ' + J.km.toFixed(1) + ' km between cell sites' : ''}</span><span class="grow"></span>${cpExpBtn('cpJx')}</div>
      <p class="small dim" style="margin:8px 0">Order of cell sites used through the day. A cell site covers an area, so this is the serving area — not the exact spot.</p>${svg || '<div class="small dim" style="margin-bottom:8px">Latitude / longitude of the cells are not known, so only the list is shown. Add the cell site list in Cell ID database to see the route sketch.</div>'}<div id="cpJtb" style="margin-top:10px"></div></div>`;
    $('#cpJtb', B).innerHTML = simpleTable(cols, J.stays, { maxH: 520, empty: 'No cell information on this day.' });
    const set = d => { CDA.jDay = d; go('cdrsum'); }; $('#cpJd', B).onchange = e => set(e.target.value); $('#cpJp', B).onclick = () => set(days[di - 1][0]); $('#cpJn', B).onclick = () => set(days[di + 1][0]); if ($('#cpJt', B)) $('#cpJt', B).onchange = e => { CDA.jT = e.target.value; go('cdrsum'); };
    $('#cpJx', B).onclick = () => exportTable('Journey ' + CDA.jDay, cols, J.stays);
  },
  chains(B, X) {
    const C = cpChains(X);
    const rCols = [{ label: 'Through (target)', get: x => x.t }, cpCols.num('Call came from', 'from'), { label: 'Name', get: x => cpName(x.from) }, cpCols.num('Then called', 'to'), { label: 'Name ', get: x => cpName(x.to) }, { label: 'Times', num: 1, get: x => x.n }, { label: 'Typical gap', get: x => Math.round(x.gaps.sort((a, b) => a - b)[x.gaps.length >> 1]) + ' min' }, { label: 'First', get: x => fmtDT(x.first) }, { label: 'Last', get: x => fmtDT(x.last) }];
    const bCols = [{ label: 'Date & time', get: b => fmtDT(b.a.ts) }, { label: 'First target', get: b => b.A }, cpCols.num('Common number', 'x'), { label: 'Name', get: b => cpName(b.x) }, { label: 'Second target', get: b => b.B }, { label: 'Gap', get: b => Math.round(b.gap) + ' min' }, { label: 'Detail', get: b => cpAct(b.a) + ' → ' + cpAct(b.b) }];
    B.innerHTML = `<div class="card"><div class="row sb" style="flex-wrap:wrap"><div class="row"><h3 style="margin:0">Relay through the target</h3><select id="cpCw">${[2, 5, 10, 15, 30, 60].map(v => `<option ${CDA.chainW === v ? 'selected' : ''} value="${v}">within ${v} min</option>`).join('')}</select></div>${cpExpBtn('cpCx')}</div><div class="small dim" style="margin:6px 0 10px">A call or SMS came in from one number and the target then called another number soon after — the target may be passing instructions on. ${nfmt(C.relayN)} such sequences.</div><div id="cpCt"></div></div>
      <div class="card" style="margin-top:14px"><div class="row sb"><h3 style="margin:0">Bridges between targets</h3>${cpExpBtn('cpBx')}</div><div class="small dim" style="margin:6px 0 10px">One outside number was in contact with two different target numbers within ${CDA.chainW} minutes. Needs two or more CDRs in the case.</div><div id="cpBt"></div></div>`;
    $('#cpCt', B).innerHTML = simpleTable(rCols, C.relay.slice(0, 1500), { maxH: 520, empty: 'No relay sequence in this window.' }); $('#cpBt', B).innerHTML = simpleTable(bCols, C.bridges, { maxH: 420, empty: uniq(S.cur.telecom.cdr.map(r => r.target)).length > 1 ? 'No bridge in this window.' : 'Upload the CDR of a second number to see bridges.' });
    $('#cpCw', B).onchange = e => { CDA.chainW = +e.target.value; go('cdrsum'); }; $('#cpCx', B).onclick = () => exportTable('Relay sequences', rCols, C.relay); $('#cpBx', B).onclick = () => exportTable('Bridges', bCols, C.bridges);
  },
  links(B) {
    const tel = T(); const n = tel.targets.length;
    if (n < 2) { B.innerHTML = emptyState('Link analysis compares two or more CDRs. Upload the CDR of another number (accused, suspect, complainant or an alternate number).', `<button class="btn-p" data-v="up_cdr">⇪ Upload another CDR</button>`); return; }
    const dCols = [{ label: 'Number A', get: x => x.a + (cpName(x.a) ? ' · ' + cpName(x.a) : '') }, { label: 'Number B', get: x => x.b + (cpName(x.b) ? ' · ' + cpName(x.b) : '') }, { label: 'Calls / SMS', num: 1, get: x => x.n }, { label: 'SMS', num: 1, get: x => x.sms }, { label: 'Talk time', get: x => cdaDur(x.dur) }, { label: 'First', get: x => fmtDT(x.first) }, { label: 'Last', get: x => fmtDT(x.last) }];
    const cCols = [cpCols.num('Common number'), { label: 'Name', get: x => cpName(x.num) }, { label: 'In contact with', get: x => x.targets.join(', ') }, { label: 'Targets', num: 1, get: x => x.targets.length }, { label: 'Records', num: 1, get: x => x.n }];
    const pCols = [{ label: 'Number A', get: x => x.a }, { label: 'Number B', get: x => x.b }, { label: 'Same cell-site', get: x => x.addr || 'Cell ' + x.cell }, { label: 'Times (15 min)', num: 1, get: x => x.n }, { label: 'First', get: x => fmtDT(x.first) }, { label: 'Last', get: x => fmtDT(x.last) }];
    const iCols = [{ label: 'IMEI', get: x => x.imei }, { label: 'Handset', get: x => TACDB.model(x.imei.slice(0, 8)) }, { label: 'Used by numbers', get: x => x.nums.join(', ') }, { label: 'Seen in', get: x => x.src.join(', ') }];
    B.innerHTML = `<div class="grid g4" style="margin-bottom:14px">${kpi('CDRs compared', nfmt(n), tel.targets.map(t => t.num).slice(0, 3).join(', ') + (n > 3 ? '…' : ''))}${kpi('Direct contact pairs', nfmt(tel.direct.length), 'between known numbers', 'rgba(255,77,94,.35)')}${kpi('Common contacts', nfmt(tel.common.length), 'outside numbers shared', 'rgba(255,179,0,.35)')}${kpi('Same tower, same time', nfmt(tel.colocPairs.length), 'pairs of numbers · cell-site', 'rgba(179,136,255,.35)')}</div>
      <div class="grid g2"><div class="card"><div class="row sb"><h3 style="margin:0">Direct calls / SMS between numbers</h3>${cpExpBtn('cpDx')}</div><div id="cpDt" style="margin-top:8px"></div></div><div class="card"><div class="row sb"><h3 style="margin:0">Common contacts</h3>${cpExpBtn('cpKx')}</div><div id="cpKt" style="margin-top:8px"></div></div>
      <div class="card"><div class="row sb"><h3 style="margin:0">Same tower at the same time</h3>${cpExpBtn('cpPx')}</div><div class="small dim">Both numbers on the same cell-site within 15 minutes. A common tower is a pointer to check — not proof that they met.</div><div id="cpPt" style="margin-top:8px"></div></div><div class="card"><h3 style="margin:0 0 8px">One handset, many numbers</h3><div id="cpIt"></div></div></div>
      <div class="row" style="margin-top:12px"><button data-v="telecom">Open the full link analysis (matrix, co-location detail) ›</button></div>`;
    $('#cpDt', B).innerHTML = simpleTable(dCols, tel.direct, { maxH: 380, empty: 'No direct call or SMS between the numbers.' }); $('#cpKt', B).innerHTML = simpleTable(cCols, tel.common.slice(0, 1500), { maxH: 380, empty: 'No common contact.' });
    $('#cpPt', B).innerHTML = simpleTable(pCols, tel.colocPairs, { maxH: 380, empty: 'No same-tower record.' }); $('#cpIt', B).innerHTML = simpleTable(iCols, tel.sharedImei, { maxH: 380, empty: 'No IMEI shared by two numbers.' });
    $('#cpDx', B).onclick = () => exportTable('Direct contacts', dCols, tel.direct); $('#cpKx', B).onclick = () => exportTable('Common contacts', cCols, tel.common); $('#cpPx', B).onclick = () => exportTable('Same tower', pCols, tel.colocPairs);
  },
  async report(B, X) {
    B.innerHTML = `<div class="empty"><div class="spin"></div>Preparing the report…</div>`; await Promise.all([TACDB.load(), SMSDB.load()]); if (S.view !== 'cdrsum') return;
    const M = cpReportModel(X); CDA.rep = M; const lang = CDA.lang;
    B.innerHTML = `<div class="card cp-repbar"><div class="row" style="flex-wrap:wrap;gap:10px"><b>Language</b><div class="seg">${[['ml', 'മലയാളം'], ['en', 'English'], ['both', 'Both']].map(([k, t]) => `<button class="btn-sm ${lang === k ? 'on' : ''}" data-lg="${k}">${t}</button>`).join('')}</div>
      <span class="grow"></span><button class="btn-p" id="cpRw">⇩ Word (.docx)</button><button id="cpRp">🖶 Print / save as PDF</button></div><div class="small dim" style="margin-top:6px">Plain black and white A4 report. Malayalam uses the Meera font in Word (install Meera on the computer for the best print). Read and correct the text before using it.</div></div>
      <div class="cp-rep" id="cpRv">${cpReportHtml(M, lang)}</div>`;
    $$('[data-lg]', B).forEach(b => b.onclick = () => { CDA.lang = b.dataset.lg; go('cdrsum'); });
    $('#cpRw', B).onclick = async () => { try { await cpReportDocx(M, CDA.lang); audit('CDR report (Word)', M.nums.join(', ')); } catch (e) { console.error(e); toast('Word export failed: ' + e.message, 'err'); } };
    $('#cpRp', B).onclick = () => cpPrint($('#cpRv', B).innerHTML);
  }
};

/* ============================ CDR REPORT ============================ */
function cpReportModel(X) {
  const c = S.cur, m = c.meta; const tg = cpTargets(X); const per = [];
  for (const t of tg) {
    const Y = { key: 'rep|' + t, rows: X.rows.filter(r => r.target === t), calls: [], sms: [], data: [], _: {} }; for (const r of Y.rows) (r.kind === 'SMS' ? Y.sms : r.kind === 'DATA' ? Y.data : Y.calls).push(r);
    if (!Y.rows.length) continue; const ts = Y.rows.map(r => r.ts);
    const ct = cdaContacts(Y).filter(x => !cdaIsHdr(x.num)); const night = cdaCellStats(Y.rows, r => cdaNight(cdaHr(r.ts))), day = cdaCellStats(Y.rows, r => !cdaNight(cdaHr(r.ts)));
    const H = cpHandsets(Y); const gaps = cpGapsFor(Y.rows, CDA.gapH * 36e5); const R = cpRoam(Y); const V = cpSvc(Y); const Ch = cpChains(Y);
    per.push({ t, name: cpName(t), sdr: typeof CELLDB !== 'undefined' ? CELLDB.getSdr(t) : null, from: minOf(ts), to: maxOf(ts), n: Y.rows.length, cIn: Y.calls.filter(r => r.dir === 'IN').length, cOut: Y.calls.filter(r => r.dir === 'OUT').length, sms: Y.sms.length, data: Y.data.length, contacts: ct.length,
      top: ct.slice(0, 10), night: night.slice(0, 5), day: day.slice(0, 5), H, gaps, longest: gaps.slice().sort((a, b) => b.d - a.d)[0], R, V, Ch, nightPct: Math.round(Y.rows.filter(r => cdaNight(cdaHr(r.ts))).length * 100 / Y.rows.length) });
  }
  const tel = tg.length > 1 || uniq(c.telecom.cdr.map(r => r.target)).length > 1 ? T() : null;
  return { case: { crime: m.crimeNo || (m.mode ? '__________' : m.id), ps: m.ps || 'Cyber Crime Police Station, Kochi City', io: m.io || '' }, nums: tg, per, tel: tel ? { direct: tel.direct.filter(x => tg.includes(x.a) || tg.includes(x.b)), common: tel.common.filter(x => x.targets.some(t => tg.includes(t))).slice(0, 15), coloc: tel.colocPairs.filter(x => tg.includes(x.a) || tg.includes(x.b)).slice(0, 15), imei: tel.sharedImei } : null, at: Date.now() };
}
const cpD = ts => fmtDate(ts), cpDT = ts => fmtDT(ts);
/* report text, sentence by sentence; every block has an English and a Malayalam form */
function cpReportBlocks(M) {
  const B = []; const P = (en, ml) => B.push({ p: 1, en, ml }); const Hd = (en, ml) => B.push({ h: 1, en, ml }); const Tb = (head, rows, mlHead) => B.push({ table: 1, head, mlHead: mlHead || head, rows });
  Hd('CDR analysis report', 'CDR വിശകലന റിപ്പോർട്ട്');
  P(`Crime No. ${M.case.crime}, ${M.case.ps}. Call detail records (CDR) of ${M.nums.join(', ')} were examined. Places mentioned below are the areas served by the mobile towers (cell-site correlation) and not the exact spot.`,
    `${M.case.ps}, ക്രൈം നമ്പർ ${M.case.crime}. ${M.nums.join(', ')} ${M.nums.length > 1 ? 'എന്നീ നമ്പറുകളുടെ' : 'എന്ന നമ്പറിന്റെ'} CDR പരിശോധിച്ചു. താഴെ പറയുന്ന സ്ഥലങ്ങൾ മൊബൈൽ ടവർ ലഭിക്കുന്ന പ്രദേശമാണ് (cell-site), കൃത്യമായ സ്ഥലമല്ല.`);
  for (const x of M.per) {
    const nm = x.name ? `${x.t} (${x.name})` : x.t;
    Hd(`Mobile number ${nm}`, `മൊബൈൽ നമ്പർ ${nm}`);
    if (x.sdr && (x.sdr.name || x.sdr.address)) P(`As per the subscriber details, the number stands in the name of ${x.sdr.name || 'the subscriber'}${x.sdr.address ? ', ' + x.sdr.address : ''}${x.sdr.activated ? ', activated on ' + x.sdr.activated : ''}.`, `സബ്സ്ക്രൈബർ വിവരം പ്രകാരം ഈ നമ്പർ ${x.sdr.name || 'ഉടമ'}${x.sdr.address ? ', ' + x.sdr.address : ''} എന്നയാളുടെ പേരിലാണ്${x.sdr.activated ? ' (' + x.sdr.activated + ' ന് ആക്ടിവേറ്റ് ചെയ്തത്)' : ''}.`);
    const enParts = [nfmt(x.cOut) + ' outgoing calls', nfmt(x.cIn) + ' incoming calls'].concat(x.sms ? [nfmt(x.sms) + ' SMS'] : [], x.data ? [nfmt(x.data) + ' data sessions'] : []); const mlParts = [nfmt(x.cOut) + ' ഔട്ട്‌ഗോയിംഗ് കോളുകളും', nfmt(x.cIn) + ' ഇൻകമിംഗ് കോളുകളും'].concat(x.sms ? [nfmt(x.sms) + ' SMS ഉം'] : [], x.data ? [nfmt(x.data) + ' ഡാറ്റ സെഷനുകളും'] : []);
    P(`The CDR covers ${cpD(x.from)} to ${cpD(x.to)} and has ${nfmt(x.n)} records: ${enParts.slice(0, -1).join(', ')} and ${enParts[enParts.length - 1]}, with ${nfmt(x.contacts)} different numbers. About ${x.nightPct}% of the activity is at night (${CDA.nStart}:00 to ${CDA.nEnd}:00).`,
      `${cpD(x.from)} മുതൽ ${cpD(x.to)} വരെയുള്ള CDR ൽ ${nfmt(x.n)} രേഖകളുണ്ട്. ഇതിൽ ${mlParts.join(' ')} ഉണ്ട്. ആകെ ${nfmt(x.contacts)} വ്യത്യസ്ത നമ്പറുകളുമായി ബന്ധപ്പെട്ടിട്ടുണ്ട്. ഏകദേശം ${x.nightPct}% ഉപയോഗം രാത്രി ${CDA.nStart} മണി മുതൽ രാവിലെ ${CDA.nEnd} മണി വരെയാണ്.`);
    if (x.top.length) { const t3 = x.top.slice(0, 3).map(k => k.num + (cpName(k.num) ? ' (' + cpName(k.num) + ')' : '') + ' – ' + k.n); P(`The numbers contacted most are ${t3.join(', ')} times.`, `ഏറ്റവും കൂടുതൽ ബന്ധപ്പെട്ട നമ്പറുകൾ: ${t3.join(', ')} തവണ.`);
      Tb(['Number', 'Name', 'Calls out', 'Calls in', 'SMS', 'Talk time', 'First', 'Last'], x.top.map(k => [k.num, cpName(k.num), k.cOut, k.cIn, k.sOut + k.sIn, cdaDur(k.dur), cpD(k.first), cpD(k.last)]), ['നമ്പർ', 'പേര്', 'ഔട്ട്‌ഗോയിംഗ്', 'ഇൻകമിംഗ്', 'SMS', 'സംസാര സമയം', 'ആദ്യം', 'അവസാനം']); }
    const nl = x.night[0], dl = x.day[0];
    if (nl || dl) { P(`${nl ? `At night the phone was mostly in the area of ${nl.addr || 'cell ' + nl.cell} (${nl.pct}% of night records), which may be where the person stays.` : ''} ${dl ? `During the day it was mostly in the area of ${dl.addr || 'cell ' + dl.cell} (${dl.pct}% of day records).` : ''}`.trim(),
      `${nl ? `രാത്രി സമയത്ത് ഫോൺ കൂടുതലും ${nl.addr || 'സെൽ ' + nl.cell} എന്ന ടവർ പരിധിയിലായിരുന്നു (രാത്രിയിലെ ${nl.pct}% രേഖകൾ). ആൾ താമസിക്കുന്ന സ്ഥലം ഇതാകാൻ സാധ്യതയുണ്ട്.` : ''} ${dl ? `പകൽ സമയത്ത് കൂടുതലും ${dl.addr || 'സെൽ ' + dl.cell} എന്ന ടവർ പരിധിയിലായിരുന്നു (പകലിലെ ${dl.pct}% രേഖകൾ).` : ''}`.trim());
      Tb(['Time', 'Cell-site / area', 'Records', 'Share', 'Days'], x.night.slice(0, 3).map(k => ['Night', k.addr || 'Cell ' + k.cell, k.n, k.pct + '%', k.d]).concat(x.day.slice(0, 3).map(k => ['Day', k.addr || 'Cell ' + k.cell, k.n, k.pct + '%', k.d])), ['സമയം', 'ടവർ പ്രദേശം', 'രേഖകൾ', 'ശതമാനം', 'ദിവസങ്ങൾ']); }
    const ph = x.H.phones; if (ph.length) { const ms = uniq(ph.map(p => p.model).filter(Boolean)); const dual = ph.filter(p => p.dual).length;
      P(`The SIM was used in ${ph.length} handset(s)${ms.length ? ' (' + ms.join(', ') + ')' : ''}${dual ? '; ' + dual + ' of them show two IMEIs of one dual-SIM phone' : ''}.${x.H.chg.filter(c2 => c2.what === 'IMEI changed').length ? ' The handset was changed ' + x.H.chg.filter(c2 => c2.what === 'IMEI changed').length + ' time(s).' : ''}`,
        `ഈ സിം ${ph.length} ഹാൻഡ്‌സെറ്റുകളിൽ ഉപയോഗിച്ചിട്ടുണ്ട്${ms.length ? ' (' + ms.join(', ') + ')' : ''}${dual ? '. ഇതിൽ ' + dual + ' എണ്ണം ഒരേ ഡ്യുവൽ സിം ഫോണിന്റെ രണ്ട് IMEI ആണ്' : ''}.${x.H.chg.filter(c2 => c2.what === 'IMEI changed').length ? ' ഹാൻഡ്‌സെറ്റ് ' + x.H.chg.filter(c2 => c2.what === 'IMEI changed').length + ' തവണ മാറ്റിയിട്ടുണ്ട്.' : ''}`);
      Tb(['IMEI', 'Handset', 'Records', 'First', 'Last'], ph.map(p => [p.imeis.map(i => i.i15).join(' / '), p.model || 'not in database', p.n, cpD(p.first), cpD(p.last)]), ['IMEI', 'ഹാൻഡ്‌സെറ്റ്', 'രേഖകൾ', 'ആദ്യം', 'അവസാനം']); }
    if (x.gaps.length) { P(`There are ${x.gaps.length} period(s) of ${CDA.gapH} hours or more with no call, SMS or data record; the longest is ${cpHrs(x.longest.d)} from ${cpDT(x.longest.st)} to ${cpDT(x.longest.en)}. The phone may have been off, out of coverage or not used.`,
      `${CDA.gapH} മണിക്കൂറോ അതിൽ കൂടുതലോ ഒരു കോളും SMS ഉം ഡാറ്റയും ഇല്ലാത്ത ${x.gaps.length} സമയങ്ങളുണ്ട്. ഏറ്റവും കൂടുതൽ ${cpHrs(x.longest.d)} (${cpDT(x.longest.st)} മുതൽ ${cpDT(x.longest.en)} വരെ). ഫോൺ ഓഫായിരുന്നതോ, നെറ്റ്‌വർക്ക് ഇല്ലാതിരുന്നതോ, ഉപയോഗിക്കാതിരുന്നതോ ആകാം.`);
      Tb(['Silent from', 'Silent till', 'Duration', 'Place before', 'Place after'], x.gaps.slice().sort((a, b) => b.d - a.d).slice(0, 10).map(g => [cpDT(g.st), cpDT(g.en), cpHrs(g.d), cpPlace(g.a), cpPlace(g.b)]), ['മുതൽ', 'വരെ', 'സമയം', 'മുമ്പുള്ള സ്ഥലം', 'ശേഷമുള്ള സ്ഥലം']); }
    if (x.R.eps.length) P(`The number was roaming outside its home circle ${x.R.eps.length} time(s): ${x.R.roamSum.slice(0, 4).map(r => r.k + ' (' + cpD(r.first) + ' to ' + cpD(r.last) + ')').join(', ')}.`, `ഈ നമ്പർ ${x.R.eps.length} തവണ ഹോം സർക്കിളിന് പുറത്ത് റോമിംഗിൽ ആയിരുന്നു: ${x.R.roamSum.slice(0, 4).map(r => r.k + ' (' + cpD(r.first) + ' മുതൽ ' + cpD(r.last) + ' വരെ)').join(', ')}.`);
    if (x.R.other.length) P(`${x.R.other.length} contacted number(s) belong to other states: ${x.R.byState.filter(s => s.st !== 'Kerala').slice(0, 5).map(s => s.st + ' ' + s.nums).join(', ')}.`, `ബന്ധപ്പെട്ട ${x.R.other.length} നമ്പറുകൾ മറ്റു സംസ്ഥാനങ്ങളിലേതാണ്: ${x.R.byState.filter(s => s.st !== 'Kerala').slice(0, 5).map(s => s.st + ' ' + s.nums).join(', ')}.`);
    const hot = x.V.cats.filter(k => /Gaming|Loan|Shares|crypto|Payments|Bank/i.test(k.c)); if (hot.length) P(`SMS headers show the use of ${hot.map(k => k.c.toLowerCase() + ' (' + k.n + ' senders)').join(', ')}.`, `SMS ഹെഡറുകൾ പ്രകാരം ${hot.map(k => k.c + ' (' + k.n + ' അയച്ചവർ)').join(', ')} എന്നിവ ഉപയോഗിക്കുന്നുണ്ട്.`);
    if (x.V.fwd.length) P(`Calls were forwarded to ${x.V.fwd.slice(0, 3).map(f => f.num).join(', ')}.`, `കോളുകൾ ${x.V.fwd.slice(0, 3).map(f => f.num).join(', ')} എന്ന നമ്പറിലേക്ക് ഫോർവേഡ് ചെയ്തിട്ടുണ്ട്.`);
    const rl = x.Ch.relay.filter(r => r.n >= 2); if (rl.length) P(`${rl.length} time pattern(s) were seen where a call came in and the number then called another number within ${CDA.chainW} minutes, for example ${rl[0].from} → ${x.t} → ${rl[0].to} (${rl[0].n} times).`, `ഒരു കോൾ വന്ന ശേഷം ${CDA.chainW} മിനിറ്റിനുള്ളിൽ മറ്റൊരു നമ്പറിലേക്ക് വിളിച്ച ${rl.length} രീതികൾ കാണുന്നു. ഉദാ: ${rl[0].from} → ${x.t} → ${rl[0].to} (${rl[0].n} തവണ).`);
    const sb = typeof cgSubOf === 'function' ? cgSubOf(x.t) : null; // v2.2: stay, long stays and bank SMS with calls
    if (sb) { const st = cgStay(sb); if (st.home && st.home.nights.size >= 2) P(`On ${st.home.nights.size} night(s) the phone was seen in the area of ${st.home.name}.${st.long.length ? ' It stayed ' + CG.set.longH + ' hours or more at one tower ' + sum(st.long, l => l.long.length) + ' time(s), mostly near ' + st.long.slice().sort((a, b) => b.long.length - a.long.length)[0].name + '.' : ''}`, `${st.home.nights.size} രാത്രികളിൽ ഫോൺ ${st.home.name} പ്രദേശത്തായിരുന്നു.${st.long.length ? ' ' + CG.set.longH + ' മണിക്കൂറോ അതിൽ കൂടുതലോ ഒരേ ടവറിൽ ' + sum(st.long, l => l.long.length) + ' തവണ തുടർന്നു, കൂടുതലും ' + st.long.slice().sort((a, b) => b.long.length - a.long.length)[0].name + ' പരിസരത്ത്.' : ''}`);
      const bk = cgBankEvents(sb.recs, false); if (bk.evc) { const tn = bk.NL.slice(0, 3).map(n => n.o + (cpName(n.o) ? ' (' + cpName(n.o) + ')' : '')); P(`${bk.evc} of ${bk.ev} bank / payment SMS had a call within ${CG.set.bankW} minutes before or after it${tn.length ? '; the numbers in those calls include ' + tn.join(', ') : ''}. Such calls may relate to OTP sharing and should be checked with the bank statement.`, `${bk.ev} ബാങ്ക് / പേയ്‌മെന്റ് SMS കളിൽ ${bk.evc} എണ്ണത്തിന് ${CG.set.bankW} മിനിറ്റിനുള്ളിൽ മുമ്പോ ശേഷമോ കോൾ ഉണ്ട്${tn.length ? '; ആ കോളുകളിലെ നമ്പറുകൾ: ' + tn.join(', ') : ''}. ഇത് OTP പങ്കുവെച്ചതുമായി ബന്ധപ്പെട്ടതാകാം; ബാങ്ക് സ്റ്റേറ്റ്മെന്റുമായി ഒത്തുനോക്കണം.`); } }
  }
  if (M.tel) {
    Hd('Links between the numbers', 'നമ്പറുകൾ തമ്മിലുള്ള ബന്ധം');
    if (M.tel.direct.length) { P(`Direct calls or SMS were found between ${M.tel.direct.map(d => d.a + ' and ' + d.b + ' (' + d.n + ')').slice(0, 5).join(', ')}.`, `${M.tel.direct.map(d => d.a + ', ' + d.b + ' (' + d.n + ')').slice(0, 5).join('; ')} എന്നിവർ തമ്മിൽ നേരിട്ട് കോളുകളോ SMS ഓ ഉണ്ട്.`);
      Tb(['Number A', 'Number B', 'Calls / SMS', 'First', 'Last'], M.tel.direct.slice(0, 15).map(d => [d.a, d.b, d.n, cpD(d.first), cpD(d.last)]), ['നമ്പർ A', 'നമ്പർ B', 'കോൾ / SMS', 'ആദ്യം', 'അവസാനം']); }
    else P('No direct call or SMS was found between the numbers examined.', 'പരിശോധിച്ച നമ്പറുകൾ തമ്മിൽ നേരിട്ടുള്ള കോളോ SMS ഓ ഇല്ല.');
    if (M.tel.common.length) { P(`${M.tel.common.length} outside number(s) were in contact with two or more of these numbers.`, `${M.tel.common.length} പുറം നമ്പറുകൾ ഈ നമ്പറുകളിൽ രണ്ടോ അതിലധികമോ നമ്പറുകളുമായി ബന്ധപ്പെട്ടിട്ടുണ്ട്.`);
      Tb(['Common number', 'Name', 'In contact with', 'Records'], M.tel.common.map(k => [k.num, cpName(k.num), k.targets.join(', '), k.n]), ['പൊതു നമ്പർ', 'പേര്', 'ബന്ധപ്പെട്ട നമ്പറുകൾ', 'രേഖകൾ']); }
    if (M.tel.coloc.length) P(`${M.tel.coloc.length} time(s) two of the numbers were on the same tower within 15 minutes (for example ${M.tel.coloc[0].a} and ${M.tel.coloc[0].b} near ${M.tel.coloc[0].addr || 'cell ' + M.tel.coloc[0].cell}). This shows they may have been in the same area; it is not proof that they met.`, `${M.tel.coloc.length} തവണ രണ്ട് നമ്പറുകൾ 15 മിനിറ്റിനുള്ളിൽ ഒരേ ടവറിൽ ഉണ്ടായിരുന്നു (ഉദാ: ${M.tel.coloc[0].a}, ${M.tel.coloc[0].b} – ${M.tel.coloc[0].addr || 'സെൽ ' + M.tel.coloc[0].cell}). ഇവർ ഒരേ പ്രദേശത്ത് ഉണ്ടായിരുന്നിരിക്കാം; ഇത് മാത്രം കണ്ടുമുട്ടിയതിന് തെളിവല്ല.`);
    const PP = typeof cgPairs === 'function' ? cgPairs().filter(p => M.nums.includes(p.a.num) || M.nums.includes(p.b.num)) : []; // v2.2: same place and call-then-met
    const EP = PP.flatMap(p => p.eps.map(e => ({ p, e }))).sort((a, b) => b.e.ov - a.e.ov); if (EP.length) { P(`Same place at the same time: ${PP.filter(p => p.eps.length).map(p => cgPairName(p) + ' ' + p.eps.length + ' time(s)').join(', ')}. The longest periods together are listed below. A common tower shows they may have been in the same area; it is not proof that they met.`, `ഒരേ സമയം ഒരേ സ്ഥലം: ${PP.filter(p => p.eps.length).map(p => cgPairName(p) + ' ' + p.eps.length + ' തവണ').join(', ')}. കൂടുതൽ സമയം ഒരുമിച്ചുണ്ടായിരുന്നവ താഴെ. ഒരേ ടവർ എന്നത് ഒരേ പ്രദേശത്ത് ഉണ്ടായിരുന്നിരിക്കാം എന്ന് മാത്രം കാണിക്കുന്നു; കണ്ടുമുട്ടിയതിന്റെ തെളിവല്ല.`);
      Tb(['Numbers', 'From', 'To', 'Place', 'Together'], EP.slice(0, 10).map(o => [cgPairName(o.p), cpDT(o.e.s), cpDT(o.e.e), o.e.loc, cgMin(o.e.ov)]), ['നമ്പറുകൾ', 'മുതൽ', 'വരെ', 'സ്ഥലം', 'ഒരുമിച്ച്']); }
    const CT = PP.flatMap(p => p.cts).sort((a, b) => a.c.t - b.c.t); if (CT.length) { P(`${CT.length} time(s) two of the numbers talked while they were apart and then came to the same place within ${CG.set.withH} hours.`, `${CT.length} തവണ രണ്ട് നമ്പറുകൾ അകലെയായിരിക്കുമ്പോൾ സംസാരിക്കുകയും ${CG.set.withH} മണിക്കൂറിനുള്ളിൽ ഒരേ സ്ഥലത്ത് എത്തുകയും ചെയ്തു.`);
      Tb(['Call / SMS', 'Between', 'Apart (km)', 'Met at', 'Place'], CT.slice(0, 10).map(r => [cpDT(r.c.t), r.c.from.short + ' → ' + r.c.to.short, r.d == null ? '' : r.d.toFixed(0), cpDT(r.ep.s), r.ep.loc]), ['കോൾ / SMS', 'തമ്മിൽ', 'അകലം (കി.മീ.)', 'കണ്ടുമുട്ടിയ സമയം', 'സ്ഥലം']); }
    if (M.tel.imei.length) P(`The same handset was used with more than one number: ${M.tel.imei.slice(0, 3).map(i => i.imei + ' (' + i.nums.join(', ') + ')').join('; ')}.`, `ഒരേ ഹാൻഡ്‌സെറ്റ് ഒന്നിലധികം നമ്പറുകൾക്ക് ഉപയോഗിച്ചിട്ടുണ്ട്: ${M.tel.imei.slice(0, 3).map(i => i.imei + ' (' + i.nums.join(', ') + ')').join('; ')}.`);
  }
  return B;
}
function cpReportHtml(M, lang) { const B = cpReportBlocks(M); const L = lang === 'both' ? ['ml', 'en'] : [lang];
  const one = lg => B.map(b => b.h ? `<h3>${esc(b[lg])}</h3>` : b.p ? `<p>${esc(b[lg])}</p>` : `<table><tr>${(lg === 'ml' ? b.mlHead : b.head).map(h => `<th>${esc(h)}</th>`).join('')}</tr>${b.rows.map(r => `<tr>${r.map(x => `<td>${esc(String(x ?? ''))}</td>`).join('')}</tr>`).join('')}</table>`).join('');
  return L.map(lg => `<div class="cp-page ${lg === 'ml' ? 'ml' : ''}">${one(lg)}<div class="cp-sign">${lg === 'ml' ? 'സ്റ്റേഷൻ ഹൗസ് ഓഫീസർ' : 'Station House Officer'}<br>${esc(M.case.ps)}<br>${lg === 'ml' ? 'തീയതി' : 'Date'}: ${esc(fmtDate(Date.now() + 5.5 * 36e5))}</div></div>`).join(''); }
function cpPrint(html) {
  let host = document.getElementById('cpPrint'); if (!host) { host = document.createElement('div'); host.id = 'cpPrint'; document.body.appendChild(host); }
  host.innerHTML = `<div class="cp-rep">${html}</div>`; document.body.classList.add('cp-printing'); const done = () => { document.body.classList.remove('cp-printing'); host.innerHTML = ''; window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done); setTimeout(() => { window.print(); setTimeout(() => { if (document.body.classList.contains('cp-printing')) done(); }, 1500); }, 80);
}
async function cpReportDocx(M, lang) {
  if (typeof window.docx === 'undefined') { toast('Preparing Word export…', 'ok', 1500); await Libs.one(LIBS.docx); } const X2 = window.docx; if (!X2) throw new Error('Word library could not be loaded (check internet).');
  const B = cpReportBlocks(M); const L = lang === 'both' ? ['ml', 'en'] : [lang]; const BL = { style: X2.BorderStyle.SINGLE, size: 6, color: '000000' }; const TW = 9638; const sections = [];
  for (const lg of L) { const F = lg === 'ml' ? 'Meera' : 'Calibri'; const T2 = (t, o = {}) => new X2.TextRun(Object.assign({ text: String(t ?? ''), font: { ascii: F, hAnsi: F, cs: F, eastAsia: F }, size: lg === 'ml' ? 26 : 24 }, o));
    const kids = [];
    for (const b of B) {
      if (b.h) kids.push(new X2.Paragraph({ children: [T2(b[lg], { bold: true, size: lg === 'ml' ? 30 : 28 })], spacing: { before: 280, after: 140 }, alignment: kids.length ? X2.AlignmentType.LEFT : X2.AlignmentType.CENTER }));
      else if (b.p) kids.push(new X2.Paragraph({ children: [T2(b[lg])], alignment: X2.AlignmentType.JUSTIFIED, spacing: { after: 160, line: 320 }, indent: { firstLine: 567 } }));
      else { const hd = lg === 'ml' ? b.mlHead : b.head; const w = Math.floor(TW / hd.length); const cell = (t, bold) => new X2.TableCell({ width: { size: w, type: X2.WidthType.DXA }, children: [new X2.Paragraph({ children: [T2(t, { bold: !!bold, size: lg === 'ml' ? 22 : 20 })], spacing: { after: 0 } })], margins: { top: 50, bottom: 50, left: 70, right: 70 } });
        kids.push(new X2.Table({ width: { size: TW, type: X2.WidthType.DXA }, columnWidths: hd.map(() => w), borders: { top: BL, bottom: BL, left: BL, right: BL, insideHorizontal: BL, insideVertical: BL }, rows: [new X2.TableRow({ tableHeader: true, children: hd.map(h => cell(h, 1)) })].concat(b.rows.map(r => new X2.TableRow({ children: r.map(x => cell(x)) }))) }), new X2.Paragraph({ children: [T2('')], spacing: { after: 120 } })); }
    }
    kids.push(new X2.Paragraph({ children: [T2('')], spacing: { before: 400 } }));
    [lg === 'ml' ? 'സ്റ്റേഷൻ ഹൗസ് ഓഫീസർ' : 'Station House Officer', M.case.ps, (lg === 'ml' ? 'തീയതി: ' : 'Date: ') + fmtDate(Date.now() + 5.5 * 36e5)].forEach(s => kids.push(new X2.Paragraph({ children: [T2(s, { bold: true })], alignment: X2.AlignmentType.RIGHT, spacing: { after: 0 } })));
    sections.push({ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } }, children: kids });
  }
  const blob = await X2.Packer.toBlob(new X2.Document({ creator: 'Cyber Crime Police Station', title: 'CDR analysis report', sections }));
  downloadBlob(blob, `${CONFIG.FILE_PREFIX}_${fileSafe(S.cur.meta.id)}_CDR_report_${fileSafe(M.nums.slice(0, 3).join('_'))}_${lang}.docx`);
}
