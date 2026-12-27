/* ============================ CAF ANALYSIS ============================
   Customer Application Forms (subscriber details) from the telecom operators:
   - e-KYC / D-KYC CAF PDFs (text PDFs; scanned ones through OCR), read by their printed labels;
   - subscriber-detail sheets (Excel / CSV / pipe-delimited dumps), one subscriber per row.
   Each CAF is checked (minor / mule age, outstation, SIM sold in another state, activation before / long after
   e-KYC, night activation, PoS agent = customer, IMSI not in the CDR = SIM swap, CDR before activation, alternate
   number in the CDRs, bank KYC name different) and all CAFs of the case are compared (same PoS, agent, name, father,
   date of birth, address, PIN, activation day, alternate number, IMSI; SIMs sold by one PoS within an hour).
   Aadhaar and other ID numbers are kept as the last 4 digits only. The names go to the subscriber list (SDR), so
   they show everywhere in the CDR Analyzer.                                                                         */
const CAFV = { tab: 'list', q: '', lvl: '' };
const CAF_LBL = [
  ['status', /status of subscriber\*?/], ['mobile', /mobile number allott?ed\*?|mobile (?:no|number)\.?\s*allott?ed|allott?ed mobile (?:no|number)\.?/], ['caf_no', /unique customer application form \(caf\) no\.?\*?|caf (?:no|number|serial no)\.?\*?(?=\s|:|$)/], ['conn_type', /type of connection\*?/], ['product', /product type/],
  ['imsi', /imsi (?:no|number)\.?\*?/], ['sim', /sim (?:no|numb\w{1,3}|serial (?:no|number))\.?\*?|iccid/], ['name', /customer[’'`]?s name\*?|name of (?:the )?(?:customer|subscriber)\*?|subscriber name/], ['father', /father[’'`]?s\s?\/\s?husband[’'`]?s name\*?|father[’'`]?s name|guardian[’'`]?s name/],
  ['gender', /gender\*?/], ['dob', /dob \(dd\/mm\/yyyy\)\*?|date of birth(?: \(dd\/mm\/yyyy\))?\*?|dob\*?(?=\s|:|$)/], ['nationality', /nationality\*?/], ['pan', /pan\/gir|pan (?:no|number)/], ['alt', /alternate contact number,? if any:?|alternate (?:mobile|contact|phone) (?:no|number)/], ['email', /e-?mail id \(if any\)|e-?mail id\*?|e-?mail(?=\s|:|$)/],
  ['profession', /profession of customer/], ['house', /house no\.?\s?\/\s?flat no\.?(?:\s?\/\s?building\s?\/\s?apartment(?:\s?\/\s?c\/o)?)?\*?:?/], ['street', /street address\s?\/\s?(?:village|road name(?:\s?\/\s?ward no)?)\*?:?/], ['locality', /locality\s?\/\s?tehsil|area\s?\/\s?sector\s?\/\s?locality\*?:?/], ['city', /city\s?\/\s?district|village\s?\/\s?town\s?\/\s?city\*?:?/], ['district', /(?:^|\s)district\*?:/], ['state', /state\s?\/\s?ut\*?:?/], ['pin', /pin ?code\*?/],
  ['address', /(?:local|present|permanent|residential|installation)\s+address\*?:?|^address\*?:/], ['id_type', /(?:poi|proof of identity|id proof)(?: type| document)?\*?:?/], ['id_no', /(?:poi|id proof|document)\s*(?:no|number)\.?\*?:?/], ['tariff', /tariff plan applied\*?/], ['connections', /number of mobile connections held in the name of .{0,60}?\(including all tsps\)/], ['payment', /form of payment\*?/],
  ['ref_name', /(?:^|\s)name\*(?! &)/], ['ref_phone', /phone no\.?\*?/], ['ref_address', /(?:^|\s)address\*(?=\s|$)/], ['prev_sp', /previous service provider/], ['pos_name', /pos name\*?|point of sale name|retailer name/], ['pos_code', /pos code\*?|retailer code|pos id/], ['pos_agent', /pos agent name\*?|agent name/],
  ['pos_address', /pos address\*?|point of sale address|retailer address/], ['act_date', /sim activation date\*?|activation date/], ['act_time', /sim activation time\*?|activation time/], ['date', /(?:^|\s)date\*|^date\*?/], ['time', /(?:^|\s)time\*|^time\*?/], ['ack_no', /unique acknowledgement receipt number.{0,70}licensee\)?\*?/]];
const CAF_SEC = [['pos_ekyc', /pos agent.{0,40}(uidai|e-?kyc)|agent e-?kyc|retailer e-?kyc/], ['cust_ekyc', /customer.{0,40}(uidai|e-?kyc)|e-?kyc of (the )?customer/], ['cust_decl', /customer[’'`]?s? declaration|declaration by (the )?customer/], ['agent_decl', /(agent|retailer|pos)[’'`]?s? declaration|declaration by (the )?(agent|retailer|pos)/], ['ref', /local reference/], ['pos', /point of sale|pos details|retailer details/]];
const CAF_TAB = { mobile: ['telephonenumber', 'mobileno', 'mobilenumber', 'msisdn', 'mobile', 'phonenumber', 'subscriberno', 'mdn', 'telephoneno', 'number', 'mobilenoallotted'], caf_no: ['cafno', 'cafserialno', 'cafnumber', 'cafserial', 'cafid'], name: ['nameofthesubscriber', 'subscribername', 'customername', 'name', 'nameofsubscriber', 'fullname'],
  father: ['fathershusbandsname', 'fathername', 'fathersname', 'fatherhusbandname', 'relationname', 'guardianname'], dob: ['dateofbirth', 'dob'], gender: ['gender', 'sex'], address: ['localaddress', 'address', 'presentaddress', 'subscriberaddress', 'customeraddress', 'installationaddress', 'residentialaddress'], addr_perm: ['permanentaddress'],
  alt: ['alternatephoneno', 'alternatenumber', 'alternatecontactnumber', 'alternatemobile', 'altno', 'contactnumber'], email: ['emailid', 'email', 'emailaddress'], imsi: ['imsino', 'imsi', 'imsinumber'], sim: ['simno', 'iccid', 'simnumber', 'simserialno'], operator: ['serviceprovider', 'operator', 'tsp'], circle: ['circle', 'lsa'],
  status: ['currentstatus', 'status'], conn_type: ['connectiontype', 'typeofconnection', 'prepaidpostpaid', 'subscribertype'], pos_name: ['posname', 'pointofsalename', 'pointofsale', 'retailername', 'dealername'], pos_code: ['poscode', 'retailercode', 'dealercode', 'posid', 'poscodeno'], pos_agent: ['posagent', 'posagentname', 'agentname'],
  pos_address: ['pointofsaleaddress', 'posaddress', 'retaileraddress', 'dealeraddress'], act_date: ['simactivationdate', 'activationdate', 'dateofactivation', 'activationdatetime', 'connectiondate'], act_time: ['simactivationtime', 'activationtime'], id_type: ['idproof', 'poitype', 'idprooftype', 'photoid', 'kyctype', 'proofofidentity'], id_no: ['idproofnumber', 'idproofno', 'poinumber', 'idnumber', 'aadhaarno', 'aadharno'], pin: ['pincode', 'pin'] };
/* PIN -> state: pinState() of the normaliser (08) */
const cafPin = s => { const m = String(s || '').match(/(?<!\d)([1-8]\d{5})(?!\d)/g); return m ? m[m.length - 1] : ''; };
const cafNorm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const cafMask = v => { const d = String(v || '').replace(/\s/g, ''); if (/^\d{12}$/.test(d)) return 'XXXX XXXX ' + d.slice(-4); if (/^\d{16}$/.test(d)) return 'VID XXXX ' + d.slice(-4); return String(v || '').replace(/\d(?=(?:\D*\d){4})/g, 'X'); };

/* ---------- PDF (text or OCR) -> words with positions ---------- */
async function cafPdfWords(buf, onProg) {
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: true }).promise; const pages = []; let ocr = 0;
  for (let p = 1; p <= Math.min(pdf.numPages, 12); p++) { onProg && onProg(`Reading page ${p} of ${pdf.numPages}`); const page = await pdf.getPage(p); const vp = page.getViewport({ scale: 1 }); const tc = await page.getTextContent();
    let it = tc.items.filter(i => i.str && i.str.trim()).map(i => { const t = pdfjsLib.Util.transform(vp.transform, i.transform); const h = Math.hypot(t[2], t[3]) || 8; return { s: i.str.replace(/\s+/g, ' ').trim(), x: t[4], y: t[5], w: i.width || i.str.length * h * .5, h }; });
    if (it.reduce((a, i) => a + i.s.length, 0) < 40) { ocr++; onProg && onProg(`Scanned page ${p} — reading the text (OCR)…`); const w = await ocrWorker(); const vp2 = page.getViewport({ scale: 2.4 }); const cv = document.createElement('canvas'); cv.width = vp2.width; cv.height = vp2.height; await page.render({ canvasContext: cv.getContext('2d'), viewport: vp2 }).promise;
      const r = await w.recognize(cv, {}, { blocks: true }); it = (r.data.words || []).filter(wd => wd.text.trim() && wd.confidence > 25).map(wd => ({ s: wd.text.trim(), x: wd.bbox.x0 / 2.4, y: wd.bbox.y1 / 2.4, w: (wd.bbox.x1 - wd.bbox.x0) / 2.4, h: (wd.bbox.y1 - wd.bbox.y0) / 2.4 || 8 })); }
    pages.push({ p, items: it }); }
  return { pages, ocr, n: pdf.numPages };
}
/* words -> lines -> segments (a segment = words close together on one line) */
function cafSegments(pages) {
  const segs = [];
  for (const pg of pages) { const its = pg.items.slice().sort((a, b) => a.y - b.y || a.x - b.x); const lines = [];
    for (const it of its) { const l = lines[lines.length - 1]; if (l && Math.abs(it.y - l.y) <= Math.max(2, .45 * (it.h || 8))) l.items.push(it); else lines.push({ y: it.y, items: [it] }); }
    lines.forEach((l, li) => { l.items.sort((a, b) => a.x - b.x); let cur = null;
      for (const it of l.items) { const gap = cur ? it.x - cur.x1 : 0; const lim = Math.max(10, 1.6 * (it.h || 8)); if (cur && gap < lim) { cur.t += ' ' + it.s; cur.x1 = it.x + it.w; } else { cur = { p: pg.p, li, y: l.y, x0: it.x, x1: it.x + it.w, t: it.s }; segs.push(cur); } } }); }
  return segs;
}
function cafFromSegs(segs, fullText) {
  const rec = {}; const used = new Set(); const low = s => s.toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim(); let sec = '';
  const isLabel = t => CAF_LBL.some(([, rx]) => rx.test(low(t)));
  const take = (k, v) => { v = String(v || '').replace(/^[\s:*\-–]+|[\s*]+$/g, '').trim(); if (!v || /^(na|n\/a|nil|null|-+|none|select)$/i.test(v)) return false; if (rec[k] == null) rec[k] = v; return true; };
  for (let i = 0; i < segs.length; i++) { const sg = segs[i]; const t = low(sg.t);
    for (const [k, rx] of CAF_SEC) if (rx.test(t)) sec = k;
    for (const [k0, rx] of CAF_LBL) { const m = t.match(rx); if (!m) continue;
      let k = k0; if ((k0 === 'date' || k0 === 'time') && ['pos_ekyc', 'cust_ekyc', 'cust_decl', 'agent_decl'].includes(sec)) k = sec + '_' + k0; else if (k0 === 'date' || k0 === 'time') continue;
      if (k0.startsWith('ref_') && sec !== 'ref') continue; if (rec[k] != null) continue;
      const after = sg.t.slice(m.index + m[0].length); if (take(k, after.split(/\s{3,}/)[0])) break;
      const nx = segs[i + 1]; if (nx && nx.p === sg.p && nx.li === sg.li && !isLabel(nx.t)) { if (take(k, nx.t)) { used.add(i + 1); break; } }
      const below = segs.filter((s2, j) => j > i && s2.p === sg.p && s2.li > sg.li && s2.li <= sg.li + 2 && s2.x0 < sg.x1 + 40 && s2.x1 > sg.x0 - 10 && !isLabel(s2.t));
      if (below[0]) take(k, below[0].t); break; } }
  if (!rec.mobile) { const m = fullText.match(/(?:mobile|msisdn)[^\d]{0,40}((?:\+?91[\s-]?)?[6-9]\d{9})/i); if (m) rec.mobile = m[1]; }
  if (/e-?kyc/i.test(fullText)) rec.process = 'e-KYC (Aadhaar)'; else if (/digital kyc|d-?kyc/i.test(fullText)) rec.process = 'Digital KYC (DKYC)';
  const op = CELLDB.opFromName(fullText.slice(0, 3000)); if (op) rec.operator = op;
  return rec;
}
const CAF_MON = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
const cafDT = (d, t) => { if (!d) return null; const mm = String(d).trim().match(/^(\d{1,2})[\/.\- ]([A-Za-z]{3})[A-Za-z]*[\/.\- ,]+(\d{4})$/); if (mm && !t && CAF_MON[mm[2].toUpperCase()]) return Date.UTC(+mm[3], CAF_MON[mm[2].toUpperCase()] - 1, +mm[1]); const m = String(d).trim().match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/) || String(d).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/); if (m && !t) { const [y, mo, da] = m[1].length === 4 ? [+m[1], +m[2], +m[3]] : [+m[3], +m[2], +m[1]]; if (y >= 1900 && y <= 2100 && mo >= 1 && mo <= 12 && da >= 1 && da <= 31) return Date.UTC(y, mo - 1, da); } const pd = parseDateTime(String(d).trim() + (t ? ' ' + String(t).trim() : '')); return pd && pd.ts ? pd.ts : null; };
function cafFinish(r, src) {
  const o = { id: rid(8), src, operator: r.operator || '', process: r.process || '', mobile: normPhone(String(r.mobile || '').replace(/\D/g, '').slice(-12)), cafNo: (r.caf_no || '').replace(/\s+/g, ''), status: r.status || '', connType: r.conn_type || '', imsi: String(r.imsi || '').replace(/\D/g, ''), sim: String(r.sim || '').replace(/[^0-9A-Za-z]/g, ''),
    name: (r.name || '').replace(/\s+/g, ' ').trim(), father: (r.father || '').trim(), gender: r.gender || '', dobTxt: r.dob || '', email: (r.email || '').trim(), profession: r.profession || '', pan: r.pan || '', nationality: r.nationality || '',
    idType: r.id_type || '', idNo: r.id_no ? cafMask(r.id_no) : '', tariff: r.tariff || '', payment: r.payment || '', prevSp: r.prev_sp || '', ackNo: r.ack_no || '',
    posName: (r.pos_name || '').trim(), posCode: (r.pos_code || '').trim(), posAgent: (r.pos_agent || '').trim(), posAddress: (r.pos_address || '').trim(), circle: r.circle || '' };
  const addr = [r.house, r.street, r.locality, r.city, r.district, r.state, r.pin].filter(Boolean).join(', '); o.address = (r.address || addr || '').replace(/!/g, ', ').replace(/\s+/g, ' ').trim(); o.addrPerm = (r.addr_perm || '').replace(/!/g, ', ').trim();
  o.pin = r.pin && /^\d{6}$/.test(String(r.pin).replace(/\D/g, '')) ? String(r.pin).replace(/\D/g, '') : cafPin(o.address); o.state = pinState(o.pin) || r.state || '';
  o.posPin = cafPin(o.posAddress); o.posState = pinState(o.posPin); const pp = String(o.posAddress + ' ' + (r.pos_phone || '')).match(/(?<!\d)[6-9]\d{9}(?!\d)/); o.posPhone = pp ? pp[0] : '';
  o.altNums = uniq((String(r.alt || '').match(/(?<!\d)(?:\+?91[\s-]?)?[6-9]\d{9}(?!\d)/g) || []).map(x => normPhone(x))).filter(x => x !== o.mobile);
  if (r.ref_name || r.ref_phone || r.ref_address) o.ref = { name: r.ref_name || '', phone: normPhone(r.ref_phone || ''), address: r.ref_address || '' };
  const dob = cafDT(r.dob); o.dob = dob; o.act = cafDT(r.act_date, r.act_time) || null;
  if (!o.act && r.cust_decl_date) o.act = cafDT(r.cust_decl_date, r.cust_decl_time);
  for (const k of ['pos_ekyc', 'cust_ekyc', 'cust_decl', 'agent_decl']) { const t = cafDT(r[k + '_date'], r[k + '_time']); if (t) o[k] = t; }
  if (dob && o.act) o.age = Math.floor((o.act - dob) / (365.2425 * 864e5));
  const cn = String(r.connections || ''); const nums = cn.match(/\d+/g); o.connections = cn; o.connectionsN = nums ? sum(nums.map(Number)) : 0;
  o.outstation = /outstation/i.test([o.connType, r.conn_type, r.status].join(' ')) || (!!o.addrPerm && !!o.address && pinState(cafPin(o.addrPerm)) && pinState(cafPin(o.addrPerm)) !== o.state);
  return o;
}
function cafRowsFromGrid(grid, src) {
  const rows = grid.rows || []; const norm = s => String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]/g, ''); const look = new Map(); for (const [f, syn] of Object.entries(CAF_TAB)) syn.forEach(s => look.set(s, f));
  let hi = -1, best = 0; for (let i = 0; i < Math.min(rows.length, 40); i++) { const n = (rows[i] || []).map(c => look.get(norm(cellText(c)))).filter(Boolean); const sc = new Set(n).size + (n.includes('mobile') ? 2 : 0) + (n.includes('name') ? 1 : 0); if (sc > best) { best = sc; hi = i; } }
  if (hi < 0 || best < 4) return [];
  const map = {}; (rows[hi] || []).forEach((c, j) => { const f = look.get(norm(cellText(c))); if (f && map[f] == null) map[f] = j; }); if (map.mobile == null || (map.name == null && map.address == null)) return [];
  const out = []; for (let i = hi + 1; i < rows.length; i++) { const r = rows[i] || []; const g = f => map[f] == null ? '' : cellText(r[map[f]]); const mob = normPhone(g('mobile')); if (!isMobile(mob)) continue;
    const o = {}; for (const f of Object.keys(map)) o[f] = g(f); o.mobile = mob; out.push(cafFinish(o, Object.assign({}, src, { row: (grid.rowRef && grid.rowRef[i] && grid.rowRef[i].row) || i + 1, sheet: grid.sheet }))); }
  return out;
}
async function cafRead(file, onProg) {
  const buf = await file.arrayBuffer(); const hash = await sha256Hex(buf); const src = { file: file.name, hash };
  if (/\.pdf$/i.test(file.name) || /^image\//.test(file.type)) {
    if (/^image\//.test(file.type)) { const w = await ocrWorker(); const r = await w.recognize(file, {}, { blocks: true }); const it = (r.data.words || []).filter(wd => wd.text.trim() && wd.confidence > 25).map(wd => ({ s: wd.text.trim(), x: wd.bbox.x0, y: wd.bbox.y1, w: wd.bbox.x1 - wd.bbox.x0, h: wd.bbox.y1 - wd.bbox.y0 || 8 })); const segs = cafSegments([{ p: 1, items: it }]); const rec = cafFinish(cafFromSegs(segs, segs.map(s => s.t).join('\n')), Object.assign(src, { ocr: true })); return rec.mobile || rec.name ? [rec] : []; }
    const W = await cafPdfWords(buf, onProg); const segs = cafSegments(W.pages); const text = segs.map(s => s.t).join('\n');
    const r = cafFinish(cafFromSegs(segs, text), Object.assign({}, src, { pages: W.n, ocr: W.ocr }));
    if (r.mobile && (r.name || r.address)) return [r];
    const g = await readGrids(file); const out = []; for (const gr of g.grids) out.push(...cafRowsFromGrid(gr, src)); if (out.length) return out;
    return r.mobile || r.name ? [r] : [];
  }
  const g = await readGrids(file, (f, msg) => onProg && onProg(msg || '')); const out = []; for (const gr of g.grids) out.push(...cafRowsFromGrid(gr, src)); return out;
}
/* ---------- checks for one CAF ---------- */
function cafChecks(o, all) {
  const c = S.cur; const out = []; const A = (lvl, t) => out.push({ lvl, t });
  if (o.age != null) { if (o.age < 18) A('FLAG', `Customer was ${o.age} at activation — below 18 (a SIM cannot be issued to a minor).`); else if (o.age < 21) A('WARN', `Young subscriber: ${o.age} years at activation — such SIMs are often bought for others (mule SIM). Ask the subscriber who uses it.`); else if (o.age >= 70) A('WARN', `Elderly subscriber (${o.age} years) — check the SIM is really used by this person.`); }
  if (o.outstation) { A('WARN', 'Outstation customer — the local reference and local address should be verified.'); if (!o.ref || !o.ref.phone) A('WARN', 'Outstation customer but no local reference recorded.'); }
  if (o.posState && o.state && o.posState !== o.state) A('FLAG', `SIM sold in another state: PoS in ${o.posState} (${o.posPin}), customer address in ${o.state} (${o.pin}).`);
  else if (o.posPin && o.pin && o.posPin.slice(0, 3) !== o.pin.slice(0, 3)) A('INFO', `SIM bought away from home: PoS PIN ${o.posPin}, customer PIN ${o.pin} (a different PIN area).`);
  if (o.cust_ekyc && o.act) { const d = o.act - o.cust_ekyc; if (d < 0) A('FLAG', 'SIM activated BEFORE the customer’s e-KYC time.'); else if (d > 864e5) A('WARN', `SIM activated ${(d / 864e5).toFixed(1)} days after the customer’s e-KYC.`); }
  if (o.act) { const h = new Date(o.act).getUTCHours(); if (h >= 22 || h < 6) A('WARN', `SIM activated at night (${fmtTime(o.act).slice(0, 5)}).`); }
  if (o.pos_ekyc && o.act && isoDate(o.pos_ekyc) !== isoDate(o.act)) A('WARN', `PoS agent’s e-KYC is dated ${fmtDate(o.pos_ekyc)} but the SIM was activated on ${fmtDate(o.act)} — ask the operator when / where the agent authenticated for this sale.`);
  if (o.connectionsN > 1) A('INFO', `Customer holds ${o.connectionsN} connections (all operators)${o.connections ? ': ' + o.connections : ''} — ask for the subscriber’s other numbers.`);
  if (o.posAgent && o.name && cafNorm(o.posAgent) === cafNorm(o.name)) A('FLAG', 'PoS agent and customer are the same person.');
  const cdr = c.telecom.cdr.filter(r => r.target === o.mobile);
  if (cdr.length) { const imsis = uniq(cdr.map(r => String(r.imsi || '').replace(/\D/g, '')).filter(Boolean));
    if (o.imsi && imsis.length) { if (imsis.includes(o.imsi)) A('INFO', `IMSI ${o.imsi} matches the SIM seen in the CDR.`); else A('FLAG', `IMSI in the CAF (${o.imsi}) is NOT in the CDR (${imsis.slice(0, 3).join(', ')}) — the SIM was replaced / swapped after this CAF. Ask the operator for the SIM-swap history.`); }
    const first = minOf(cdr.map(r => r.ts)); if (o.act && first < o.act - 864e5) A('WARN', `The CDR starts ${fmtDate(first)}, before this activation (${fmtDate(o.act)}) — the number was re-issued / ported / SIM changed. Ask for all CAFs of the number.`); }
  const inCdr = n => { const t = c.telecom.cdr.filter(r => r.other === n || r.target === n); return t.length ? { n: t.length, targets: uniq(t.map(r => r.target)) } : null; };
  for (const [k, lab] of [['altNums', 'alternate number'], ['posPhone', 'PoS phone'], ['refPhone', 'local reference phone']]) { const list = k === 'altNums' ? o.altNums : k === 'refPhone' ? (o.ref && o.ref.phone ? [o.ref.phone] : []) : (o.posPhone ? [o.posPhone] : []);
    for (const n of list) { const h = inCdr(n); if (h) A('FLAG', `The ${lab} ${n} is in the CDR of ${h.targets.join(', ')} (${h.n} records).`); } }
  for (const a of c.accts) if ((a.mobiles || []).concat(a.altMobiles || []).includes(o.mobile)) { const same = a.holder && o.name && cafNorm(a.holder).slice(0, 6) === cafNorm(o.name).slice(0, 6); A(same ? 'INFO' : 'WARN', `The number is registered in the bank KYC of ${a.acctNo} (${a.bank || ''}) in the name “${a.holder || '—'}”${same ? '' : ` — different from the CAF name “${o.name}”`}.`); }
  const ws = (all || []).filter(x => x !== o && x.posCode && x.posCode === o.posCode && x.act && o.act && Math.abs(x.act - o.act) <= 36e5); if (ws.length) A('WARN', `${ws.length} other SIM(s) of this case were activated by the same PoS within an hour (${ws.map(x => x.mobile).join(', ')}) — bulk sale.`);
  return out.sort((a, b) => ['FLAG', 'WARN', 'INFO'].indexOf(a.lvl) - ['FLAG', 'WARN', 'INFO'].indexOf(b.lvl));
}
function cafLinks(recs) {
  const G = [['Same PoS / retailer', r => r.posCode || cafNorm(r.posName)], ['Same PoS agent', r => cafNorm(r.posAgent)], ['Same customer name', r => cafNorm(r.name)], ['Same father / husband', r => cafNorm(r.father)], ['Same date of birth', r => r.dob ? isoDate(r.dob) : ''], ['Same address', r => cafNorm(r.address).slice(0, 40)], ['Same PIN code', r => r.pin], ['Same activation day', r => r.act ? isoDate(r.act) : ''], ['Same alternate number', null], ['Same SIM / IMSI', r => r.imsi]];
  const out = [];
  for (const [t, f] of G) { const m = new Map(); for (const r of recs) { const ks = f ? [f(r)] : r.altNums; for (const k of ks) { if (!k || String(k).length < 3) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(r); } }
    for (const [k, l] of m) { const nums = uniq(l.map(r => r.mobile)); if (nums.length >= 2) out.push({ t, v: t === 'Same PoS / retailer' ? (l[0].posName || '') + (l[0].posCode ? ' (' + l[0].posCode + ')' : '') : t === 'Same activation day' || t === 'Same date of birth' ? fmtDate(Date.parse(k + 'T00:00:00Z')) : t === 'Same address' ? l[0].address : t === 'Same customer name' ? l[0].name : t === 'Same father / husband' ? l[0].father : t === 'Same PoS agent' ? l[0].posAgent : String(k), nums }); } }
  return out;
}
function cafRequests(recs) {
  const out = []; const byPos = groupBy(recs.filter(r => r.posCode || r.posName), r => r.posCode || cafNorm(r.posName));
  for (const [, l] of byPos) { const r = l[0]; out.push({ to: (r.operator || 'Operator') + ' — PoS / retailer ' + (r.posName || '') + (r.posCode ? ' (' + r.posCode + ')' : ''), ask: 'All SIMs activated by this PoS and its agent(s) around the activation date; PoS KYC, the agent’s Aadhaar-authentication log, CCTV of the shop', why: l.length + ' SIM(s) of this case sold here' + (r.posAgent ? '; agent ' + r.posAgent : '') + (r.posAddress ? '; ' + r.posAddress : '') }); }
  for (const r of recs) { if (r.name) out.push({ to: r.operator || 'Operator of ' + r.mobile, ask: `All numbers in the name of ${r.name}${r.dobTxt ? ' (DOB ' + r.dobTxt + ')' : ''} / issued on the same Aadhaar / POI, with CAF and CDR; SIM-swap and re-issue history of ${r.mobile}; IPDR / CDR for the period of the offence`, why: 'CAF of ' + r.mobile + (r.cafNo ? ' (CAF ' + r.cafNo + ')' : '') });
    if (r.connectionsN > 1) out.push({ to: 'Other operators (' + (r.connections || '') + ')', ask: `Numbers held by ${r.name || r.mobile} with each operator, with CAF`, why: 'Customer declared other connections' }); }
  return out;
}
function cafAll() { const c = S.cur; const recs = c.work.caf || []; return recs.map(r => Object.assign(r, { checks: cafChecks(r, recs) })); }
async function cafImport(files, el) {
  const c = S.cur; c.work.caf = c.work.caf || []; let added = 0, rep = 0; const st = $('#cfSt', el);
  for (const f of files) { try { const recs = await cafRead(f, m => { if (st) st.textContent = f.name + ': ' + m; });
      if (!recs.length) { toast(f.name + ': no subscriber details found (need a CAF, or a sheet with Mobile and Name / Address columns).', 'warn', 7000); continue; }
      for (const r of recs) { const i = c.work.caf.findIndex(x => x.mobile && x.mobile === r.mobile && (x.cafNo || '') === (r.cafNo || '') && (x.name || '') === (r.name || '')); if (i >= 0) { c.work.caf[i] = Object.assign(r, { id: c.work.caf[i].id }); rep++; } else { c.work.caf.push(r); added++; }
        if (isMobile(r.mobile) && (r.name || r.address)) await CELLDB.saveSdr(r.mobile, { name: r.name, father: r.father, address: r.address, dob: r.dobTxt, altNo: r.altNums.join(', '), activated: r.act ? fmtDT(r.act) : '', imsi: r.imsi, operator: r.operator, email: r.email, idType: r.idType, idNo: r.idNo, pin: r.pin, src: 'CAF ' + f.name }); }
      audit('CAF imported', f.name + ' — ' + recs.length + ' subscriber(s), sha256 ' + (recs[0].src.hash || '').slice(0, 16)); }
    catch (e) { console.error(e); toast(f.name + ': ' + e.message, 'err', 7000); } }
  markDirty('work'); markDirty('telecom'); if (typeof CG !== 'undefined') CG.cache = null; if (typeof CDA !== 'undefined') CDA.cache = null; if (st) st.textContent = '';
  if (added + rep) toast(`${added} CAF(s) added${rep ? ', ' + rep + ' updated' : ''} — names now show in the CDR Analyzer`, 'ok', 5000); go('caf');
}
function cafDetail(r) {
  const F = [['Mobile', r.mobile], ['Operator', r.operator], ['KYC process', r.process], ['CAF No.', r.cafNo], ['Status', r.status], ['Connection type', r.connType], ['IMSI', r.imsi], ['SIM (ICCID)', r.sim], ['Customer name', r.name], ['Father / husband', r.father], ['Gender', r.gender], ['Date of birth', r.dobTxt + (r.age != null ? ' (' + r.age + ' years at activation)' : '')], ['Nationality', r.nationality], ['PAN', r.pan], ['ID proof', [r.idType, r.idNo].filter(Boolean).join(' · ')], ['Alternate numbers', r.altNums.join(', ')], ['E-mail', r.email], ['Profession', r.profession], ['Address', r.address], ['PIN / state', [r.pin, r.state].filter(Boolean).join(' · ')], ['Permanent address', r.addrPerm], ['Connections held', r.connections], ['Local reference', r.ref ? [r.ref.name, r.ref.phone, r.ref.address].filter(Boolean).join(' · ') : ''], ['Previous provider (MNP)', r.prevSp], ['PoS name', r.posName], ['PoS code', r.posCode], ['PoS agent', r.posAgent], ['PoS address', r.posAddress], ['PoS agent e-KYC', r.pos_ekyc ? fmtDT(r.pos_ekyc) : ''], ['Customer e-KYC', r.cust_ekyc ? fmtDT(r.cust_ekyc) : ''], ['Activation', r.act ? fmtDT(r.act) : ''], ['Acknowledgement No.', r.ackNo], ['Source', r.src.file + (r.src.row ? ' · row ' + r.src.row : '') + (r.src.ocr ? ' · OCR' : '')]].filter(x => x[1]);
  modal({ title: 'CAF · ' + esc(r.mobile) + (r.name ? ' · ' + esc(r.name) : ''), size: 'md', foot: false, body: `${(r.checks || []).map(x => `<div class="small" style="margin:3px 0">${badge(x.lvl, x.lvl === 'FLAG' ? 'red' : x.lvl === 'WARN' ? 'amber' : 'gray')} ${esc(x.t)}</div>`).join('')}<div class="kv2 small" style="margin-top:10px">${F.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>` });
}
VIEWS.caf = el => {
  const c = S.cur; const recs = cafAll(); const links = cafLinks(recs); const reqs = cafRequests(recs); const flags = sum(recs, r => r.checks.filter(x => x.lvl === 'FLAG').length), warns = sum(recs, r => r.checks.filter(x => x.lvl === 'WARN').length);
  const bulk = []; const byPos = groupBy(recs.filter(r => r.posCode && r.act), r => r.posCode); for (const [pc, l] of byPos) { l.sort((a, b) => a.act - b.act); let g = [l[0]]; for (let i = 1; i <= l.length; i++) { if (i < l.length && l[i].act - g[g.length - 1].act <= 36e5) g.push(l[i]); else { if (g.length >= 2) bulk.push({ pos: (g[0].posName || '') + ' (' + pc + ')', n: g.length, from: g[0].act, to: g[g.length - 1].act, nums: g.map(x => x.mobile) }); if (i < l.length) g = [l[i]]; } } }
  const tab = CAFV.tab; const q = CAFV.q.toUpperCase();
  const vis = recs.filter(r => (!q || JSON.stringify([r.mobile, r.name, r.father, r.address, r.posName, r.posCode, r.altNums, r.imsi]).toUpperCase().includes(q)) && (!CAFV.lvl || r.checks.some(x => x.lvl === CAFV.lvl)));
  const cols = [{ label: 'Mobile', html: r => `<span class="mono">${esc(r.mobile)}</span>`, x: r => r.mobile }, { label: 'Name', k: 'name' }, { label: 'Father / husband', k: 'father' }, { label: 'DOB / age', get: r => (r.dobTxt || '') + (r.age != null ? ' (' + r.age + ')' : '') }, { label: 'Address', get: r => r.address }, { label: 'ID', get: r => [r.idType, r.idNo].filter(Boolean).join(' ') }, { label: 'Alt. numbers', get: r => r.altNums.join(', ') }, { label: 'Activated', get: r => r.act ? fmtDT(r.act) : '' }, { label: 'PoS', get: r => [r.posName, r.posCode, r.posAgent].filter(Boolean).join(' · ') }, { label: 'Operator', k: 'operator' }, { label: 'Checks', html: r => r.checks.filter(x => x.lvl !== 'INFO').map(x => badge(x.lvl, x.lvl === 'FLAG' ? 'red' : 'amber')).join(' ') || '<span class="dim small">—</span>', x: r => r.checks.map(x => x.lvl + ': ' + x.t).join(' | ') }];
  const chkRows = recs.flatMap(r => r.checks.map(x => ({ r, x }))); const chkCols = [{ label: 'Level', html: o => badge(o.x.lvl, o.x.lvl === 'FLAG' ? 'red' : o.x.lvl === 'WARN' ? 'amber' : 'gray'), x: o => o.x.lvl }, { label: 'Mobile', get: o => o.r.mobile }, { label: 'Name', get: o => o.r.name }, { label: 'Observation', get: o => o.x.t }];
  const lkCols = [{ label: 'Link', k: 't' }, { label: 'Value', k: 'v' }, { label: 'Numbers', get: x => x.nums.join(', ') }, { label: 'Count', num: 1, get: x => x.nums.length }];
  const bkCols = [{ label: 'PoS', k: 'pos' }, { label: 'SIMs', num: 1, k: 'n' }, { label: 'From', get: x => fmtDT(x.from) }, { label: 'To', get: x => fmtDT(x.to) }, { label: 'Numbers', get: x => x.nums.join(', ') }];
  const rqCols = [{ label: 'To', k: 'to' }, { label: 'Ask for', k: 'ask' }, { label: 'Why', k: 'why' }];
  el.innerHTML = pageHead('CAF analysis', 'Customer Application Forms from the operators — e-KYC / D-KYC CAF PDFs (scanned ones are read by OCR) or subscriber-detail sheets. Each CAF is checked, and all CAFs of the case are compared.', `<button class="btn-p" id="cfUp">⇪ Add CAF / subscriber files</button><button id="cfX" ${recs.length ? '' : 'disabled'}>⇩ Excel</button><button id="cfP" ${recs.length ? '' : 'disabled'}>⇩ PDF (checks)</button>`) +
    `<div id="cfSt" class="small" style="margin-bottom:6px"></div><div class="grid g4" style="margin-bottom:12px">${kpi('CAFs', nfmt(recs.length), uniq(recs.map(r => r.operator).filter(Boolean)).join(', ') || 'subscribers')}${kpi('Red flags', nfmt(flags), 'minor, other state, SIM swap, link to CDR…', 'rgba(255,77,94,.35)')}${kpi('Warnings', nfmt(warns), 'young / elderly, night, outstation…', 'rgba(255,179,0,.35)')}${kpi('Links between CAFs', nfmt(links.length), bulk.length ? bulk.length + ' bulk sale(s) by one PoS' : 'same PoS, name, address…', 'rgba(179,136,255,.35)')}</div>` +
    (recs.length ? `<div class="tabs" style="margin-bottom:10px">${[['list', 'Subscribers (' + recs.length + ')'], ['checks', 'Checks (' + chkRows.length + ')'], ['links', 'Links (' + links.length + ')'], ['bulk', 'Bulk sales (' + bulk.length + ')'], ['req', 'Requests (' + reqs.length + ')']].map(([k, t]) => `<button class="tab ${tab === k ? 'on' : ''}" data-cft="${k}">${esc(t)}</button>`).join('')}</div><div class="card" id="cfB"></div>` : `<div class="card">${emptyState('No CAF yet. Add the CAF PDFs (or the operator’s subscriber-detail Excel / CSV). Aadhaar and ID numbers are kept as the last 4 digits only.')}<p class="small dim">Works with Airtel, Jio, Vi and BSNL e-KYC / D-KYC CAFs, scanned CAFs (OCR) and subscriber sheets / bulk dumps with columns such as Mobile, Name, Father name, Address, Date of birth, Activation date, PoS name, PoS code.</p></div>`);
  $('#cfUp', el).onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = '.pdf,.xlsx,.xls,.csv,.txt,.dat,image/*'; i.onchange = () => i.files.length && cafImport(Array.from(i.files), el); i.click(); };
  if (!recs.length) return;
  $$('[data-cft]', el).forEach(b => b.onclick = () => { CAFV.tab = b.dataset.cft; go('caf'); });
  const B = $('#cfB', el);
  if (tab === 'list') { B.innerHTML = `<div class="row" style="margin-bottom:8px;flex-wrap:wrap"><input id="cfQ" placeholder="Filter: number, name, address, PoS…" value="${esc(CAFV.q)}" style="width:280px"><select id="cfL"><option value="">All</option><option value="FLAG" ${CAFV.lvl === 'FLAG' ? 'selected' : ''}>With red flags</option><option value="WARN" ${CAFV.lvl === 'WARN' ? 'selected' : ''}>With warnings</option></select><span class="small dim">Click a row for every detail of the CAF.</span><span class="grow"></span><button class="btn-sm" id="cfReq">☏ Request CDR / CAF of the alternate numbers</button></div>${simpleTable(cols, vis, { maxH: 560, click: 1 })}`;
    bindRows(B, vis, r => cafDetail(r)); $('#cfQ', B).onchange = e => { CAFV.q = e.target.value; go('caf'); }; $('#cfL', B).onchange = e => { CAFV.lvl = e.target.value; go('caf'); };
    $('#cfReq', B).onclick = () => { IPR.tab = 'cdr'; go('reqform'); }; }
  else if (tab === 'checks') B.innerHTML = simpleTable(chkCols, chkRows, { maxH: 600, empty: 'No observation.' });
  else if (tab === 'links') B.innerHTML = simpleTable(lkCols, links, { maxH: 600, empty: 'The CAFs of this case share nothing (PoS, name, address, dates, alternate numbers, IMSI).' });
  else if (tab === 'bulk') B.innerHTML = simpleTable(bkCols, bulk, { maxH: 600, empty: 'No PoS sold two or more of these SIMs within an hour.' });
  else B.innerHTML = simpleTable(rqCols, reqs, { maxH: 600 }) + '<div class="row" style="margin-top:8px"><button class="btn-sm" id="cfReq2">☏ Make the CDR / CAF request proforma</button><button class="btn-sm" id="cfLet">✉ Other-recipient notice</button></div>';
  if ($('#cfReq2', B)) $('#cfReq2', B).onclick = () => { IPR.tab = 'cdr'; go('reqform'); }; if ($('#cfLet', B)) $('#cfLet', B).onclick = () => { LET.type = 'custom'; go('letters'); };
  $('#cfX', el).onclick = () => xlsxBook('CAF_analysis', [{ name: 'Subscribers', cols, rows: recs }, { name: 'Checks', cols: chkCols, rows: chkRows }, { name: 'Links', cols: lkCols, rows: links }, { name: 'Bulk sales', cols: bkCols, rows: bulk }, { name: 'Requests', cols: rqCols, rows: reqs }]);
  $('#cfP', el).onclick = () => exportTablePdf('CAF analysis — checks', chkCols, chkRows);
};
