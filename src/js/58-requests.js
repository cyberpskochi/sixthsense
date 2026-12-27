/* ============================ CDR · CAF · IP REQUESTS ============================
   1. The station's request proforma ("Application for Address/CAF, Call details with tower location /
      PTL / IMEI CDR of Mobile Phones / IP Address etc.") filled from the case: Word (the station's own
      file, filled by its row labels) and PDF.
   2. IP details request, ISP-wise: every login IP with its date and time, grouped by the ISP, written
      in each ISP's own Excel format (Airtel, Jio, Vi as given by the station; BSNL and others in the
      common layout), with one proforma per ISP and a ZIP of everything.
   3. Templates: any letter category can use the station's own Word letterpad / template or a
      letterhead image (kept encrypted on this device, per officer).                                 */
const TPLS = {
  loaded: false, map: {},
  async load() { if (this.loaded || !Vault.key) return; try { this.map = (await Vault.get('lettpl')) || {}; } catch (e) { console.warn('templates', e); this.map = {}; } this.loaded = true; },
  async save() { await Vault.put('lettpl', this.map); },
  get(k) { return (this.map || {})[k] || null; },
  /* the Word template / letterhead image used for a notice category: its own, else the station one ('*') */
  docxFor(type) { const own = this.get(type); if (own && own.docx) return own; const st = this.get('*'); return st && st.docx ? st : null; },
  imgFor(type) { const own = this.get(type); if (own && own.img) return own; const st = this.get('*'); return st && st.img ? st : null; },
  async put(k, patch) { await this.load(); const cur = Object.assign({}, this.get(k) || {}, patch, { at: nowStamp() }); Object.keys(cur).forEach(x => cur[x] == null && delete cur[x]); if (!cur.docx && !cur.img) delete this.map[k]; else this.map[k] = cur; await this.save(); }
};
const dmyT = ts => { const d = new Date(ts); return String(d.getUTCDate()).padStart(2, '0') + '/' + String(d.getUTCMonth() + 1).padStart(2, '0') + '/' + d.getUTCFullYear(); };
const hmsT = ts => { const d = new Date(ts); return [d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()].map(v => String(v).padStart(2, '0')).join(':'); };
const todayWall = () => Date.now() + 5.5 * 3600000;

/* ---------------- values for the proforma ---------------- */
function reqCaseVals() {
  const c = S.cur; const m = (c && c.meta) || {}; const lh = letterHead();
  const crime = String(m.crimeNo || '').trim(); const sec = String(m.sections || '').trim();
  const station = m.ps || lh.agency || 'Cyber Crime Police Station, Kochi City';
  let brief = String(m.brief || '').trim();
  if (!brief && c) { const fraud = (c.work.ncrp.length ? ncrpModel().fraud : 0) || sum(D().seeds || [], s => s.dr || 0);
    brief = [m.type && !/other/i.test(m.type) ? m.type : 'Cyber financial fraud', m.petitioner ? 'complaint of ' + m.petitioner : '', fraud ? 'amount Rs. ' + inr(fraud).replace('₹', '') + ' cheated' : '', m.ack ? 'NCRP Ack. No. ' + m.ack : ''].filter(Boolean).join(' — '); }
  return { station, fir: (crime || '__________') + (sec ? ' u/s ' + sec : ''), crimeNo: crime, sections: sec, reportDate: dmyT(todayWall()), occDate: m.occDate ? String(m.occDate).split('-').reverse().join('/') : '', occPlace: m.occPlace || '',
    complainant: m.petitioner || '', accused: m.accused || 'Unknown', io: m.io || '', brief, district: m.district || 'Ernakulam', place: m.reqPlace || (/kochi|ernakulam/i.test(station + ' ' + (m.district || '')) ? 'Kochi' : (m.district || '')), date: dmyT(todayWall()), agency: lh.agency };
}
const REQ_PURPOSE = {
  cdr: 'To find the persons in contact with the number, the places (tower locations) where it was used and the handset (IMEI), to identify and trace the accused.',
  caf: 'To identify the subscriber (name, address and ID proof given in the CAF) of the number used in the offence.',
  ip: 'To identify the subscriber who used each IP address at the date and time shown (logins used in the offence) — details of the IP addresses are in the attached Excel sheet.'
};
/* rules: the row label in the proforma -> the value */
function reqRules(v, o) {
  return [{ rx: /police\s*station|\bunit\b/i, v: v.station }, { rx: /ptn|fir|crime\s*no/i, v: v.fir }, { rx: /date\s*of\s*report/i, v: v.reportDate }, { rx: /date\s*of\s*occ/i, v: v.occDate }, { rx: /place\s*of\s*occ/i, v: v.occPlace },
    { rx: /complainant|petitioner/i, v: v.complainant }, { rx: /name\s*of\s*(the\s*)?accused|^accused/i, v: v.accused }, { rx: /investigat\w*\s*officer|\bI\.?O\b/i, v: v.io }, { rx: /brief/i, v: v.brief },
    { rx: /purpose/i, v: o.purpose }, { rx: /mobile|imei|land\s*(line|number)|ip\s*address|number\s*etc/i, v: o.items }, { rx: /period/i, v: o.period }];
}
async function proformaPkg() { await TPLS.load(); const own = TPLS.get('proforma'); return DOCX.open(own && own.docx ? own.docx : PROFORMA_DOCX_B64); }
/* o: { items, purpose, period, vals } -> filled Word document (Blob) */
async function proformaDocx(o) {
  const pkg = await proformaPkg(); const v = Object.assign(reqCaseVals(), o.vals || {});
  let doc = DOCX.get(pkg, 'word/document.xml');
  const lf = DOCX.labelFill(doc, reqRules(v, o)); doc = lf.xml;
  const vars = Object.assign({}, v, { purpose: o.purpose, items: o.items, numbers: o.items, period: o.period, cdrPeriod: o.period });
  doc = DOCX.fill(doc, vars);
  // "Date:" and "Place:" lines under the table
  doc = doc.replace(/(<w:t(?:\s[^>]*)?>)(\s*Date\s*:)(\s*)(<\/w:t>)/, (a, t, d, sp, e) => `${t}${d} ${xmlEsc(v.date)}${e}`);
  doc = doc.replace(/(<w:t(?:\s[^>]*)?>)(\s*Place\s*:)( *)([^<]*<\/w:t>)/, (a, t, p, sp, rest) => `${t}${p} ${xmlEsc(v.place)}${' '.repeat(Math.max(1, sp.length - v.place.length - 1))}${rest}`);
  DOCX.set(pkg, 'word/document.xml', doc);
  for (const p of DOCX.parts(pkg)) if (p !== 'word/document.xml') DOCX.set(pkg, p, DOCX.fill(DOCX.get(pkg, p), vars));
  return await DOCX.blob(pkg);
}
/* PDF in the same layout (the logos come from the proforma file) */
async function proformaPdfDocs(list) {
  const { jsPDF } = window.jspdf; const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true }); const W = pdf.internal.pageSize.getWidth(); const M = 54, F = 'helvetica';
  let logos = []; try { const pkg = await proformaPkg(); logos = pkg.order.filter(p => /^word\/media\/.+\.(jpe?g|png)$/i.test(p)).slice(0, 2).map(p => ({ src: 'data:image/' + (/png$/i.test(p) ? 'png' : 'jpeg') + ';base64,' + u8b64(pkg.files.get(p)), png: /png$/i.test(p) })); } catch (e) { console.warn(e); }
  list.forEach((o, n) => {
    if (n) pdf.addPage(); const v = Object.assign(reqCaseVals(), o.vals || {}); let y = 40;
    if (logos[0]) try { pdf.addImage(logos[0].src, logos[0].png ? 'PNG' : 'JPEG', M - 10, y - 8, 40, 45); } catch {}
    if (logos[1]) try { pdf.addImage(logos[1].src, logos[1].png ? 'PNG' : 'JPEG', W - M - 40, y - 8, 48, 48); } catch {}
    pdf.setFont(F, 'bold'); pdf.setFontSize(12.5); const tl = pdf.splitTextToSize('Application for Address/CAF, Call details with tower location/ PTL / IMEI CDR of Mobile Phones / IP Address etc.', W - 2 * M - 110);
    tl.forEach((s, i) => { pdf.text(s, W / 2, y + 8 + i * 15, { align: 'center' }); const tw = pdf.getTextWidth(s); pdf.setLineWidth(.7); pdf.line(W / 2 - tw / 2, y + 10 + i * 15, W / 2 + tw / 2, y + 10 + i * 15); }); y += 30 + tl.length * 15;
    const rows = [['Police Station / Unit', v.station], ['Ptn No. / FIR with Sec of Law', v.fir], ['Date of Report', v.reportDate], ['Date of Occurrence', v.occDate], ['Place of Occurrence', v.occPlace], ['Name of Complainant', v.complainant], ['Name of Accused', v.accused], ['Name of Investigation Officer', v.io], ['Brief of the case', v.brief], ['Purpose of CDR- (Strictly specify the necessity / relevancy of taking CDR/CAF etc. of each number in investigation while applying for CDR etc.)', o.purpose], ['Mobile/IMEI/ Land number etc.)', o.items], ['CDR Period', o.period]];
    pdf.autoTable({ startY: y, body: rows.map(r => [r[0], String(r[1] || '')]), theme: 'grid', margin: { left: M, right: M }, styles: { font: F, fontSize: 10, cellPadding: 5, lineColor: [0, 0, 0], lineWidth: .6, textColor: [0, 0, 0], valign: 'middle', minCellHeight: 20 }, columnStyles: { 0: { cellWidth: (W - 2 * M) * .39, fontStyle: 'bold' }, 1: { cellWidth: (W - 2 * M) * .61 } } });
    y = pdf.lastAutoTable.finalY + 22; pdf.setFont(F, 'bold'); pdf.setFontSize(10);
    [' 1) The CDR is being requested strictly for investigation purposes in connection with the aforementioned case.', ' 2) It is also certified that the target number does not belongs to a sitting MP/MLA.'].forEach(s => { pdf.splitTextToSize(s, W - 2 * M).forEach(l => { pdf.text(l, M, y); y += 13; }); });
    y += 16; pdf.text('Date: ' + v.date, M, y); y += 14; pdf.text('Place: ' + v.place, M, y); pdf.text('Submitted,', W / 2 - 10, y); y += 44;
    pdf.text('Investigation Officer with name', W - M - 190, y); y += 14; pdf.text('Police Station/ACP Office, Kochi City', W - M - 205, y); y += 40;
    pdf.text('Counter Signed by', M + 60, y); y += 14; pdf.setLineWidth(.6); pdf.rect(M + 60, y, 170, 40);
  });
  return pdf;
}

