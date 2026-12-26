/* ============================ UPI APP STATEMENTS ============================
   Google Pay, PhonePe and Paytm statements (PDF) are read line by line from the PDF text layer
   (the column positions of each app's layout), the same way as the SIXTH SENSE Money Trail
   desktop tool. Each statement becomes one "UPI app account" in the case, so its payments join
   the money trail, the UTR / RRN matching with bank statements and the UPI / wallet notices.
   Excel / CSV exports from the apps go through the normal statement reader.                   */
const UPIX = (() => {
  const MO = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
  const amtOf = s => { const m = String(s || '').replace(/[₹,\s]/g, '').replace(/^Rs\.?/i, '').replace(/^INR/i, '').match(/-?\d+(?:\.\d+)?/); return m ? Math.abs(parseFloat(m[0])) : NaN; };
  const hm = s => { const m = String(s || '').match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]\.?m\.?)?/i); if (!m) return [0, 0, 0, false]; let h = +m[1]; if (m[4]) { const p = /p/i.test(m[4]); if (p && h < 12) h += 12; if (!p && h === 12) h = 0; } return [h, +m[2], +(m[3] || 0), true]; };
  function dateOf(s, yHint) {
    s = String(s || '').trim(); let m, y, mo, d;
    if ((m = s.match(/(\d{1,2})[\s-]+([A-Za-z]{3,9})[,\s'-]+(\d{2,4})/))) { d = +m[1]; mo = MO[m[2].slice(0, 4).toLowerCase()] ?? MO[m[2].slice(0, 3).toLowerCase()]; y = +m[3]; }
    else if ((m = s.match(/([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})/))) { mo = MO[m[1].slice(0, 4).toLowerCase()] ?? MO[m[1].slice(0, 3).toLowerCase()]; d = +m[2]; y = +m[3]; }
    else if ((m = s.match(/(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})/))) { y = +m[1]; mo = +m[2] - 1; d = +m[3]; }
    else if ((m = s.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/))) { d = +m[1]; mo = +m[2] - 1; y = +m[3]; }
    else if ((m = s.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\b/))) { d = +m[1]; mo = MO[m[2].slice(0, 4).toLowerCase()] ?? MO[m[2].slice(0, 3).toLowerCase()]; y = yHint ? yHint(mo) : new Date().getFullYear(); }
    if (mo == null || isNaN(mo) || !d) return { ts: NaN };
    if (y < 100) y += 2000; const [h, mi, se, ok] = hm(s.replace(m[0], '')); return { ts: Date.UTC(y, mo, d, h, mi, se), hasTime: ok };
  }
  const isDateStart = s => /^(\d{1,2}[\s-][A-Za-z]{3,9}|[A-Za-z]{3,9}\.?\s+\d{1,2},?\s+\d{4}|\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{4}-\d{2}-\d{2})/.test(String(s || '').trim());
  const phone10 = s => { const d = String(s || '').replace(/\D/g, ''); if (d.length >= 10 && /^(\+?91|0)?[6-9]\d{9}$/.test(d.replace(/^0+/, ''))) return d.slice(-10); return ''; };
  const upiPhone = u => { const m = String(u || '').split('@')[0].match(/^(?:\+?91)?([6-9]\d{9})(?:-\d)?$/); return m ? m[1] : ''; };
  /* PDF text → lines with item positions */
  async function lines(buf) {
    if (typeof pdfjsLib === 'undefined') throw new Error('PDF reader not loaded yet — try again in a moment');
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise; const out = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p), tc = await page.getTextContent();
      const it = tc.items.filter(i => i.str && i.str.trim()).map(i => ({ x: i.transform[4], y: i.transform[5], w: i.width || 0, s: i.str }));
      it.sort((a, b) => b.y - a.y || a.x - b.x); const L = [];
      for (const i of it) { let l = L.find(l2 => Math.abs(l2.y - i.y) <= 2.6); if (!l) { l = { p, y: i.y, items: [] }; L.push(l); } l.items.push(i); }
      L.sort((a, b) => b.y - a.y);
      for (const l of L) { l.items.sort((a, b) => a.x - b.x); let t = '', end = null; for (const i of l.items) { if (end != null) { const g = i.x - end; t += g > 30 ? '     ' : g > 5 ? '   ' : g > 1.2 ? ' ' : ''; } t += i.s; end = i.x + i.w; } l.text = t.replace(/\s+$/, ''); out.push(l); }
      page.cleanup && page.cleanup();
    }
    const pages = doc.numPages; doc.destroy && doc.destroy(); out.pages = pages; return out;
  }
  /* column engine: the header line gives the column centres; items go to the nearest centre */
  function pdfTable(L, o) {
    const rows = []; let cols = null;
    for (const l of L) {
      if (o.hdr(l)) { cols = l.items.map(i => ({ x: i.x, c: i.x + (i.w || i.s.length * 5) / 2, k: i.s.trim() })); rows.push({ hdr: 1 }); continue; }
      if (!cols) continue; if (o.stop && o.stop(l)) { rows.push({ brk: 1 }); continue; }
      const cells = [[], ...cols.map(() => [])];
      for (const i of l.items) { const w = i.w || i.s.length * 5, cx = i.x + w / 2; let c; if (i.x + w < cols[0].x - 5) c = 0; else { let bd = 1e9; cols.forEach((k, j) => { const d = Math.abs(k.c - cx); if (d < bd) { bd = d; c = j + 1; } }); } cells[c].push(i.s); }
      rows.push({ p: l.p, c: cells.map(a => a.join(' ').replace(/\s+/g, ' ').trim()), cols: ['_lead', ...cols.map(c => c.k)] });
    }
    const out = []; let cur = null; const flush = () => { if (cur) { out.push(cur); cur = null; } };
    rows.forEach((r, i) => { if (r.hdr || r.brk) { flush(); return; } const lead = r.c[0]; const row = lead ? [lead + ' ' + r.c[1], ...r.c.slice(2)] : r.c.slice(1); row._lead = !!lead;
      if (o.start(row, rows, i)) { flush(); cur = { p: r.p, cells: row.map(x => [x]) }; } else if (cur) row.forEach((x, j) => { if (x) cur.cells[j].push(x); }); });
    flush(); return out.map(r => ({ p: r.p, c: r.cells.map(a => a.join(' ').replace(/\s+/g, ' ').trim()) }));
  }
  const head = L => L.slice(0, 40).map(l => l.text).join('\n');
  function detect(L) {
    const h = head(L);
    if (/Paytm Statement|Paytm App|Passbook Payments History/i.test(h)) return 'Paytm';
    if (/PhonePe|Transaction Statement for \d{10}/i.test(h) || L.some(l => /^Transaction ID T\d{10,}/.test(l.items.map(i => i.s).join(' ')))) return 'PhonePe';
    if (/Transaction statement period|UPI Transaction ID/i.test(h + L.slice(0, 80).map(l => l.text).join('\n'))) return 'Google Pay';
    if (/BHIM/i.test(h)) return 'BHIM'; return '';
  }
  function owner(L, app) {
    const h = head(L); let num = '', name = '', email = '';
    const m1 = h.match(/(?:Statement for|^)\s*([6-9]\d{9})/m); if (m1) num = m1[1]; const m2 = h.match(/([6-9]\d{9}),\s*([\w.+-]+@[\w.-]+)/); if (m2) { num = m2[1]; email = m2[2]; }
    if (app === 'Paytm') { name = (L[0] && L[0].text || '').trim(); const m = h.match(/\*+(\d{3,4})/); if (m && !num) num = '******' + m[1]; }
    if (!name) { const n = h.match(/(?:Name|Account holder)\s*[:\-]\s*([A-Z][A-Za-z .]{2,40})/); if (n) name = n[1].trim(); }
    return { num, name, email };
  }
  function txGPay(L) {
    const R = pdfTable(L, { hdr: l => /Date & time/.test(l.text) && /Amount/.test(l.text), start: r => isDateStart(r[0]) && /\d/.test(r[r.length - 1]), stop: l => /^Page \d|^Note:/i.test(l.text) });
    return R.map(r => { const det = r.c[1] || '', m = det.match(/^(Received from|Paid to|Paid by|Self transfer to|Self transfer from|Sent to|Refund from)\s+(.*?)\s*(?:UPI Transaction ID:\s*(\d+))?\s*(?:(?:Paid to|Paid by)\s+(.*))?$/i) || [];
      const dir = /received|refund|transfer from/i.test(m[1] || det) ? 'CR' : 'DR'; const d = dateOf(r.c[0]);
      return { ts: d.ts, hasTime: d.hasTime, dir, amt: amtOf(r.c[2]), party: (m[2] || det).trim(), ref: m[3] || '', acct: (m[4] || '').trim(), self: /self transfer/i.test(m[1] || ''), det, p: r.p }; });
  }
  function txPhonePe(L) {
    const R = pdfTable(L, { hdr: l => /^Date/.test(l.text) && /Amount/.test(l.text) && /Type/.test(l.text), start: r => isDateStart(r[0]) && /CREDIT|DEBIT/.test(r[2] || ''), stop: l => /^Page \d|This is a system generated|support\.phonepe/i.test(l.text) });
    return R.map(r => { const det = r.c[1] || '', m = det.match(/^(Received from|Paid to|Bill paid|Mobile recharged|Payment to|Transfer to|Transfer from)\s*(.*?)\s*Transaction ID\s*(\S+)\s*(?:UTR No\.?\s*(\d+))?\s*(?:(Credited to|Paid by|Debited from)\s*(.*))?$/i) || [];
      const d = dateOf(r.c[0]); return { ts: d.ts, hasTime: d.hasTime, dir: /CREDIT/.test(r.c[2]) ? 'CR' : 'DR', amt: amtOf(r.c[3]), party: (m[2] || det).trim(), ref: m[4] || '', txid: m[3] || '', acct: (m[6] || '').trim(), det, p: r.p }; });
  }
  function txPaytm(L) {
    const h = head(L), pm = h.match(/(\d{1,2})\s+([A-Z]{3})'(\d{2})\s*-\s*(\d{1,2})\s+([A-Z]{3})'(\d{2})/i);
    const y1 = pm ? 2000 + +pm[3] : null, y2 = pm ? 2000 + +pm[6] : null, m1 = pm ? MO[pm[2].toLowerCase()] : 0;
    const R = pdfTable(L, { hdr: l => /Transaction Details/.test(l.text) && /Amount/.test(l.text), start: r => r._lead && /^\d{1,2}\s+[A-Za-z]{3}\b/.test(r[0]), stop: l => /^Page\s|For any queries|Contact Us/i.test(l.text) });
    return R.map(r => { const c0 = r.c[0], dm = c0.match(/^(\d{1,2})\s+([A-Za-z]{3})/) || [0, 1, 'jan'], tm = (c0.match(/\b(\d{1,2}:\d{2}\s*[AP]M)\b/i) || ['', ''])[1];
      const det = c0.replace(/^\d{1,2}\s+[A-Za-z]{3}\s*/, '').replace(/\b\d{1,2}:\d{2}\s*[AP]M\b/i, ' ').replace(/\s+/g, ' ').trim();
      const m = det.match(/^(Paid to|Received from|Cashback Received from|Money sent to|Added to|Self transfer to|Received in|Refund from)\s+(.*?)\s*(?:UPI ID:\s*(\S+))?\s*(?:UPI Ref No:\s*(\d+))?\s*$/i) || [];
      const am = r.c[3] || '', dir = /\+/.test(am) || /received|refund/i.test(m[1] || '') ? 'CR' : 'DR', mo = MO[String(dm[2]).toLowerCase()] ?? 0; const [hh, mi, , ok] = hm(tm);
      let t = Date.UTC(pm ? y1 : new Date().getFullYear(), mo, +dm[1], hh, mi); if (pm && t < Date.UTC(y1, m1, +pm[1])) t = Date.UTC(y2, mo, +dm[1], hh, mi);
      return { ts: t, hasTime: ok, dir, amt: amtOf(am), party: (m[2] || det).replace(/\s*UPI (?:Ref No|ID):.*$/, '').trim(), upi: m[3] || '', ref: m[4] || '', acct: (r.c[2] || '').replace(/\s+/g, ' '), note: (r.c[1] || '').replace(/Tag:|Note:/g, ' ').replace(/\s+/g, ' ').trim(), self: /self transfer/i.test(m[1] || ''), det, p: r.p }; });
  }
  const PARSE = { 'Google Pay': txGPay, PhonePe: txPhonePe, Paytm: txPaytm };
  const CODE = { 'Google Pay': 'GPAY', PhonePe: 'PHONEPE', Paytm: 'PAYTM' };
  /* one statement → SIXTH SENSE statement group */
  function toGroup(L, fileName) {
    const app = detect(L); if (!PARSE[app]) return { app, err: app === 'BHIM' ? 'BHIM statements have the layout of a bank statement — upload it under Bank statements.' : 'This PDF is not a Google Pay, PhonePe or Paytm statement (or it is a scanned picture). Upload bank-style statements under Bank statements.' };
    const own = owner(L, app); const raw = PARSE[app](L); const rejects = []; const txns = [];
    raw.forEach((x, i) => {
      if (isNaN(x.ts) || !(x.amt > 0)) { rejects.push({ row: { file: fileName, page: x.p || null, row: i + 1 }, reason: isNaN(x.ts) ? 'Date unreadable' : 'Amount unreadable', raw: (x.det || '').slice(0, 300) }); return; }
      const upi = x.upi || ''; const mob = upiPhone(upi) || phone10(x.party) || '';
      const narr = [x.dir === 'CR' ? 'UPI received from' : 'UPI paid to', x.party, upi ? 'UPI ID ' + upi : '', x.ref ? 'Ref ' + x.ref : '', x.txid ? 'Txn ' + x.txid : '', x.acct ? '(' + x.acct + ')' : '', x.note ? '· ' + x.note : ''].filter(Boolean).join(' ');
      const t = { acctNoRaw: '', ts: x.ts, hasTime: !!x.hasTime, vdate: null, dr: x.dir === 'DR' ? round2(x.amt) : 0, cr: x.dir === 'CR' ? round2(x.amt) : 0, bal: null, narr, ref: x.txid || x.ref || '', utr: String(x.ref || '').replace(/\D/g, '').length >= 10 ? String(x.ref).replace(/\D/g, '') : '',
        txnId: x.txid || '', channel: 'UPI', upi, cpAcct: '', cpMasked: (String(x.acct).match(/(\d{4})\s*$/) || [])[1] || '', cpIfsc: '', cpMobile: mob, cpName: x.party.slice(0, 80),
        src: { file: fileName, sheet: app, page: x.p || null, row: i + 1 }, raw: (x.det || narr).slice(0, 300), flags: [] };
      if (!t.hasTime) t.flags.push('NO_TIME'); if (x.self) t.flags.push('SELF_TRANSFER');
      txns.push(t);
    });
    txns.sort((a, b) => a.ts - b.ts);
    const fnum = (String(fileName).match(/(?<!\d)[6-9]\d{9}(?!\d)/) || [])[0]; const mask = String(own.num || '').replace(/\D/g, '');
    const id = own.num && /^\d{10}$/.test(own.num) ? own.num : fnum || (mask ? 'X' + mask : (own.email || fileName.replace(/\.[^.]+$/, '')).replace(/[^0-9A-Za-z]/g, '').slice(-14));
    return { app, owner: own, acctNo: normAcct(CODE[app] + id), group: { acctNo: normAcct(CODE[app] + id), txns, balChecks: 0, balFails: 0 }, rejects, from: txns.length ? txns[0].ts : null, to: txns.length ? txns[txns.length - 1].ts : null };
  }
  /* queue hook used by parseQueued() for kind 'upi' */
  async function parseQ(q) {
    const buf = await q.file.arrayBuffer(); q.hash = await sha256Hex(buf); q.type = 'PDF';
    if (S.cur.work.imports.some(i => i.hash === q.hash && i.kind === q.kind)) q.warn = 'Identical file already imported (same SHA-256)';
    const L = await lines(buf); q.msg = L.pages + ' page(s)';
    const r = toGroup(L, q.file.name); q.result = []; q.reasons = []; q.needsReview = false;
    if (r.err) { q.needsReview = true; q.reasons.push(r.err); q.summary = { rows: 0, rej: 0, accts: [] }; q.upiErr = r.err; return; }
    if (q.opts.acctNo) { r.group.acctNo = normAcct(q.opts.acctNo); }
    q.result.push({ g: { sheet: r.app, rows: [] }, hdr: { row: 0, map: {}, score: 99, template: r.app + ' layout' }, sig: '', meta: { holder: r.owner.name, period: r.from ? { from: r.from, to: r.to } : null }, bank: 'GENERIC', upiApp: r.app, upiOwner: r.owner, res: { groups: [r.group], rejects: r.rejects } });
    if (!r.group.txns.length) { q.needsReview = true; q.reasons.push('No transactions could be read from this ' + r.app + ' statement'); }
    else if (r.rejects.length / (r.group.txns.length + r.rejects.length) > 0.02) { q.needsReview = true; q.reasons.push(r.rejects.length + ' rows could not be read'); }
    q.summary = { rows: r.group.txns.length, rej: r.rejects.length, accts: [r.group.acctNo] };
  }
  return { lines, detect, owner, toGroup, parseQ, upiPhone, PARSE };
})();