/* ---------------- IP rows and ISPs ---------------- */
const ISP_HINT = [
  ['Airtel', /^2401:4900:/i], ['Jio', /^2409:4[0-3]/i], ['Jio', /^2405:20[0-7]:/i], ['Vi', /^2402:3a80:/i], ['Vi', /^2402:8100:/i], ['Vi', /^2404:a800:/i], ['BSNL', /^2001:4490:/i],
  ['Jio', /^49\.(3[2-9]|[45]\d|6[0-3])\./], ['Jio', /^157\.(3[2-9]|4[0-9]|5[01])\./], ['Jio', /^152\.5[6-9]\./], ['Jio', /^136\.232\./],
  ['Airtel', /^106\.(19[2-9]|20\d|21\d|22[0-3])\./], ['Airtel', /^223\.(17[6-9]|18\d|19[01])\./], ['Airtel', /^182\.(6[4-9]|7\d)\./],
  ['Vi', /^42\.(10[4-9]|11[01])\./], ['Vi', /^49\.1[45]\./], ['Vi', /^1\.3[89]\./], ['Vi', /^27\.6[0-3]\./], ['Vi', /^106\.(6[6-9]|7[0-9])\./],
  ['BSNL', /^117\.(19[2-9]|2[0-5]\d)\./], ['BSNL', /^59\.(8[89]|9[0-5])\./], ['BSNL', /^61\.[0-3]\./], ['BSNL', /^218\.248\./]];
const ISP_NAMES = [['Jio', /jio|reliance/i], ['Airtel', /airtel|bharti/i], ['Vi', /vodafone|\bidea\b|\bvi\b|\bvil\b/i], ['BSNL', /bsnl|bharat sanchar/i], ['ACT Fibernet', /\bact\b|atria/i], ['Hathway', /hathway/i], ['Asianet', /asianet/i], ['Kerala Vision', /kerala\s*vision|kvbl/i], ['RailTel', /railtel|railwire/i], ['KFON', /kfon|kerala fibre/i], ['Tata', /tata/i], ['Excitel', /excitel/i]];
const ISP_FULL = { Jio: 'Reliance Jio Infocomm Ltd', Airtel: 'Bharti Airtel Ltd', Vi: 'Vodafone Idea Ltd (Vi)', BSNL: 'Bharat Sanchar Nigam Ltd (BSNL)' };
function ispOf(ip) {
  const inf = ((S.cur && S.cur.work.ipinfo) || {})[ip]; const nm = inf ? [inf.isp, inf.org, inf.owner, inf.netName].filter(Boolean).join(' ') : '';
  if (nm) { for (const [n, rx] of ISP_NAMES) if (rx.test(nm)) return { isp: n, how: 'looked up' }; return { isp: (inf.isp || inf.org || inf.owner).slice(0, 40), how: 'looked up' }; }
  for (const [n, rx] of ISP_HINT) if (rx.test(ip)) return { isp: n, how: 'address block' };
  return { isp: '', how: '' };
}
const IPR = { before: 5, after: 5, paste: '', tz: 'IST', src: { need: true, all: false, google: true, paste: true }, sel: null, ispOv: {}, port: true, tab: 'ip' };
function ipReqRows() {
  const c = S.cur; const out = []; const seen = new Set(); if (!c) return out;
  const add = (ip, ts, port, src, note) => { ip = normIP(ip); if (!ip || !ts || !isFinite(ts)) return; const cls = ipClass(ip); if (!['public', 'v6', 'cgnat'].includes(cls.t)) return; const k = ip + '@' + Math.round(ts / 1000); if (seen.has(k)) return; seen.add(k); out.push({ key: k, ip, ts, port: port || '', src, note: note || '', v6: ip.includes(':') }); };
  if (IPR.src.need || IPR.src.all) { let need = []; try { need = requisitions().ipdr; } catch (e) { console.warn(e); }
    for (const x of need) add(x.ip, x.ts, x.port, 'Bank login (IPDR needed)', (x.accts || []).map(id => (IX.acctById.get(id) || {}).acctNo || '').filter(Boolean).join(', '));
    if (IPR.src.all) for (const l of c.ip.logs) add(l.ip, l.ts, l.port, 'Bank login', ((IX.acctById.get(l.acctId) || {}).acctNo || '') + (l.channel ? ' · ' + l.channel : '')); }
  if (IPR.src.google) for (const g of ((c.work.google || {}).ips || [])) add(g.ip, g.ts, g.port, 'Google account', [g.acct, g.type].filter(Boolean).join(' · '));
  if (IPR.src.paste) for (const p of (c.work.ipPaste || [])) add(p.ip, p.ts, p.port, 'Typed / pasted', p.note);
  for (const r of out) { const h = ispOf(r.ip); r.isp = IPR.ispOv[r.ip] || h.isp || 'Unknown ISP'; r.how = IPR.ispOv[r.ip] ? 'chosen' : h.how; r.from = r.ts - IPR.before * 60000; r.to = r.ts + IPR.after * 60000; }
  return out.sort((a, b) => a.isp.localeCompare(b.isp) || a.ts - b.ts);
}
/* "2401:4900:1c2a::1  27-10-2026 09:40:12" lines -> rows (time as IST or UTC) */
function ipParsePaste(text, tz) {
  const rows = []; const bad = [];
  for (const ln of String(text || '').split(/\r?\n/)) { const s = ln.trim(); if (!s) continue;
    const v6 = s.match(/(?:[0-9a-f]{1,4}:){2,7}(?::?[0-9a-f]{1,4}){1,7}|(?:[0-9a-f]{1,4}:){1,7}:/i); const v4 = s.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/);
    const ip = v4 ? v4[0] : v6 ? v6[0] : ''; if (!ip) { bad.push(s); continue; }
    let rest = s.replace(ip, ' '); let port = ''; const pm = rest.match(/^\s*\]?:(\d{2,5})(?![\d\/.:-])/) || rest.match(/\bport\s*(?:no\.?)?\s*[:=]?\s*(\d{2,5})\b/i); if (pm && +pm[1] <= 65535) { port = +pm[1]; rest = rest.replace(pm[0], ' '); }
    rest = rest.replace(/\b(ist|utc|gmt|z)\b/gi, ' ').replace(/[|,;]+/g, ' ').trim(); const pd = parseDateTime(rest);
    if (!pd || !pd.ts) { bad.push(s); continue; } const ts = tz === 'UTC' || /\b(utc|gmt|z)\b/i.test(s) ? pd.ts + 5.5 * 3600000 : pd.ts;
    rows.push({ ip: normIP(ip), ts, port, note: s.slice(0, 80) }); }
  return { rows, bad };
}
/* ---------------- each ISP's Excel format ---------------- */
function ipXlsxSheets(isp, rows, withPort) {
  const ymd = ts => { const d = new Date(ts); return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(); };
  const hms6 = ts => hmsT(ts).replace(/:/g, ''); const sod = ts => { const d = new Date(ts); return d.getUTCHours() * 3600 + d.getUTCMinutes() * 60 + d.getUTCSeconds(); };
  const hasPort = withPort && rows.some(r => r.port);
  if (isp === 'Airtel') {
    const st = { h: { font: { name: 'Verdana', sz: 10, b: 1 }, border: 1, h: 'center', v: 'center', wrap: 1 }, n: { font: { name: 'Verdana', sz: 10 }, border: 1, h: 'center' }, ip: { font: { name: 'Verdana', sz: 10 }, border: 1 }, dt: { font: { name: 'Verdana', sz: 10 }, border: 1, h: 'center', v: 'center', fmt: 'dd/mmm/yyyy\\ hh:mm:ss' } };
    const head = ['SL NO', 'Search Value', 'From Date\n(dd-MMM-yyyy HH24:MI:SS)', 'To Date\n(dd-MMM-yyyy HH24:MI:SS)'].concat(hasPort ? ['Source Port'] : []).map(v => ({ v, st: 'h' }));
    return { styles: st, sheets: [{ name: 'Airtel', cols: [7.57, 48.57, 29.71, 29.71].concat(hasPort ? [13] : []), heights: { 1: 25.5 }, rows: [head].concat(rows.map((r, i) => [{ v: i + 1, t: 'n', st: 'n' }, { v: r.ip, st: 'ip' }, { v: r.from, t: 'd', st: 'dt' }, { v: r.to, t: 'd', st: 'dt' }].concat(hasPort ? [r.port ? { v: +r.port, t: 'n', st: 'n' } : { v: '', st: 'n' }] : []))) }] };
  }
  if (isp === 'Jio') {
    const st = { h: { font: { name: 'Calibri', sz: 12, b: 1, color: '000000' }, border: 1, h: 'center', v: 'center', wrap: 1 }, t: { font: { name: 'Calibri', sz: 11 }, border: 1, h: 'center' }, ip: { font: { name: 'Calibri', sz: 12, color: '000000' }, border: 1 }, d: { font: { name: 'Calibri', sz: 12 }, border: 1 }, tm: { font: { name: 'Calibri', sz: 12 }, border: 1, h: 'center', fmt: '@' } };
    const H = v => ({ v, st: 'h' });
    return { styles: st, sheets: [{ name: 'Jio', cols: [14, 50.14, 24.29, 11.29, 11.86, 9].concat(hasPort ? [12] : []), heights: { 1: 14.25, 2: 14.25 }, merges: ['A1:A2', 'B1:B2'].concat(hasPort ? ['G1:G2'] : []),
      rows: [[H('Type'), H('IP Address '), H(' Date'), H('Start time (24Hrs)'), H(' Date'), H('End Time(24Hrs)')].concat(hasPort ? [H('Source Port')] : []), [H(''), H(''), H('YYYMMDD'), H('HH:MM:SS'), H('YYYMMDD'), H('HH:MM:SS ')].concat(hasPort ? [H('')] : [])]
        .concat(rows.map(r => [{ v: r.v6 ? 'IPV6' : 'IPV4', st: 't' }, { v: r.ip, st: 'ip' }, { v: ymd(r.from), t: 'n', st: 'd' }, { v: hms6(r.from), st: 'tm' }, { v: ymd(r.to), t: 'n', st: 'd' }, { v: hms6(r.to), st: 'tm' }].concat(hasPort ? [r.port ? { v: +r.port, t: 'n', st: 't' } : { v: '', st: 't' }] : []))) }] };
  }
  if (isp === 'Vi') {
    const st = { h: { font: { name: 'Calibri', sz: 12, b: 1, color: '000000' }, border: 1, h: 'center', v: 'center', wrap: 1 }, n: { font: { name: 'Calibri', sz: 11 }, border: 1, h: 'center' }, ip: { font: { name: 'Arial', sz: 11, color: '000000' }, border: 1 }, d: { font: { name: 'Calibri', sz: 11, color: '000000' }, border: 1, h: 'center', v: 'center' }, tm: { font: { name: 'Calibri', sz: 11, color: '000000' }, border: 1, h: 'center', v: 'center', fmt: 'h:mm:ss' } };
    const H = v => ({ v, st: 'h' });
    return { styles: st, sheets: [{ name: 'Vi', cols: [8.43, 43.29, 13.71, 11.29, 11.86].concat(hasPort ? [12] : []), heights: { 1: 15.75, 2: 15.75, 3: 15.75 }, merges: ['A1:A3', 'B1:B3', 'C2:C3'].concat(hasPort ? ['F1:F3'] : []),
      rows: [[H('SL NO '), H('IP Address '), H('Date'), H('From '), H('To ')].concat(hasPort ? [H('Source Port')] : []), [H(''), H(''), H('DD:MM:YYYY'), H('(24Hrs)'), H('(24Hrs)')].concat(hasPort ? [H('')] : []), [H(''), H(''), H(''), H('HH:MM:SS'), H('HH:MM: SS ')].concat(hasPort ? [H('')] : [])]
        .concat(rows.map((r, i) => [{ v: i + 1, t: 'n', st: 'n' }, { v: r.ip, st: 'ip' }, { v: dmyT(r.from).replace(/\//g, '.'), st: 'd' }, { v: sod(r.from), t: 'tm', st: 'tm' }, { v: sod(r.to), t: 'tm', st: 'tm' }].concat(hasPort ? [r.port ? { v: +r.port, t: 'n', st: 'n' } : { v: '', st: 'n' }] : []))) }] };
  }
  // BSNL and every other ISP: the common layout
  const st = { h: { font: { name: 'Calibri', sz: 12, b: 1 }, border: 1, h: 'center', v: 'center', wrap: 1 }, n: { font: { name: 'Calibri', sz: 11 }, border: 1, h: 'center' }, ip: { font: { name: 'Calibri', sz: 11 }, border: 1 } };
  const H = v => ({ v, st: 'h' }); const other = isp !== 'BSNL';
  return { styles: st, sheets: [{ name: String(isp || 'ISP').slice(0, 28), cols: [8, 44].concat(other || hasPort ? [12] : [], [16, 15, 15]), heights: { 1: 30 },
    rows: [[H('Sl No.'), H('IP Address')].concat(other || hasPort ? [H('Source Port')] : [], [H('Date\n(DD-MM-YYYY)'), H('From Time IST\n(HH:MM:SS)'), H('To Time IST\n(HH:MM:SS)')])]
      .concat(rows.map((r, i) => [{ v: i + 1, t: 'n', st: 'n' }, { v: r.ip, st: 'ip' }].concat(other || hasPort ? [r.port ? { v: +r.port, t: 'n', st: 'n' } : { v: '', st: 'n' }] : [], [{ v: dmyT(r.from).replace(/\//g, '-'), st: 'n' }, { v: hmsT(r.from), st: 'n' }, { v: hmsT(r.to), st: 'n' }]))) }] };
}
async function ipXlsxBlob(isp, rows) { const x = ipXlsxSheets(isp, rows, IPR.port); return await XLS.build(x.sheets, x.styles); }
function ipItemsText(isp, rows) {
  const list = rows.slice(0, 8).map((r, i) => `${i + 1}. ${r.ip}${r.port ? ' (port ' + r.port + ')' : ''} — ${dmyT(r.from)} ${hmsT(r.from)} to ${dmyT(r.to) === dmyT(r.from) ? '' : dmyT(r.to) + ' '}${hmsT(r.to)} IST`);
  return `IP address details — ${rows.length} IP address${rows.length > 1 ? 'es' : ''} of ${ISP_FULL[isp] || isp} (list attached as Excel sheet):\n` + list.join('\n') + (rows.length > 8 ? `\n… and ${rows.length - 8} more in the Excel sheet` : '');
}
function ipPeriodText(rows) { const a = minOf(rows.map(r => r.from)), b = maxOf(0, rows.map(r => r.to)); return `From ${dmyT(a)} ${hmsT(a)} to ${dmyT(b)} ${hmsT(b)} IST (each IP with its own time in the Excel sheet)`; }

/* ---------------- CDR / CAF numbers ---------------- */
const CDRQ = { fmt: 'all', purpose: '' };
function cdrReqList() {
  const c = S.cur; const w = c.work.cdrReq = c.work.cdrReq || { rows: [] }; const have = new Set(c.telecom.cdr.map(r => r.target));
  const by = new Map(w.rows.map(r => [r.num, r]));
  const sug = []; try { for (const x of requisitions().cdr) sug.push({ num: x.num, why: x.links || 'Linked to the case', on: true }); } catch (e) { console.warn(e); }
  for (const t of uniq(c.telecom.cdr.map(r => r.target))) sug.push({ num: t, why: 'CDR already in the case — for CAF / a longer period', on: false });
  for (const cf of (c.work.caf || [])) { for (const a of (cf.altNums || [])) if (isMobile(a)) sug.push({ num: a, why: 'Alternate number in the CAF of ' + cf.mobile, on: true }); }
  for (const p of ((c.work.google || {}).phones || [])) if (isMobile(p.num)) sug.push({ num: p.num, why: 'Phone on Google account ' + (p.acct || ''), on: true });
  const def = cdrReqDefaultPeriod(); const fresh = sug.filter(s => !by.has(s.num)); const many = uniq(fresh.map(s => s.num)).length > 12;
  for (const s of sug) if (!by.has(s.num)) { const r = { num: s.num, kind: /^\d{14,16}$/.test(s.num) ? 'imei' : 'mobile', why: s.why, on: s.on && !have.has(s.num) && !many, cdr: !have.has(s.num), caf: true, imei: false, ptl: false, from: def.from, to: def.to, auto: true }; w.rows.push(r); by.set(s.num, r); }
  return w.rows;
}
function cdrReqDefaultPeriod() {
  const c = S.cur; let first = null; try { const d = D(); const t = (d.seeds || []).map(s => s.ts).concat(c.work.ncrp.map(r => r.ts)).filter(x => x && isFinite(x)); if (t.length) first = minOf(t); } catch {}
  const to = todayWall(); const from = (first || to) - 30 * 864e5; return { from: isoDate(from), to: isoDate(to) };
}
function cdrReqItems(rows) {
  const op = num => { const m = (S.cur.telecom.meta || {})[num] || {}; const s = (m.sdr || {}); return m.op || s.operator || ''; };
  return rows.map((r, i) => { const need = [r.cdr ? (r.kind === 'imei' ? 'IMEI CDR' : 'CDR with tower location') : '', r.caf ? 'CAF / subscriber details' : '', r.imei ? 'IMEI CDR of the handsets used' : '', r.ptl ? 'Present tower location (PTL)' : ''].filter(Boolean).join(', ');
    const o = op(r.num); return `${rows.length > 1 ? (i + 1) + '. ' : ''}${r.kind === 'imei' ? 'IMEI ' : r.kind === 'land' ? 'Landline ' : ''}${r.num}${o ? ' (' + o + ')' : ''} — ${need || 'CDR'}`; }).join('\n');
}
function cdrReqPeriod(rows) { const f = minOf(rows.map(r => Date.parse(r.from) || Infinity)), t = maxOf(0, rows.map(r => Date.parse(r.to) || 0)); if (!isFinite(f) || !t) return ''; const same = rows.every(r => r.from === rows[0].from && r.to === rows[0].to); return `From ${dmyT(f)} to ${dmyT(t)}` + (same || rows.length < 2 ? '' : ' (see each number)') ; }
function cdrReqPurpose(rows) { if (CDRQ.purpose) return CDRQ.purpose; const anyCdr = rows.some(r => r.cdr || r.imei || r.ptl), anyCaf = rows.some(r => r.caf); return [anyCdr ? REQ_PURPOSE.cdr : '', anyCaf ? REQ_PURPOSE.caf : ''].filter(Boolean).join(' '); }

/* ---------------- the page ---------------- */
VIEWS.reqform = async el => {
  const c = S.cur; await TPLS.load(); const own = TPLS.get('proforma'); const v = reqCaseVals();
  const tab = IPR.tab === 'cdr' ? 'cdr' : 'ip';
  el.innerHTML = pageHead('CDR · CAF · IP requests', 'Your station’s request proforma filled from the case — Word and PDF. IP details go ISP-wise, each ISP in its own Excel format.', `<button id="rqUp" class="btn-p">⇪ Upload proforma template</button><button id="rqDl" class="btn-sm">⇩ Proforma template (Word)</button><button id="rqTpl" class="btn-sm">⚙ Template options</button>`) +
    `<div class="card" style="margin-bottom:12px"><div class="row sb" style="flex-wrap:wrap;gap:8px"><div class="small">Proforma: <b>${own && own.docx ? 'your template — ' + esc(own.name || 'Word file') : 'Kochi City revised proforma (built in)'}</b>${own && own.docx ? ' <a href="#" id="rqBuilt">use the built-in again</a>' : ''}</div><button class="btn-sm" id="rqCase">✎ Case details in the proforma</button></div>
      <div class="kv2 small" style="margin-top:8px"><div><span>Police Station / Unit</span><b>${esc(v.station)}</b></div><div><span>FIR / Ptn with Sec</span><b>${esc(v.fir)}</b></div><div><span>Date of occurrence</span><b>${esc(v.occDate || '—')}</b></div><div><span>Place of occurrence</span><b>${esc(v.occPlace || '—')}</b></div><div><span>Complainant</span><b>${esc(v.complainant || '—')}</b></div><div><span>Accused</span><b>${esc(v.accused)}</b></div><div><span>Investigation Officer</span><b>${esc(v.io || '—')}</b></div><div><span>Brief</span><b>${esc(v.brief || '—')}</b></div></div></div>
    <div class="tabs" style="margin-bottom:10px"><button class="tab ${tab === 'ip' ? 'on' : ''}" data-rt="ip">🌐 IP details request (ISP-wise)</button><button class="tab ${tab === 'cdr' ? 'on' : ''}" data-rt="cdr">☏ CDR / CAF request</button></div><div id="rqB"></div>`;
  $$('[data-rt]', el).forEach(b => b.onclick = () => { IPR.tab = b.dataset.rt; go('reqform'); });
  $('#rqTpl', el).onclick = () => tplDialog('proforma'); $('#rqUp', el).onclick = () => tplPick('proforma', () => go('reqform')); $('#rqDl', el).onclick = () => tplDownload('proforma').catch(e => toast(e.message, 'err'));
  $('#rqCase', el).onclick = () => reqCaseEdit(); if ($('#rqBuilt', el)) $('#rqBuilt', el).onclick = async e => { e.preventDefault(); delete TPLS.map.proforma; await TPLS.save(); audit('Template removed', 'proforma'); go('reqform'); };
  const B = $('#rqB', el); if (tab === 'ip') reqIpTab(B); else reqCdrTab(B);
};
function reqCaseEdit() {
  const m = S.cur.meta; const lh = letterHead();
  const md = modal({ title: 'Case details used in the proforma', size: 'md', body: `<div class="grid g2"><label class="f">Police Station / Unit<input id="pqPs" value="${esc(m.ps || lh.agency || '')}"></label><label class="f">FIR / Crime No.<input id="pqCr" value="${esc(m.crimeNo || '')}"></label>
      <label class="f" style="grid-column:1/-1">Sections of law<input id="pqSec" value="${esc(m.sections || '')}"></label><label class="f">Date of occurrence<input id="pqOd" type="date" value="${esc(m.occDate || '')}"></label><label class="f">Place of occurrence<input id="pqOp" value="${esc(m.occPlace || '')}"></label>
      <label class="f">Name of complainant<input id="pqPet" value="${esc(m.petitioner || '')}"></label><label class="f">Name of accused<input id="pqAc" value="${esc(m.accused || '')}" placeholder="Unknown"></label><label class="f">Investigation Officer<input id="pqIo" value="${esc(m.io || '')}"></label><label class="f">Place (at the bottom)<input id="pqPl" value="${esc(reqCaseVals().place)}"></label>
      <label class="f" style="grid-column:1/-1">Brief of the case<textarea id="pqBr" rows="3" placeholder="Leave empty to write it from the case">${esc(m.brief || '')}</textarea></label></div>`, foot: '<button data-c>Cancel</button><button class="btn-p" id="pqOk">Save</button>' });
  $('[data-c]', md.el).onclick = () => md.close();
  $('#pqOk', md.el).onclick = () => { const g = id => $(id, md.el).value.trim(); Object.assign(m, { ps: g('#pqPs'), crimeNo: g('#pqCr'), sections: g('#pqSec'), occDate: g('#pqOd'), occPlace: g('#pqOp'), petitioner: g('#pqPet'), accused: g('#pqAc'), io: g('#pqIo'), reqPlace: g('#pqPl'), brief: g('#pqBr') }); markDirty('meta'); const i = S.index.findIndex(x => x.id === m.id); if (i >= 0) S.index[i] = caseSummary(S.cur); refreshCaseHead(); md.close(); audit('Edited proforma case details'); go('reqform'); };
}
function reqIpTab(B) {
  const c = S.cur; const rows = ipReqRows(); if (!IPR.sel) IPR.sel = new Set(rows.map(r => r.key)); for (const r of rows) if (!IPR.seen || !IPR.seen.has(r.key)) IPR.sel.add(r.key); IPR.seen = new Set(rows.map(r => r.key));
  const chosen = rows.filter(r => IPR.sel.has(r.key)); const byIsp = groupBy(chosen, r => r.isp);
  const cnt = k => { const keep = IPR.src; IPR.src = { need: k === 'need', all: k === 'all', google: k === 'google', paste: k === 'paste' }; const n = ipReqRows().length; IPR.src = keep; return n; };
  const ISPS = ['Jio', 'Airtel', 'Vi', 'BSNL', 'ACT Fibernet', 'Hathway', 'Asianet', 'Kerala Vision', 'RailTel', 'KFON', 'Tata', 'Excitel'];
  B.innerHTML = `<div class="grid g2" style="margin-bottom:12px"><div class="card"><h3 style="margin-top:0">1 · Which IPs</h3>
      <label class="row small"><input type="checkbox" data-src="need" ${IPR.src.need ? 'checked' : ''}> Bank logins that still need IPDR <b>(${cnt('need')})</b></label>
      <label class="row small"><input type="checkbox" data-src="all" ${IPR.src.all ? 'checked' : ''}> Every public IP in the bank login logs <b>(${cnt('all')})</b></label>
      <label class="row small"><input type="checkbox" data-src="google" ${IPR.src.google ? 'checked' : ''}> Google account logins (Google data page) <b>(${cnt('google')})</b></label>
      <label class="row small"><input type="checkbox" data-src="paste" ${IPR.src.paste ? 'checked' : ''}> IPs you typed or pasted <b>(${(c.work.ipPaste || []).length})</b></label>
      <div class="row" style="margin-top:8px;gap:10px;flex-wrap:wrap"><label class="f" style="margin:0">Minutes before<select id="iqB">${[0, 1, 2, 3, 5, 10, 15, 30, 60].map(x => `<option ${x === IPR.before ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label class="f" style="margin:0">Minutes after<select id="iqA">${[0, 1, 2, 3, 5, 10, 15, 30, 60].map(x => `<option ${x === IPR.after ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label class="row small" style="align-self:end"><input type="checkbox" id="iqP" ${IPR.port ? 'checked' : ''}> Add the source port column when known</label></div>
      <div class="small dim" style="margin-top:6px">From / To time = the login time minus / plus these minutes. Every time is IST.</div></div>
    <div class="card"><h3 style="margin-top:0">2 · Type or paste IPs</h3><textarea id="iqT" rows="4" style="width:100%;font-family:var(--mono);font-size:13px" placeholder="One per line: IP  date  time   e.g.\n2401:4900:1c2a:5d10::7  27/10/2026 09:40:12\n49.36.12.8:51234  27-10-2026 21:05">${esc(IPR.paste)}</textarea>
      <div class="row" style="margin-top:6px;flex-wrap:wrap"><label class="f" style="margin:0">Time given in<select id="iqTz"><option value="IST" ${IPR.tz === 'IST' ? 'selected' : ''}>IST</option><option value="UTC" ${IPR.tz === 'UTC' ? 'selected' : ''}>UTC / GMT (Google, WhatsApp, Meta)</option></select></label><button class="btn-sm btn-p" id="iqAdd">＋ Add these</button>${(c.work.ipPaste || []).length ? '<button class="btn-sm btn-d" id="iqClr">Clear typed IPs</button>' : ''}</div></div></div>
    <div class="card" style="margin-bottom:12px"><div class="row sb" style="flex-wrap:wrap;gap:8px"><h3 style="margin:0">3 · ISP-wise requests <span class="dim small">${chosen.length} of ${rows.length} IPs ticked</span></h3><div class="row"><button class="btn-sm" id="iqLook">⌕ Look up ISPs online</button><button class="btn-p" id="iqZip" ${chosen.length ? '' : 'disabled'}>⇩ All ISPs (ZIP: Excel + proforma)</button></div></div>
      <div class="grid g4" style="margin-top:10px">${Array.from(byIsp.entries()).map(([isp, l]) => `<div class="card" style="padding:10px"><b>${esc(ISP_FULL[isp] || isp)}</b><div class="small dim">${l.length} IP${l.length > 1 ? 's' : ''} · ${['Jio', 'Airtel', 'Vi'].includes(isp) ? isp + ' format' : isp === 'BSNL' ? 'BSNL format' : 'common format'}</div><div class="row" style="flex-wrap:wrap;margin-top:6px;gap:4px"><button class="btn-sm btn-p" data-ix="${esc(isp)}">⇩ Excel</button><button class="btn-sm" data-iw="${esc(isp)}">⇩ Proforma (Word)</button><button class="btn-sm" data-ip="${esc(isp)}">⇩ PDF</button></div></div>`).join('') || '<div class="small dim">No IPs ticked yet.</div>'}</div></div>
    <div class="card"><div class="row sb"><h3 style="margin:0">IPs</h3><div class="row"><button class="btn-sm" id="iqAll">Tick all</button><button class="btn-sm" id="iqNone">Untick all</button></div></div><div class="tbl-wrap" style="max-height:480px;margin-top:8px"><table class="tbl"><thead><tr><th></th><th>IP address</th><th>Port</th><th>Login (IST)</th><th>From – To</th><th>From</th><th>ISP</th></tr></thead><tbody>${rows.map(r => `<tr><td><input type="checkbox" data-ik="${esc(r.key)}" ${IPR.sel.has(r.key) ? 'checked' : ''}></td><td class="mono">${esc(r.ip)}</td><td class="mono">${esc(r.port || '')}</td><td class="mono">${fmtDT(r.ts)}</td><td class="mono small">${hmsT(r.from)} – ${hmsT(r.to)}</td><td class="small">${esc(r.src)}${r.note ? '<div class="dim">' + esc(r.note) + '</div>' : ''}</td><td><select data-isp="${esc(r.ip)}" class="small">${uniq(ISPS.concat([r.isp])).map(x => `<option ${x === r.isp ? 'selected' : ''}>${esc(x)}</option>`).join('')}<option value="">Other…</option></select> <span class="dim small">${esc(r.how || '')}</span></td></tr>`).join('') || `<tr><td colspan="7" class="dim" style="padding:14px">No IP with a time yet. Upload the bank login IP logs (Case → Login IP), load Google data, or type the IPs above.</td></tr>`}</tbody></table></div>
      <p class="small dim" style="margin:8px 0 0">The ISP is taken from the online look-up when done, else from the address block of the IP (likely — confirm with “Look up ISPs online”). Jio, Airtel and Vi files follow the station’s formats; BSNL and other ISPs use the common format.</p></div>`;
  $$('[data-src]', B).forEach(x => x.onchange = () => { IPR.src[x.dataset.src] = x.checked; go('reqform'); });
  $('#iqB', B).onchange = e => { IPR.before = +e.target.value; go('reqform'); }; $('#iqA', B).onchange = e => { IPR.after = +e.target.value; go('reqform'); }; $('#iqP', B).onchange = e => { IPR.port = e.target.checked; };
  $('#iqTz', B).onchange = e => { IPR.tz = e.target.value; };
  $('#iqAdd', B).onclick = () => { IPR.paste = $('#iqT', B).value; const p = ipParsePaste(IPR.paste, $('#iqTz', B).value); if (!p.rows.length) return toast('No line had an IP with a date and time. Example: 49.36.12.8 27/10/2026 21:05:10', 'warn', 6000);
    c.work.ipPaste = (c.work.ipPaste || []).concat(p.rows); markDirty('work'); IPR.paste = p.bad.join('\n'); toast(p.rows.length + ' IP(s) added' + (p.bad.length ? ' · ' + p.bad.length + ' line(s) not understood (left in the box)' : ''), p.bad.length ? 'warn' : 'ok', 5000); go('reqform'); };
  if ($('#iqClr', B)) $('#iqClr', B).onclick = () => { c.work.ipPaste = []; markDirty('work'); go('reqform'); };
  $$('[data-ik]', B).forEach(x => x.onchange = () => { if (x.checked) IPR.sel.add(x.dataset.ik); else IPR.sel.delete(x.dataset.ik); go('reqform'); });
  $('#iqAll', B).onclick = () => { rows.forEach(r => IPR.sel.add(r.key)); go('reqform'); }; $('#iqNone', B).onclick = () => { IPR.sel.clear(); go('reqform'); };
  $$('[data-isp]', B).forEach(s => s.onchange = async () => { let v = s.value; if (!v) { const r = await promptBox('ISP name', [{ label: 'ISP / provider', value: '' }]); if (!r || !r[0].trim()) return go('reqform'); v = r[0].trim(); } IPR.ispOv[s.dataset.isp] = v; go('reqform'); });
  $('#iqLook', B).onclick = async () => { const ips = uniq(rows.map(r => r.ip)).filter(ip => ['public', 'v6'].includes(ipClass(ip).t)); if (!ips.length) return toast('No public IP to look up', 'warn');
    if (!await confirmBox('Look up ISPs', `Only these <b>${ips.length}</b> IP addresses are sent to ipwho.is and APNIC RDAP — no names, accounts or times. Continue?`, 'Look up')) return; const b = $('#iqLook', B); b.disabled = true; const r = await ipLookupOnline(ips, (i, n) => { b.textContent = `Looking up ${i}/${n}…`; }); audit('IP lookup (requests)', ips.length + ' IPs'); toast(`Looked up ${r.ok}${r.fail ? ', ' + r.fail + ' failed' : ''}`, r.fail ? 'warn' : 'ok'); go('reqform'); };
  const nm = (isp, ext) => `${CONFIG.FILE_PREFIX}_${fileSafe(c.meta.id)}_IP_request_${fileSafe(isp)}.${ext}`;
  $$('[data-ix]', B).forEach(b => b.onclick = async () => { const isp = b.dataset.ix; downloadBlob(await ipXlsxBlob(isp, byIsp.get(isp)), nm(isp, 'xlsx')); audit('IP request Excel', isp + ' ' + byIsp.get(isp).length + ' IPs'); });
  $$('[data-iw]', B).forEach(b => b.onclick = async () => { const isp = b.dataset.iw; const l = byIsp.get(isp); try { downloadBlob(await proformaDocx({ items: ipItemsText(isp, l), purpose: REQ_PURPOSE.ip, period: ipPeriodText(l) }), nm(isp, 'docx')); audit('IP request proforma (Word)', isp); } catch (e) { console.error(e); toast(e.message, 'err'); } });
  $$('[data-ip]', B).forEach(b => b.onclick = async () => { const isp = b.dataset.ip; const l = byIsp.get(isp); try { (await proformaPdfDocs([{ items: ipItemsText(isp, l), purpose: REQ_PURPOSE.ip, period: ipPeriodText(l) }])).save(nm(isp, 'pdf')); audit('IP request proforma (PDF)', isp); } catch (e) { console.error(e); toast(e.message, 'err'); } });
  $('#iqZip', B).onclick = async () => { try { const files = [], list = [['ISP', 'IP address', 'Port', 'Login (IST)', 'From (IST)', 'To (IST)', 'Source', 'Details']];
    for (const [isp, l] of byIsp) { const f = fileSafe(isp); files.push({ name: `${f}/IP_request_${f}.xlsx`, data: new Uint8Array(await (await ipXlsxBlob(isp, l)).arrayBuffer()) });
      files.push({ name: `${f}/Proforma_${f}.docx`, data: new Uint8Array(await (await proformaDocx({ items: ipItemsText(isp, l), purpose: REQ_PURPOSE.ip, period: ipPeriodText(l) })).arrayBuffer()) });
      files.push({ name: `${f}/Proforma_${f}.pdf`, data: new Uint8Array((await proformaPdfDocs([{ items: ipItemsText(isp, l), purpose: REQ_PURPOSE.ip, period: ipPeriodText(l) }])).output('arraybuffer')) });
      l.forEach(r => list.push([isp, r.ip, r.port || '', fmtDT(r.ts), fmtDT(r.from), fmtDT(r.to), r.src, r.note])); }
    files.push({ name: '00_ALL_IPS.csv', data: OZIP.enc('\ufeff' + list.map(r => r.map(x => '"' + String(safeCell(x)).replace(/"/g, '""') + '"').join(',')).join('\r\n')) });
    downloadBlob(zipStore(files), `${CONFIG.FILE_PREFIX}_${fileSafe(c.meta.id)}_IP_requests_ISPwise.zip`); audit('IP requests ZIP', byIsp.size + ' ISPs, ' + chosen.length + ' IPs'); toast(`${byIsp.size} ISP request(s) saved in one ZIP`, 'ok'); } catch (e) { console.error(e); toast('ZIP failed: ' + e.message, 'err'); } };
}
function reqCdrTab(B) {
  const c = S.cur; const rows = cdrReqList(); const on = rows.filter(r => r.on);
  B.innerHTML = `<div class="card" style="margin-bottom:12px"><div class="row sb" style="flex-wrap:wrap;gap:8px"><h3 style="margin:0">Numbers / IMEIs <span class="small dim">${on.length} ticked</span></h3><div class="row" style="flex-wrap:wrap"><input id="cqNum" placeholder="Add a mobile, landline or IMEI" style="width:230px"><button class="btn-sm" id="cqAdd">＋ Add</button><button class="btn-sm" id="cqTa">Tick all</button><button class="btn-sm" id="cqTn">Untick all</button></div></div>${rows.length > 12 && !on.length ? '<div class="small dim" style="margin-top:6px">Many numbers are linked to this case — tick the ones to request.</div>' : ''}
      <div class="tbl-wrap" style="max-height:440px;margin-top:8px"><table class="tbl"><thead><tr><th></th><th>Number / IMEI</th><th>Why</th><th>CDR</th><th>CAF</th><th>IMEI CDR</th><th>PTL</th><th>From</th><th>To</th><th></th></tr></thead><tbody>${rows.map((r, i) => `<tr><td><input type="checkbox" data-co="${i}" ${r.on ? 'checked' : ''}></td><td class="mono">${esc(r.num)}${r.kind === 'imei' ? ' <span class="dim small">IMEI</span>' : ''}</td><td class="small">${esc(r.why || '')}</td>${['cdr', 'caf', 'imei', 'ptl'].map(k => `<td><input type="checkbox" data-cf="${i}:${k}" ${r[k] ? 'checked' : ''}></td>`).join('')}<td><input type="date" data-cd="${i}:from" value="${esc(r.from)}"></td><td><input type="date" data-cd="${i}:to" value="${esc(r.to)}"></td><td><button class="btn-sm btn-d" data-cx="${i}" title="Remove">✕</button></td></tr>`).join('') || '<tr><td colspan="10" class="dim" style="padding:14px">No numbers yet — add one above.</td></tr>'}</tbody></table></div></div>
    <div class="card"><h3 style="margin-top:0">Proforma</h3><label class="f">Purpose (one sentence per need — leave as it is or write your own)<textarea id="cqPur" rows="3">${esc(cdrReqPurpose(on.length ? on : rows))}</textarea></label>
      <div class="row" style="flex-wrap:wrap;gap:10px;margin-top:6px"><label class="f" style="margin:0">Make<select id="cqFmt"><option value="all" ${CDRQ.fmt === 'all' ? 'selected' : ''}>One proforma for all ticked numbers</option><option value="each" ${CDRQ.fmt === 'each' ? 'selected' : ''}>One proforma per number</option></select></label><button class="btn-p" id="cqW" ${on.length ? '' : 'disabled'}>⇩ Word</button><button class="btn-p" id="cqP" ${on.length ? '' : 'disabled'}>⇩ PDF</button></div>
      <div class="small dim" style="margin-top:6px">Each ticked number goes into “Mobile/IMEI/Land number” with what is asked (CDR with tower location, CAF, IMEI CDR, PTL); the period goes into “CDR Period”.</div></div>`;
  const save = () => markDirty('work');
  $$('[data-co]', B).forEach(x => x.onchange = () => { rows[+x.dataset.co].on = x.checked; save(); go('reqform'); });
  $$('[data-cf]', B).forEach(x => x.onchange = () => { const [i, k] = x.dataset.cf.split(':'); rows[+i][k] = x.checked; save(); });
  $$('[data-cd]', B).forEach(x => x.onchange = () => { const [i, k] = x.dataset.cd.split(':'); rows[+i][k] = x.value; save(); });
  $$('[data-cx]', B).forEach(x => x.onclick = () => { rows.splice(+x.dataset.cx, 1); save(); go('reqform'); });
  $('#cqTa', B).onclick = () => { rows.forEach(r => r.on = true); save(); go('reqform'); }; $('#cqTn', B).onclick = () => { rows.forEach(r => r.on = false); save(); go('reqform'); };
  $('#cqAdd', B).onclick = () => { const raw = $('#cqNum', B).value.trim(); const d = raw.replace(/\D/g, ''); if (d.length < 6) return toast('Type a mobile number, landline or IMEI', 'warn'); const num = d.length >= 14 ? d : (normPhone(d) || d); if (rows.some(r => r.num === num)) return toast('Already in the list', 'warn'); const p = cdrReqDefaultPeriod(); rows.unshift({ num, kind: d.length >= 14 ? 'imei' : isMobile(num) ? 'mobile' : 'land', why: 'Added by you', on: true, cdr: true, caf: d.length < 14, imei: false, ptl: false, from: p.from, to: p.to }); save(); go('reqform'); };
  $('#cqPur', B).onchange = e => { CDRQ.purpose = e.target.value.trim(); }; $('#cqFmt', B).onchange = e => { CDRQ.fmt = e.target.value; };
  const docs = () => { const sel = rows.filter(r => r.on); const pur = ($('#cqPur', B).value || '').trim() || cdrReqPurpose(sel); return CDRQ.fmt === 'each' ? sel.map(r => ({ items: cdrReqItems([r]), purpose: pur, period: cdrReqPeriod([r]), num: r.num })) : [{ items: cdrReqItems(sel), purpose: pur, period: cdrReqPeriod(sel), num: sel.length === 1 ? sel[0].num : sel.length + '_numbers' }]; };
  const nm = (x, ext) => `${CONFIG.FILE_PREFIX}_${fileSafe(c.meta.id)}_CDR_CAF_request_${fileSafe(x)}.${ext}`;
  $('#cqW', B).onclick = async () => { try { const ds = docs(); if (ds.length === 1) downloadBlob(await proformaDocx(ds[0]), nm(ds[0].num, 'docx')); else { const files = []; for (const d of ds) files.push({ name: `Proforma_${fileSafe(d.num)}.docx`, data: new Uint8Array(await (await proformaDocx(d)).arrayBuffer()) }); downloadBlob(zipStore(files), nm('each_number', 'zip')); } audit('CDR/CAF request proforma (Word)', ds.length + ' file(s)'); } catch (e) { console.error(e); toast(e.message, 'err'); } };
  $('#cqP', B).onclick = async () => { try { const ds = docs(); (await proformaPdfDocs(ds)).save(nm(ds.length === 1 ? ds[0].num : 'all', 'pdf')); audit('CDR/CAF request proforma (PDF)', ds.length + ' page(s)'); } catch (e) { console.error(e); toast(e.message, 'err'); } };
}

/* ---------------- "Update template" for any letter category ---------------- */
const TPL_TITLES = { proforma: 'CDR · CAF · IP request proforma', '*': 'Station letterpad (all notice categories)' };
function tplHelpHtml(kind) {
  if (kind === 'proforma') return `<p class="small">Upload your station’s own version of the proforma (Word .docx). The table rows are filled by their labels — <i>Police Station / Unit, Ptn No. / FIR, Date of Report, Date of Occurrence, Place of Occurrence, Name of Complainant, Name of Accused, Name of Investigation Officer, Brief of the case, Purpose, Mobile/IMEI/Land number, CDR Period</i> — and the <i>Date:</i> / <i>Place:</i> lines. You can also type placeholders anywhere: <code>{{station}}</code> <code>{{fir}}</code> <code>{{crimeNo}}</code> <code>{{sections}}</code> <code>{{reportDate}}</code> <code>{{occDate}}</code> <code>{{occPlace}}</code> <code>{{complainant}}</code> <code>{{accused}}</code> <code>{{io}}</code> <code>{{brief}}</code> <code>{{purpose}}</code> <code>{{items}}</code> <code>{{period}}</code> <code>{{date}}</code> <code>{{place}}</code>.</p>`;
  return `<p class="small"><b>Without an uploaded file the notice stays exactly as it is now</b> (same letterhead, wording, table and footer).</p><ol class="small"><li><b>To change it:</b> press “Download this notice as a Word template”. It is the same notice as now, with <code>{{TO}}</code> <code>{{TEXT}}</code> <code>{{SIGN}}</code> <code>{{date}}</code> <code>{{title}}</code> <code>{{section}}</code> where the case details go. Change your letterhead, logo or wording in Word, keep the placeholders, save it as .docx and upload it here.</li><li><b>Your own letterpad</b> (a Word file with your header and footer, body empty) also works — the notice is written into its body.</li><li>Other placeholders you can type: <code>{{BODY}}</code> (the whole notice) <code>{{TABLE}}</code> <code>{{ref}}</code> <code>{{bank}}</code> <code>{{crimeNo}}</code> <code>{{firDate}}</code> <code>{{sections}}</code> <code>{{charges}}</code> <code>{{agency}}</code> <code>{{fraudAmount}}</code> <code>{{fromDate}}</code> <code>{{toDate}}</code> <code>{{petitioner}}</code> <code>{{ack}}</code>. BODY / TEXT / TABLE / TO / SIGN must each be on a line of their own.</li></ol><p class="small dim">The Word download uses your file. The PDF uses the letterhead image (if you give one) with the built-in layout.</p>`;
}
/* upload a Word template for a category ('proforma', a notice type, or '*' = every notice); returns a message */
async function tplUploadFile(type, f) {
  const isP = type === 'proforma';
  if (/\.doc$/i.test(f.name)) throw new Error('This is an old .doc file. Open it in Word and use File → Save As → Word Document (*.docx).'); if (f.size > 4e6) throw new Error('Please use a Word file under 4 MB (compress the pictures in it).');
  const pkg = await DOCX.open(f); const ph = DOCX.placeholders(pkg); const b64 = u8b64(new Uint8Array(await f.arrayBuffer()));
  let msg;
  if (isP) { const lf = DOCX.labelFill(DOCX.get(pkg, 'word/document.xml'), reqRules(reqCaseVals(), { purpose: 'x', items: 'x', period: 'x' }), { overwrite: true }); if (!lf.hit.size && !ph.length) throw new Error('No proforma rows (Police Station, FIR, Purpose, Mobile number, CDR Period …) and no {{placeholders}} were found in this file.'); msg = `Proforma template saved — ${lf.hit.size} labelled row(s)${ph.length ? ' and ' + ph.length + ' placeholder(s)' : ''} will be filled.`; }
  else { const blk = ph.find(p => /^(body|text|table|to|sign)$/i.test(p)); msg = blk ? `Template saved for ${type === '*' ? 'every notice' : LET_SHORT[type]} — the notice goes into your {{${blk}}}.` : `Letterpad saved for ${type === '*' ? 'every notice' : LET_SHORT[type]} — the notice will be written into its body.`; }
  await TPLS.put(type, { docx: b64, name: f.name, size: f.size, ph }); audit('Template updated', (TPL_TITLES[type] || type) + ' ← ' + f.name); return msg;
}
/* the Word template now used: own file, or the built-in one (the same notice / proforma as now) */
async function tplDownload(type) {
  if (type === 'proforma') { const t = TPLS.get('proforma'); downloadBlob(new Blob([b64u8(t && t.docx ? t.docx : PROFORMA_DOCX_B64)]), (t && t.name) || 'CDR_CAF_IP_request_proforma_template.docx'); return; }
  const t = TPLS.docxFor(type); if (t) { downloadBlob(new Blob([b64u8(t.docx)]), t.name || 'Notice_template.docx'); return; }
  const u8 = await noticeBuiltinTpl(type === '*' ? 'bank_basic' : type); downloadBlob(new Blob([u8]), `Notice_template_${type === '*' ? 'all_notices' : LET_CODE[type] + '_' + fileSafe(LET_SHORT[type]).slice(0, 30)}.docx`);
}
function tplPick(type, after) { const i = document.createElement('input'); i.type = 'file'; i.accept = '.docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document'; i.onchange = async () => { const f = i.files[0]; if (!f) return; try { const m = await tplUploadFile(type, f); toast(m, 'ok', 6000); after && after(); } catch (e) { toast(e.message, 'err', 7000); } }; i.click(); }
async function tplDialog(type, onDone) {
  await TPLS.load(); const isP = type === 'proforma'; const title = TPL_TITLES[type] || (typeof LET_SHORT !== 'undefined' && LET_SHORT[type]) || type;
  const own = TPLS.get(type); const st = !isP && type !== '*' ? TPLS.get('*') : null;
  const using = isP ? (own && own.docx ? 'Your Word template: <b>' + esc(own.name) + '</b>' : 'Built-in Kochi City proforma') : (own && own.docx ? 'Word: <b>' + esc(own.name) + '</b> (this category)' : st && st.docx ? 'Word: <b>' + esc(st.name) + '</b> (station letterpad)' : 'Word: built-in layout') + ' · ' + (own && own.img ? 'PDF letterhead image: this category' : st && st.img ? 'PDF letterhead image: station' : 'PDF: station letterhead (Letterhead button)');
  const md = modal({ title: '⚙ Update template — ' + esc(title), size: 'md', body: `<div class="card" style="margin-bottom:10px"><div class="small">Now using: ${using}</div>${own && own.at ? `<div class="small dim">Updated ${esc(own.at)}</div>` : ''}</div>
      ${!isP && type !== '*' ? `<label class="row small" style="margin-bottom:8px"><input type="checkbox" id="tpAll"> Use the file I upload for <b>all notice categories</b> (station letterpad)</label>` : ''}
      <div class="row" style="flex-wrap:wrap;gap:6px"><button class="btn-p" id="tpDocx">⇪ Upload Word template (.docx)</button>${isP ? '' : '<button class="btn-sm" id="tpImg">⇪ Upload letterhead image (PDF)</button>'}<button class="btn-sm" id="tpCur">⇩ ${isP ? 'Download the proforma now used (Word)' : 'Download this notice as a Word template'}</button>${own ? '<button class="btn-sm btn-d" id="tpDel">↺ Use built-in for this category</button>' : ''}</div>
      <div id="tpSt" class="small" style="margin-top:8px"></div><div style="margin-top:10px">${tplHelpHtml(isP ? 'proforma' : 'notice')}</div>
      ${isP ? '' : '<div class="row" style="margin-top:8px;flex-wrap:wrap"><button class="btn-sm" id="tpWord">✎ Edit wording</button><button class="btn-sm" id="tpHead">🏢 Station letterhead details</button></div>'}`, foot: '<button data-c>Close</button>' });
  const done = () => { md.close(); if (onDone) onDone(); else go(S.view); };
  $('[data-c]', md.el).onclick = () => md.close();
  const key = () => ($('#tpAll', md.el) && $('#tpAll', md.el).checked) ? '*' : type;
  const pick = (accept, fn) => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => i.files[0] && fn(i.files[0]); i.click(); };
  $('#tpDocx', md.el).onclick = () => pick('.docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document', async f => { try { const m = await tplUploadFile(key(), f); toast(m, 'ok', 6000); done(); } catch (e) { $('#tpSt', md.el).innerHTML = `<span style="color:var(--red)">${esc(e.message)}</span>`; } });
  if ($('#tpImg', md.el)) $('#tpImg', md.el).onclick = () => pick('image/png,image/jpeg', f => { if (f.size > 1.5e6) return toast('Please use an image under 1.5 MB', 'warn'); const rd = new FileReader(); rd.onload = () => { const im = new Image(); im.onload = async () => { const k = key(); await TPLS.put(k, { img: rd.result, imgW: im.naturalWidth, imgH: im.naturalHeight, imgName: f.name }); audit('Letterhead image updated', k); toast('Letterhead image saved for the PDF', 'ok'); done(); }; im.src = rd.result; }; rd.readAsDataURL(f); });
  $('#tpCur', md.el).onclick = async () => { try { await tplDownload(type); } catch (e) { console.error(e); toast(e.message, 'err'); } };
  if ($('#tpDel', md.el)) $('#tpDel', md.el).onclick = async () => { if (!await confirmBox('Use built-in', 'Remove your template for ' + esc(title) + '?', 'Remove')) return; delete TPLS.map[type]; await TPLS.save(); audit('Template removed', type); toast('Built-in layout restored', 'ok'); done(); };
  if ($('#tpWord', md.el)) $('#tpWord', md.el).onclick = () => { md.close(); if (type !== '*' && LET_TYPES[type]) LET.type = type; S.view === 'letters' ? $('#lEdit') && $('#lEdit').click() : (go('letters'), setTimeout(() => $('#lEdit') && $('#lEdit').click(), 600)); };
  if ($('#tpHead', md.el)) $('#tpHead', md.el).onclick = () => { md.close(); S.view === 'letters' ? $('#lHead') && $('#lHead').click() : (go('letters'), setTimeout(() => $('#lHead') && $('#lHead').click(), 600)); };
}
/* a small Word file to start from: 'letterpad' (header + empty body) or 'full' (placeholders) */
function tplSampleDocx(kind) {
  const lh = letterHead(); const P = (t, o) => WML.para(WML.run(t, o && o.run), o);
  const head = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${P(lh.leftL.join('\n'), { jc: 'left', after: 0, run: { b: 1, color: 'C00000' } })}${P(['Tel: ' + lh.tel, 'Email: ' + lh.email].join('    '), { jc: 'right', after: 60, run: { color: 'C00000', sz: 18 } })}<w:p><w:pPr><w:pBdr><w:bottom w:val="double" w:sz="6" w:space="1" w:color="C00000"/></w:pBdr></w:pPr></w:p></w:hdr>`;
  const foot = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${P(lh.band, { jc: 'center', after: 0, run: { b: 1, color: '16205A', sz: 18 } })}</w:ftr>`;
  const body = kind === 'full' ? [P('{{ref}}\tDate: {{date}}', { tabs: [{ k: 'right', pos: 9638 }] }), P('{{title}}', { jc: 'center', after: 0, run: { b: 1, sz: 26 } }), P('({{section}})', { jc: 'center', after: 200, run: { b: 1 } }), P('To,', { after: 60, run: { b: 1 } }), P('{{to}}', { ind: { left: 720 } }), P('Sub: Request for information in Crime No. {{crimeNo}} — reg.', { run: { b: 1 } }), P('{{TEXT}}'), P(''), P('{{sign}}', { ind: { left: 5600 }, jc: 'center', run: { b: 1 } })].join('')
    : P('', {});
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${body}<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1300" w:right="1134" w:bottom="1300" w:left="1134" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const files = [['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>'],
    ['word/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="23"/><w:szCs w:val="23"/><w:lang w:val="en-IN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>'],
    ['word/document.xml', doc], ['word/header1.xml', head], ['word/footer1.xml', foot]];
  return new Blob([zipStore(files.map(([name, x]) => ({ name, data: OZIP.enc(x) })))], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
/* ---------------- notices written into the station's Word template ----------------
   Same fonts, sizes, spacing and table as the built-in notice (Calibri 11.5 pt, blue table head), so a notice made
   from a template looks exactly like the old one — only the letterhead / wording the station changed is different. */
const NTF = { font: 'Calibri', sz: 23 };
const NT_TABLE = L => WML.table(L.table.head, L.table.rows, L.table.w, { headFill: '3518D6', headColor: 'FFFFFF', bsz: 8, mar: [60, 80, 60, 80], sz: 19, font: 'Calibri', center: false, split: false });
function noticeToXml(L) { return L.to.map((t, i) => WML.para(WML.run(t, Object.assign({ b: i === L.to.length - 1 }, NTF)), { ind: { left: 720 }, after: 0 })).join(''); }
function noticeSignXml(L, withDate) { return L.lh.signL.concat(withDate ? ['Date: ' + L.date] : []).map(s => WML.para(WML.run(s, Object.assign({ b: 1 }, NTF)), { ind: { left: 5600 }, jc: 'center', after: 0 })).join(''); }
function noticeXml(L, part) {
  const out = []; const P = (inner, o) => WML.para(inner, o);
  if (part !== 'text') { out.push(P(WML.run(L.title, Object.assign({}, NTF, { b: 1, sz: 26 })), { jc: 'center', before: 160, after: 40 }), P(WML.run('(' + L.sec + ')', Object.assign({}, NTF, { b: 1, sz: 24 })), { jc: 'center', after: 240 }), P(WML.run('To,', Object.assign({ b: 1 }, NTF)), { after: 120, line: 300 }));
    out.push(noticeToXml(L), P(WML.run('', NTF), { after: 60, line: 300 })); }
  for (const b of L.blocks) {
    if (b.p) out.push(P(WML.rich(b.p, NTF), { jc: 'both', ind: { first: 720 }, line: 300 }));
    else if (b.list) b.list.forEach((x, i) => out.push(P(WML.run((i + 1) + '.\t', NTF) + WML.rich(x, NTF), { ind: { left: 360, hanging: 360 }, tabs: [{ pos: 360 }], jc: 'both', after: 80, line: 300 })));
    else out.push(NT_TABLE(L), P(WML.run('', NTF), { after: 60, line: 300 }));
  }
  if (part !== 'text') { out.push(P(WML.run('', NTF), { before: 400, line: 300 })); out.push(noticeSignXml(L, true)); }
  return out.join('');
}
/* the built-in notice as a Word template: the same letterhead, emblem and footer band, with {{TO}} {{TEXT}} {{SIGN}} */
async function noticeBuiltinTpl(type) {
  const lh = Object.assign({}, letterHead()); const ti = TPLS.imgFor(type); if (ti) Object.assign(lh, { img: ti.img, imgW: ti.imgW, imgH: ti.imgH }); lh.signL = ['{{SIGN}}'];
  const L = { type, lh, date: '{{date}}', title: '{{title}}', sec: '{{section}}', to: ['{{TO}}'], blocks: [{ p: [{ t: '{{TEXT}}' }] }], table: { head: ['-'], w: [100], rows: [] }, vars: {} };
  return await lettersDocx([L], 'template', { ret: true, builtin: true });
}
async function noticesTplDocx(docs, tpl) {
  const pkg = await DOCX.open(tpl.docx); const ph = (tpl.ph || DOCX.placeholders(pkg)).map(p => p.toLowerCase());
  const doc0 = DOCX.get(pkg, 'word/document.xml'); const sp = DOCX.split(doc0); const sect = sp.sect || '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>';
  const varsOf = L => Object.assign({}, L.vars || {}, { ref: L.ref, date: L.date, to: L.to.join('\n'), title: L.title, section: L.sec, sec: L.sec, sign: L.lh.signL.join('\n'), bank: (L.vars || {}).bank || L.to[L.to.length - 1] });
  const bodies = docs.map(L => { const v = varsOf(L);
    if (ph.includes('body')) return DOCX.fill(sp.body, v, { BODY: noticeXml(L, 'all') });
    if (ph.includes('text') || ph.includes('table') || ph.includes('to') || ph.includes('sign')) { const noTbl = Object.assign({}, L, { blocks: L.blocks.filter(b => !b.table || !ph.includes('table')) }); return DOCX.fill(sp.body, v, { TEXT: noticeXml(noTbl, 'text'), TABLE: NT_TABLE(L), TO: noticeToXml(L), SIGN: noticeSignXml(L, false) }); }
    return DOCX.fill(DOCX.trimEnd(sp.body), v) + noticeXml(L, 'all'); });
  const brk = `<w:p><w:pPr>${sect.replace(/<w:type [^>]*\/>/, '')}</w:pPr></w:p>`; // each letter in its own section: the first-page letterhead shows on every letter
  DOCX.set(pkg, 'word/document.xml', sp.pre + bodies.join(brk) + sect + sp.post);
  const v0 = varsOf(docs[0]); for (const p of DOCX.parts(pkg)) if (p !== 'word/document.xml') DOCX.set(pkg, p, DOCX.fill(DOCX.get(pkg, p), v0));
  return await DOCX.blob(pkg);
}