/* ---------------------------------- UPLOAD PAGE ---------------------------------- */
VIEWS.up_upi = el => {
  upReset(); const c = S.cur;
  const upiAccts = c.accts.filter(a => /^(GPAY|PHONEPE|PAYTM)/.test(a.acctNo));
  el.innerHTML = pageHead('UPI app statements', 'Google Pay, PhonePe and Paytm statements (PDF, as downloaded from the app) are read automatically. Each statement becomes a UPI app account in this case: its payments join the money trail and are matched with bank statements by the UPI reference (RRN / UTR).') +
    `<div class="grid g3" style="margin-bottom:16px">${[['Google Pay', '#4285f4', 'Statement PDF from Google Pay → Settings → Transaction history → Statement'], ['PhonePe', '#8a5cf6', 'Statement PDF from PhonePe → History → Download statement'], ['Paytm', '#00b9f1', 'UPI statement PDF from Paytm → Balance & history → Download statement']].map(([t, col, d]) => `<div class="card" style="border-color:${col}55"><h3 style="color:${col};margin:0 0 6px">${t}</h3><div class="small muted">${d}</div></div>`).join('')}</div>
    <div class="card"><div class="row sb" style="flex-wrap:wrap;gap:10px"><div><b>Upload UPI app statements</b><div class="small dim">Many files at once. Role is used for the money trail (complainant / accused / suspect). Scanned pictures cannot be read here — ask the user for the app's PDF download.</div></div>
      <div class="row" style="gap:8px;flex-wrap:wrap"><select id="uRole">${[['', 'Role: decide from the trail'], ['Complainant', 'Complainant'], ['Accused (L1)', 'Accused (Layer 1)'], ['Suspect (L2)', 'Suspect (Layer 2+)']].map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select><input id="uName" placeholder="Name of the UPI user (optional)" style="width:230px"><button class="btn-p" id="uPick">⇪ Upload UPI statement(s)</button></div></div>
      <div id="uQ" style="margin-top:12px"></div></div>
    <div class="card" style="margin-top:16px"><h3 style="margin-top:0">UPI app accounts in this case</h3><div id="uT"></div></div>`;
  const draw = () => {
    const l = UP.q['upi'] || [];
    $('#uQ', el).innerHTML = l.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>File</th><th>Status</th><th class="num">Payments</th><th>Notes</th></tr></thead><tbody>${l.map(q => `<tr><td>${esc(q.file.name)}</td><td>${badge(QSTAT[q.status][0], QSTAT[q.status][1])}</td><td class="num">${q.summary ? nfmt(q.summary.rows) : ''}</td><td class="small">${esc([q.err, q.upiErr, ...(q.reasons || []).filter(r => r !== q.upiErr), q.warn].filter(Boolean).join(' · '))}${q.status === 'review' && !q.upiErr ? ` <button class="btn-sm" data-uok="${q.id}">Import anyway</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '';
    $$('[data-uok]', el).forEach(b => b.onclick = async () => { const q = l.find(x => x.id === b.dataset.uok); q.reviewed = true; await commitQueued(q); upAfterImport('upi'); go('up_upi'); });
    const ua = S.cur.accts.filter(a => /^(GPAY|PHONEPE|PAYTM)/.test(a.acctNo));
    $('#uT', el).innerHTML = simpleTable([{ label: 'UPI app account', get: a => a.acctNo }, { label: 'App', get: a => a.bank || '' }, { label: 'User', get: a => a.holder || '' }, { label: 'Role', get: a => a.role || '' }, { label: 'Payments', num: 1, get: a => nfmt((IX.txByAcct.get(a.id) || []).length) }, { label: 'Received', num: 1, get: a => inr(sum(IX.txByAcct.get(a.id) || [], t => t.cr)) }, { label: 'Paid', num: 1, get: a => inr(sum(IX.txByAcct.get(a.id) || [], t => t.dr)) }, { label: 'Period', get: a => a.stmt ? fmtDate(a.stmt.from) + ' – ' + fmtDate(a.stmt.to) : '' }],
      ua, { click: 1, empty: 'No UPI app statement uploaded yet.' });
    bindRows($('#uT', el), ua, a => openAccount(a.id));
  };
  $('#uPick', el).onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = '.pdf'; i.onchange = () => { const fs = Array.from(i.files); if (!fs.length) return;
    quickImport('upi', fs, 'upi', { role: $('#uRole', el).value || 'AUTO', holder: $('#uName', el).value.trim() }, draw).then(qs => { const ok = qs.filter(q => q.status === 'imported').length; toast(ok + ' UPI statement(s) imported' + (qs.length - ok ? ' · ' + (qs.length - ok) + ' need attention' : ''), qs.length - ok ? 'warn' : 'ok', 5000); draw(); }); }; i.click(); };
  draw();
};
