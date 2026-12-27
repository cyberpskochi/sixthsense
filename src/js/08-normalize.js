/* ------------------------------ normalisers per data kind ------------------------------ */
function preText(grid, hdrRow) {
  if (grid.pre) return grid.pre;
  return grid.rows.slice(0, Math.max(0, hdrRow)).map(r => r.map(cellText).filter(Boolean).join(' ')).join('\n');
}
function extractStmtMeta(text, fileName) {
  const t = String(text || ''); const meta = {};
  let m = t.match(/(?:a\/?c|account)\s*(?:no|number|num|#)?\.?\s*[:\-–]?\s*([0-9]{6,20})/i) || t.match(/(?:a\/?c|account)[^0-9\n]{0,25}([0-9]{9,20})/i);
  if (m) meta.acctNo = m[1];
  if (!meta.acctNo) { const f = String(fileName).match(/(\d{9,18})/); if (f) meta.acctNo = f[1]; }
  m = t.match(/(?:account\s*holder(?:'s)?\s*name|account\s*name|customer\s*name|a\/c\s*name|name\s*of\s*(?:the\s*)?(?:account\s*)?holder|^name)\s*[:\-–]\s*([A-Za-z][A-Za-z .&']{2,60})/im); if (m) meta.holder = m[1].trim().replace(/\s{2,}.*/, '').toUpperCase();
  m = t.toUpperCase().match(/\b([A-Z]{4}0[A-Z0-9]{6})\b/); if (m) meta.ifsc = m[1];
  m = t.match(/(?:from|period)\s*[:\-]?\s*([0-9]{1,2}[-/. ][0-9A-Za-z]{1,9}[-/. ][0-9]{2,4})\s*(?:to|-|–)\s*([0-9]{1,2}[-/. ][0-9A-Za-z]{1,9}[-/. ][0-9]{2,4})/i);
  if (m) { const a = parseDateTime(m[1]), b = parseDateTime(m[2]); if (a && b) meta.period = [a.ts, b.ts]; }
  m = t.match(/opening\s*balance[^0-9\-]{0,20}(-?[\d,]+\.\d{1,2})/i); if (m) meta.opening = parseAmount(m[1]).v;
  m = t.match(/closing\s*balance[^0-9\-]{0,20}(-?[\d,]+\.\d{1,2})/i); if (m) meta.closing = parseAmount(m[1]).v;
  const b = detectBank(t, fileName); if (b) meta.bank = b.code;
  return meta;
}
const SUMMARY_RX = /page\s*total|cumulative\s*totals?|^(opening|closing)\s*balance|^(grand\s*)?total|^b\/f|^c\/f|brought\s*forward|carried\s*forward|^page\s*\d|statement\s*summary|^\*+\s*end|end\s*of\s*statement|computer\s*generated|^dr\s*count|^cr\s*count/i;

function normStatement(grid, hdr, opts) {
  const { map } = hdr; const rows = grid.rows; const start = hdr.row + (hdr.rows || 1);
  const dateVals = []; for (let r = start; r < Math.min(rows.length, start + 400); r++) if (map.date !== undefined) dateVals.push(rows[r][map.date]);
  const order = opts.dateOrder || detectDateOrder(dateVals);
  const out = []; const rejects = []; let opening = null, closing = null; let prev = null;
  for (let r = start; r < rows.length; r++) {
    const row = rows[r]; const ref = grid.rowRef[r] || { row: r + 1 };
    const joined = row.map(cellText).join(' ').trim(); if (!joined) continue;
    const first = cellText(row.find(v => v !== '' && v != null));
    if (SUMMARY_RX.test(first) || SUMMARY_RX.test(cellText(row[map.narr])) || /page\s*total|cumulative\s*totals?|transaction\s*total/i.test(joined)) {
      const nums = row.map(v => parseAmount(v).v).filter(v => v != null);
      if (/opening/i.test(joined) && nums.length) opening = nums[nums.length - 1];
      if (/closing/i.test(joined) && nums.length) closing = nums[nums.length - 1];
      continue;
    }
    if (map.date !== undefined && normKey(cellText(row[map.date])) && FIELDS.statement.f.date.includes(normKey(cellText(row[map.date])))) continue; // repeated header
    const d = map.date !== undefined ? parseDateTime(row[map.date], order) : null;
    let dr = map.debit !== undefined ? parseAmount(row[map.debit]) : { v: null };
    let cr = map.credit !== undefined ? parseAmount(row[map.credit]) : { v: null };
    let amt = map.amount !== undefined ? parseAmount(row[map.amount]) : { v: null };
    const narrCell = map.narr !== undefined ? cellText(row[map.narr]) : '';
    if (!d) {
      const hasAmt = [dr.v, cr.v, amt.v].some(v => v != null && v !== 0);
      if (!hasAmt && prev && narrCell) { prev.narr = (prev.narr + ' ' + narrCell).trim(); prev.raw += ' | ' + joined.slice(0, 160); continue; } // continuation line
      if (!hasAmt) continue;
      if (!/[A-Za-z]{2}/.test(joined.replace(/\b(cr|dr)\b/ig, ''))) continue; // figures only, no date: statement summary / totals line
      rejects.push({ row: ref, reason: 'Date missing or unreadable', raw: joined.slice(0, 300) }); continue;
    }
    let D = 0, C = 0;
    if (map.debit !== undefined || map.credit !== undefined) { D = Math.abs(dr.v || 0); C = Math.abs(cr.v || 0); }
    if (!D && !C && amt.v != null) {
      let ind = amt.ind;
      if (map.drcr !== undefined) { const t = String(cellText(row[map.drcr])).trim().toUpperCase(); if (/^(D|DR|DEBIT|W|WDL|WITHDRAWAL)/.test(t)) ind = 'DR'; else if (/^(C|CR|CREDIT|DEP|DEPOSIT)/.test(t)) ind = 'CR'; }
      if (!ind) ind = amt.v < 0 ? 'DR' : null;
      if (!ind) { rejects.push({ row: ref, reason: 'Debit/credit direction not stated in source', raw: joined.slice(0, 300) }); continue; }
      if (ind === 'DR') D = Math.abs(amt.v); else C = Math.abs(amt.v);
    }
    if (!D && !C) { rejects.push({ row: ref, reason: 'No debit/credit amount', raw: joined.slice(0, 300) }); continue; }
    let bal = map.balance !== undefined ? parseAmount(row[map.balance]) : { v: null };
    let balV = bal.v; if (balV != null && bal.ind === 'DR') balV = -Math.abs(balV);
    let signFlip = false; // a minus sign inside a debit/credit column: reversal or just the bank's style — let the running balance decide
    if ((dr.v < 0 || cr.v < 0) && balV != null && prev && prev.bal != null && Math.abs(round2(prev.bal + C - D) - balV) > 0.02 && Math.abs(round2(prev.bal + D - C) - balV) <= 0.02) { [D, C] = [C, D]; signFlip = true; }
    // time: explicit column → posting date/time → date cell time → narration
    let ts = d.ts, hasTime = d.hasTime;
    const tryT = v => { const t = parseTimeStr(typeof v === 'object' && v && v.d ? pad(v.d[3]) + ':' + pad(v.d[4]) + ':' + pad(v.d[5]) : v); if (t && (t[0] || t[1] || t[2])) { const day = new Date(d.ts); ts = mkTs(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), t[0], t[1], t[2]); hasTime = true; return true; } return false; };
    if (!hasTime && map.time !== undefined) tryT(row[map.time]);
    if (!hasTime && map.postDate !== undefined) { const pd = parseDateTime(row[map.postDate], order); if (pd && pd.hasTime && isoDate(pd.ts) === isoDate(d.ts)) { ts = pd.ts; hasTime = true; } }
    if (!hasTime && narrCell) { const tm = narrCell.match(RX.time); if (tm && /\d{1,2}:\d{2}:\d{2}/.test(tm[0])) tryT(tm[0]); }
    const refCell = map.ref !== undefined ? cellText(row[map.ref]) : '';
    const utrCell = map.utr !== undefined ? cellText(row[map.utr]) : '';
    const x = extractNarr(narrCell + ' ' + (utrCell || ''), refCell || utrCell);
    const acctCell = map.acctNo !== undefined ? normAcct(cellText(row[map.acctNo])) : '';
    const t = {
      acctNoRaw: acctCell || opts.acctNo || '', ts, hasTime, vdate: map.valueDate !== undefined ? (parseDateTime(row[map.valueDate], order) || {}).ts || null : null,
      dr: round2(D), cr: round2(C), bal: balV == null ? null : round2(balV), narr: narrCell, ref: refCell, utr: (utrCell && utrCell.replace(/\s/g, '').toUpperCase()) || x.utr,
      txnId: map.txnId !== undefined ? cellText(row[map.txnId]) : '', channel: (map.channel !== undefined && detectChannel(cellText(row[map.channel])) !== 'UNKNOWN') ? detectChannel(cellText(row[map.channel])) : x.channel,
      upi: x.upi, cpAcct: x.cpAcct, cpMasked: x.cpMasked, cpIfsc: x.ifsc, cpMobile: x.mobile, cpName: x.cpName,
      src: { file: opts.fileName, sheet: grid.sheet, page: ref.page || null, row: ref.row }, raw: joined.slice(0, 300), flags: []
    };
    if (!t.hasTime) t.flags.push('NO_TIME');
    if (signFlip) t.flags.push('NEGATIVE_AMOUNT_REVERSAL');
    out.push(t); prev = t;
  }
  // group by account (bulk bank replies may carry many accounts in one sheet)
  const groups = groupBy(out, t => t.acctNoRaw || '');
  const res = [];
  for (const [acctNo, list] of groups) {
    // order: statements may be newest-first
    if (list.length > 1 && list[0].ts > list[list.length - 1].ts) list.reverse();
    // balance continuity check
    let fails = 0, checks = 0;
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1], b = list[i]; if (a.bal == null || b.bal == null) continue; checks++;
      if (Math.abs(round2(a.bal + b.cr - b.dr) - b.bal) > 0.02) { fails++; b.flags.push('BAL_MISMATCH'); }
    }
    res.push({ acctNo, txns: list, balChecks: checks, balFails: fails, order });
  }
  return { groups: res, rejects, opening, closing, order };
}

function normKyc(grid, hdr, opts) {
  const { map } = hdr; const out = [];
  for (let r = hdr.row + (hdr.rows || 1); r < grid.rows.length; r++) {
    const row = grid.rows[r]; const get = f => map[f] !== undefined ? cellText(row[map[f]]).trim() : '';
    const acctNo = normAcct(get('acctNo')); if (!acctNo || acctNo.length < 5) continue;
    const mobs = get('mobile').split(/[\/,;&\s]+|\bor\b/i).map(normPhone).filter(x => x.length >= 10);
    const alts = get('altMobile').split(/[\/,;&\s]+/).map(normPhone).filter(x => x.length >= 10);
    out.push({ acctNo, holder: get('name').toUpperCase(), mobiles: mobs.slice(0, 1), altMobiles: uniq(mobs.slice(1).concat(alts)), emails: get('email') ? get('email').split(/[,;\s]+/).filter(e => e.includes('@')).map(e => e.toLowerCase()) : [], pan: get('pan').toUpperCase(), address: get('address'), ifsc: get('ifsc').toUpperCase(), bank: get('bank'), branch: get('branch'), custId: get('custId'), openDate: get('openDate'), upi: get('upi').toLowerCase(), roleCell: get('role'), src: { file: opts.fileName, sheet: grid.sheet, row: (grid.rowRef[r] || {}).row } });
  }
  return out;
}

function normIpLog(grid, hdr, opts) {
  const { map } = hdr; const out = []; const rejects = []; const shift = (opts.tzShiftMin || 0) * 60000;
  const dv = []; for (let r = hdr.row + 1; r < Math.min(grid.rows.length, hdr.row + 300); r++) if (map.datetime !== undefined) dv.push(grid.rows[r][map.datetime]);
  const order = opts.dateOrder || detectDateOrder(dv);
  for (let r = hdr.row + (hdr.rows || 1); r < grid.rows.length; r++) {
    const row = grid.rows[r]; const ref = grid.rowRef[r] || { row: r + 1 }; const get = f => map[f] !== undefined ? row[map[f]] : '';
    const ipRaw = cellText(get('ip')); const ip = normIP(ipRaw.split(/[,\s]/)[0]); if (!ip || !/[.:]/.test(ip)) continue;
    let d = parseDateTime(get('datetime'), order);
    if (d && !d.hasTime && map.time !== undefined) { const t = parseTimeStr(get('time')); if (t) { const x = new Date(d.ts); d = { ts: mkTs(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate(), t[0], t[1], t[2]), hasTime: true }; } }
    if (!d) { rejects.push({ row: ref, reason: 'Login date/time unreadable', raw: grid.rows[r].map(cellText).join(' ').slice(0, 300) }); continue; }
    out.push({ acctNoRaw: normAcct(cellText(get('acctNo'))) || opts.acctNo || '', custId: cellText(get('custId')), ts: d.ts + shift, hasTime: d.hasTime, ip, port: +cellText(get('port')) || ipPortFrom(ipRaw) || null, channel: cellText(get('channel')), device: cellText(get('device')), event: cellText(get('event')), utr: cellText(get('utr')).toUpperCase(), mobile: normPhone(cellText(get('mobile'))), src: { file: opts.fileName, sheet: grid.sheet, page: ref.page || null, row: ref.row } });
  }
  return { rows: out, rejects };
}

/* v2: LRN / B-party circle (state of the other number), call forwarding and the raw call type — only kept when present */
function cdrExtra(row, get, ct) { const o = {}; const l = cellText(get(row, 'lrn')).replace(/\s/g, ''); if (l && l !== '-') o.lrn = l.slice(0, 12); const b = cellText(get(row, 'bCircle')).trim(); if (b && b !== '-') o.bcirc = b.slice(0, 40); const f = normPhone(cellText(get(row, 'fwd'))); if (f) o.fwd = f; if (/FORWARD|DIVERT|REDIRECT|\bCF[UBN]?\b/.test(ct)) o.ct = ct.slice(0, 30); return o; }
function normCdr(grid, hdr, opts) {
  const { map } = hdr; const rows = grid.rows; const start = hdr.row + (hdr.rows || 1); const rejects = [];
  const get = (row, f) => map[f] !== undefined ? row[map[f]] : '';
  const dv = []; for (let r = start; r < Math.min(rows.length, start + 300); r++) dv.push(get(rows[r], 'date'));
  const order = opts.dateOrder || detectDateOrder(dv);
  // target number: explicit column > option > most frequent party > filename/header text
  let target = normPhone(opts.target || '');
  if (!target && map.target === undefined && map.aParty !== undefined) {
    const cnt = new Map(); for (let r = start; r < Math.min(rows.length, start + 2000); r++) { const a = normPhone(cellText(get(rows[r], 'aParty'))), b = normPhone(cellText(get(rows[r], 'bParty'))); [a, b].forEach(x => x && cnt.set(x, (cnt.get(x) || 0) + 1)); }
    const top = Array.from(cnt).sort((a, b) => b[1] - a[1])[0]; if (top) target = top[0];
  }
  let tgtCol = ''; if (map.target !== undefined) { const cnt = new Map(); for (let r = start; r < Math.min(rows.length, start + 2000); r++) { const v = normPhone(cellText(get(rows[r], 'target'))); if (v && v.length >= 10) cnt.set(v, (cnt.get(v) || 0) + 1); } const top = Array.from(cnt).sort((a, b) => b[1] - a[1])[0]; if (top && top[1] >= 0.6 * Math.min(2000, rows.length - start)) tgtCol = top[0]; }
  if (!target && map.target === undefined) { const m = (opts.fileName + ' ' + preText(grid, hdr.row)).match(/(?:\+?91)?([6-9]\d{9})/); if (m) target = m[1]; }
  const out = [];
  for (let r = start; r < rows.length; r++) {
    const row = rows[r]; const ref = grid.rowRef[r] || { row: r + 1 };
    let tgt = map.target !== undefined ? normPhone(cellText(get(row, 'target'))) : target;
    if (map.target !== undefined && !(tgt && tgt.length >= 10) && tgtCol) tgt = tgtCol; // a blank / header value in the target column: the file's target number
    const hdrId = v => { v = String(cellText(v) || '').toUpperCase().replace(/\s/g, ''); return /[A-Z]/.test(v) && v.length >= 4 && v.length <= 20 ? v : ''; }; // bank / service SMS headers e.g. VM-SBIINB
    let a = normPhone(cellText(get(row, 'aParty'))) || hdrId(get(row, 'aParty')), b = normPhone(cellText(get(row, 'bParty'))) || hdrId(get(row, 'bParty'));
    if (!a && !b) continue;
    let d = parseDateTime(get(row, 'date'), order);
    if (d && !d.hasTime) { const t = parseTimeStr(get(row, 'time')); if (t) { const x = new Date(d.ts); d = { ts: mkTs(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate(), t[0], t[1], t[2]), hasTime: true }; } }
    if (!d) { rejects.push({ row: ref, reason: 'Call date/time unreadable', raw: row.map(cellText).join(' ').slice(0, 300) }); continue; }
    const ct = String(cellText(get(row, 'callType'))).toUpperCase();
    let other, dir;
    if (map.aParty === undefined) { other = b; dir = /IN|MTC|MT\b|TERM|RECEIV/.test(ct) ? 'IN' : /OUT|MOC|MO\b|ORIG|DIAL/.test(ct) ? 'OUT' : '?'; }
    else if (tgt && a === tgt) { other = b; dir = 'OUT'; } else if (tgt && b === tgt) { other = a; dir = 'IN'; }
    else { other = b; dir = '?'; if (!tgt) tgt = a; }
    if (/IN|MTC|INCOMING|TERM/.test(ct) && !/OUT/.test(ct)) dir = 'IN'; else if (/OUT|MOC|OUTGOING|ORIG/.test(ct)) dir = 'OUT';
    const tc = (ct + ' ' + String(cellText(get(row, 'toc'))).toUpperCase()); const kind = /SMS|SMT|SMO/.test(tc) ? 'SMS' : /GPRS|DATA|PDP|INTERNET/.test(tc) ? 'DATA' : 'CALL';
    let la = parseCoord(cellText(get(row, 'lat'))), lo = parseCoord(cellText(get(row, 'lon'))); // v2.2.1: DMS and the combined "First CGI Lat/Long" column
    if (la == null || lo == null) { const p2 = parseLatLon(cellText(get(row, 'latlon'))) || (!cellText(get(row, 'cellId')) ? parseLatLon(cellText(get(row, 'lastLatlon'))) : null); if (p2) { la = p2[0]; lo = p2[1]; } }
    if (!(la > 6 && la < 38 && lo > 67 && lo < 98)) { la = null; lo = null; }
    const cellV = cellText(get(row, 'cellId')).replace(/\s/g, ''), opV = cellText(get(row, 'operator')) || CELLDB.opFromName(opts.fileName) || CELLDB.opFromPlmn(cellV);
    const dur = parseInt(String(cellText(get(row, 'duration'))).replace(/[^\d:]/g, '').split(':').reduce((s, x) => s * 60 + (+x || 0), 0)) || 0;
    out.push({ target: tgt, other, dir, kind, ts: d.ts + (opts.tzShiftMin || 0) * 60000, hasTime: d.hasTime, dur, cell: cellV, lastCell: cellText(get(row, 'lastCell')).replace(/\s/g, ''), lac: cellText(get(row, 'lac')), imei: cellText(get(row, 'imei')).replace(/\D/g, ''), imsi: cellText(get(row, 'imsi')).replace(/\D/g, ''), roam: cellText(get(row, 'roaming')), op: opV, addr: cellText(get(row, 'address')).slice(0, 160), lat: la, lon: lo, ...cdrExtra(row, get, ct), src: { file: opts.fileName, sheet: grid.sheet, page: ref.page || null, row: ref.row } });
  }
  let sdr = null; try { sdr = (typeof cdrSdr === 'function') ? cdrSdr(grid, hdr) : null; } catch { }
  if (sdr) sdr.src = opts.fileName || '';
  return { rows: out, rejects, target, sdr };
}

function normIpdr(grid, hdr, opts) {
  const { map } = hdr; const out = []; const rejects = []; const shift = (opts.tzShiftMin || 0) * 60000;
  const dv = []; for (let r = hdr.row + 1; r < Math.min(grid.rows.length, hdr.row + 300); r++) dv.push(grid.rows[r][map.start]);
  const order = opts.dateOrder || detectDateOrder(dv);
  for (let r = hdr.row + (hdr.rows || 1); r < grid.rows.length; r++) {
    const row = grid.rows[r]; const ref = grid.rowRef[r] || { row: r + 1 }; const get = f => map[f] !== undefined ? row[map[f]] : '';
    const ip = normIP(cellText(get('ip'))); if (!ip) continue;
    const s = parseDateTime(get('start'), order); const e = parseDateTime(get('end'), order);
    if (!s) { rejects.push({ row: ref, reason: 'Session start unreadable', raw: row.map(cellText).join(' ').slice(0, 300) }); continue; }
    out.push({ msisdn: normPhone(cellText(get('msisdn'))) || cellText(get('msisdn')), name: cellText(get('subscriber')), ip, privIp: normIP(cellText(get('privIp'))), port: +cellText(get('port')) || null, portEnd: +cellText(get('portEnd')) || null, start: s.ts + shift, end: (e ? e.ts : s.ts) + shift, destIp: normIP(cellText(get('destIp'))), destPort: +cellText(get('destPort')) || null, imei: cellText(get('imei')).replace(/\D/g, ''), imsi: cellText(get('imsi')).replace(/\D/g, ''), cell: cellText(get('cellId')), addr: cellText(get('address')).slice(0, 160), src: { file: opts.fileName, sheet: grid.sheet, page: ref.page || null, row: ref.row } });
  }
  return { rows: out, rejects };
}

function normNcrp(grid, hdr, opts) {
  const { map } = hdr; const out = [];
  for (let r = hdr.row + (hdr.rows || 1); r < grid.rows.length; r++) {
    const row = grid.rows[r]; const get = f => map[f] !== undefined ? row[map[f]] : '';
    let acctNo = normAcct(cellText(get('acctNo'))), toAcct = normAcct(cellText(get('toAcct')));
    const fromAcct = normAcct(cellText(get('fromAcct')));
    // Files without the I4C "Account No./(Wallet/PG/PA) Id" column: the single account column is the layer account.
    if (map.acctNo === undefined && !fromAcct) { acctNo = toAcct; toAcct = ''; }
    // Explicit From → To files: the "to" account is the account at this layer.
    if (map.acctNo === undefined && fromAcct) { acctNo = toAcct; toAcct = ''; }
    const utr = cellText(get('utr')).replace(/\s/g, '').toUpperCase();
    if (!acctNo && !utr && !toAcct) continue;
    const lay = parseInt(String(cellText(get('layer'))).replace(/\D/g, '')); const d = parseDateTime(get('date'));
    const ifsc = cellText(get('ifsc')).toUpperCase().replace(/\s/g, '');
    const status = cellText(get('status'));
    out.push({ ackNo: cellText(get('ackNo')), layer: isNaN(lay) ? null : lay, fromAcct, acctNo, toAcct: toAcct && toAcct !== acctNo ? toAcct : '', bank: cellText(get('bank')),
      ifsc: map.acctNo !== undefined && toAcct ? '' : ifsc, toIfsc: map.acctNo !== undefined && toAcct ? ifsc : '',
      utr, amount: parseAmount(get('amount')).v || 0, disputed: parseAmount(get('disputed')).v || 0, hold: parseAmount(get('hold')).v || 0, ts: d ? d.ts : null, hasTime: d ? d.hasTime : false,
      status, action: ((a1 => a1 && a1 !== 'OTHER' ? a1 : (ncrpAction(cellText(get('remarks'))) || a1))(ncrpAction(status))), remarks: cellText(get('remarks')), atmId: cellText(get('atmId')).toUpperCase().replace(/\s/g, ''), atmPlace: cellText(get('atmPlace')),
      toBank: cellText(get('toBank')), toUtr: cellText(get('toUtr')).replace(/\s/g, '').toUpperCase(), toAmount: parseAmount(get('toAmount')).v || 0, toTs: (parseDateTime(get('toDate')) || {}).ts || null,
      chequeNo: cellText(get('chequeNo')), mid: cellText(get('mid')), tid: cellText(get('tid')), merchant: cellText(get('merchant')), actionDate: cellText(get('actionDate')),
      src: { file: opts.fileName, sheet: grid.sheet, row: (grid.rowRef[r] || {}).row } });
  }
  return ncrpTrailRows(out, grid, map);
}
/* I4C "Bank Action – Complete Trail" workbook: one sheet per action.
   · "Money Transfer to": Account No./(Wallet/PG/PA) Id = SENDER, Account No + IFSC + Bank/FIs = BENEFICIARY,
     Layer = layer of the BENEFICIARY, first UTR = the credit that brought money to the sender,
     second UTR / amount / date = this transfer; "Action Taken By bank" = the sender's bank.
   · "Transaction put on hold" / "Withdrawal through ATM / POS" / "Cash Withdrawal through Cheque" / "Other":
     action on the account; its UTR is the credit (from the transfer sheet) the action relates to; no layer column.
   Rows are converted to the canonical form used everywhere else: acctNo = account at `layer`, fromAcct = sender,
   utr / amount / ts = the credit into acctNo; action rows carry actOnly + toAmount / toTs.            */
const NCRP_ACT_WORDS = /transfer|withdraw|hold|lien|freez|atm|cheque|chq|pos\b|aeps|debit|refund|cash/i;
function ncrpSheetKind(sheet) {
  const n = String(sheet || '').toLowerCase();
  if (/money\s*transfer/.test(n)) return 'TRANSFER'; if (/hold|lien|freez/.test(n)) return 'HOLD'; if (/\batm\b/.test(n)) return 'ATM';
  if (/\bpos\b|point of sale/.test(n)) return 'POS'; if (/cheque|chq/.test(n)) return 'CHEQUE'; if (/aeps/.test(n)) return 'AEPS'; if (/^other/.test(n)) return 'OTHER'; return '';
}
const cleanTag = v => String(v || '').replace(/^\s*[^:]{0,20}:-\s*/, '').replace(/\s+/g, ' ').trim();
function ncrpTrailRows(rows, grid, map) {
  if (!rows.length) return rows;
  let kind = ncrpSheetKind(grid.sheet);
  const statusIsAction = rows.filter(r => NCRP_ACT_WORDS.test(r.status)).length > rows.length / 2;
  if (!kind && !statusIsAction && map.toAcct !== undefined && map.layer !== undefined && map.toUtr !== undefined) kind = 'TRANSFER';
  if (!kind || (kind !== 'TRANSFER' && statusIsAction && map.layer !== undefined)) return rows; // single-sheet layout: one row = account + action
  const ACT_LABEL = { HOLD: 'Transaction put on hold', ATM: 'Withdrawal through ATM', POS: 'Withdrawal through POS', CHEQUE: 'Cash Withdrawal through Cheque', AEPS: 'Withdrawal through AEPS', OTHER: 'Other' };
  return rows.map(r => {
    const base = { fmt: 'trail', sheetKind: kind, actBank: r.status };
    if (kind === 'TRANSFER') {
      if (!r.toAcct) { // bank reported the debit but no separate beneficiary account (UPI app / wallet / PG / merchant, or not given)
        const app = r.toBank || r.bank; const upi = /\bUPI\b|phonepe|paytm|google\s*pay|gpay|bhim|amazon|mobikwik|freecharge|cred\b|razorpay|cashfree|payu|billdesk|wallet|merchant/i.test(app + ' ' + r.remarks + ' ' + r.toIfsc + ' ' + r.ifsc);
        return Object.assign(r, base, { actOnly: true, action: upi ? 'UPI' : 'DEBIT', status: upi ? 'UPI / wallet / merchant payment' : 'Debit — beneficiary not reported', merchant: app, toUtr: r.toUtr || '', toAmount: r.toAmount || r.amount, amount: 0, toTs: r.toTs || r.ts, ts: null, hasTime: false, toIfsc: r.toIfsc || r.ifsc, utr: r.utr }); }
      return Object.assign(r, base, { fromAcct: r.acctNo, acctNo: r.toAcct, toAcct: '', ifsc: r.toIfsc || r.ifsc, toIfsc: '', bank: r.toBank || r.bank, toBank: '',
        parentUtr: r.utr, utr: r.toUtr || r.utr, toUtr: '', amount: r.toAmount || r.amount, toAmount: 0, ts: r.toTs || r.ts, hasTime: r.toTs ? true : r.hasTime, toTs: null,
        status: 'Money Transfer to', action: '' });
    }
    const amt = r.toAmount || r.amount || r.hold;
    return Object.assign(r, base, { actOnly: true, action: kind, status: ACT_LABEL[kind] + (r.remarks && kind === 'OTHER' ? ': ' + r.remarks : ''), toAcct: '', toIfsc: r.toIfsc || r.ifsc,
      toAmount: amt, amount: 0, toTs: r.toTs || r.ts, ts: null, hasTime: false, hold: kind === 'HOLD' ? (r.hold || amt) : r.hold,
      atmId: cleanTag(r.atmId).toUpperCase().replace(/\s/g, ''), atmPlace: cleanTag(r.atmPlace) });
  });
}
/* Layer of action-only rows (hold / ATM / POS / cheque sheets have no layer column): take it from the transfer
   that credited that account with the same UTR, else the account's own layer in the trail. Marked layerDerived. */
function ncrpDeriveLayers(rows) {
  const byUtr = new Map(), byAcct = new Map();
  for (const r of rows) { if (r.actOnly || r.layer == null) continue; const k = acctKey(r.acctNo);
    if (r.utr) byUtr.set(k + '|' + normUtr(r.utr), r.layer); if (!byAcct.has(k) || r.layer < byAcct.get(k)) byAcct.set(k, r.layer);
    if (r.toAcct) { const t = acctKey(r.toAcct); if (!byAcct.has(t) || r.layer + 1 < byAcct.get(t)) byAcct.set(t, r.layer + 1); } }
  let n = 0;
  for (const r of rows) { if (!r.actOnly || (r.layer != null && !r.layerDerived)) continue; const k = acctKey(r.acctNo);
    const l = byUtr.get(k + '|' + normUtr(r.utr)) ?? byAcct.get(k); const nl = l ?? null; if (r.layer !== nl) { r.layer = nl; r.layerDerived = nl != null; n++; } }
  return n;
}
function ncrpAction(s) { // whole words only: "account holder" is not a hold, "deposit" is not POS, "present" is not "sent"
  s = String(s || '').toLowerCase();
  if (/\b(put on hold|on hold|hold|held|lien|lien marked|freeze|frozen|freezed|debit freeze)\b/.test(s)) return 'HOLD';
  if (/\batm\b|atm withdrawal|withdrawal through atm/.test(s)) return 'ATM';
  if (/\b(cheque|chq|check)\b/.test(s)) return 'CHEQUE';
  if (/\baeps\b|aadhaar enabled|aadhar enabled/.test(s)) return 'AEPS';
  if (/\b(pos|purchase|merchant|e-?commerce)\b/.test(s)) return 'POS';
  if (/\b(transfer|transferred|moved|sent|credited)\b/.test(s)) return 'TRANSFER';
  if (/\b(withdraw|withdrawn|withdrawal|cash)\b/.test(s)) return 'CASH';
  return s.trim() ? 'OTHER' : '';
}
const idLike = v => { v = String(v || '').toUpperCase().replace(/\s/g, ''); return v.length >= 5 && v.length <= 16 && /^[A-Z0-9]+$/.test(v) && /\d/.test(v) && /[A-Z]/.test(v) ? v : ''; };
const cleanAddr = v => String(v || '').replace(/_xludf\./gi, '').replace(/^[=+\-\s]+/, '').replace(/\s+/g, ' ').trim();
function pinState(pin) {
  const p = String(pin || '').replace(/\D/g, ''); if (p.length !== 6) return ''; const p2 = +p.slice(0, 2), p3 = +p.slice(0, 3);
  if (p3 === 160) return 'Chandigarh'; if (p3 === 194) return 'Ladakh'; if (p3 === 403) return 'Goa'; if (p3 === 737) return 'Sikkim'; if (p3 === 744) return 'Andaman & Nicobar';
  if ([246, 248, 249, 263].includes(p3)) return 'Uttarakhand';
  if (p3 >= 790 && p3 <= 792) return 'Arunachal Pradesh'; if (p3 === 793 || p3 === 794) return 'Meghalaya'; if (p3 === 795) return 'Manipur'; if (p3 === 796) return 'Mizoram'; if (p3 === 797 || p3 === 798) return 'Nagaland'; if (p3 === 799) return 'Tripura';
  if ((p3 >= 813 && p3 <= 816) || p3 === 822 || (p3 >= 825 && p3 <= 835)) return 'Jharkhand';
  const M = { 11: 'Delhi', 12: 'Haryana', 13: 'Haryana', 14: 'Punjab', 15: 'Punjab', 16: 'Punjab', 17: 'Himachal Pradesh', 18: 'Jammu & Kashmir', 19: 'Jammu & Kashmir', 30: 'Rajasthan', 31: 'Rajasthan', 32: 'Rajasthan', 33: 'Rajasthan', 34: 'Rajasthan', 36: 'Gujarat', 37: 'Gujarat', 38: 'Gujarat', 39: 'Gujarat', 40: 'Maharashtra', 41: 'Maharashtra', 42: 'Maharashtra', 43: 'Maharashtra', 44: 'Maharashtra', 45: 'Madhya Pradesh', 46: 'Madhya Pradesh', 47: 'Madhya Pradesh', 48: 'Madhya Pradesh', 49: 'Chhattisgarh', 50: 'Telangana', 51: 'Andhra Pradesh', 52: 'Andhra Pradesh', 53: 'Andhra Pradesh', 56: 'Karnataka', 57: 'Karnataka', 58: 'Karnataka', 59: 'Karnataka', 60: 'Tamil Nadu', 61: 'Tamil Nadu', 62: 'Tamil Nadu', 63: 'Tamil Nadu', 64: 'Tamil Nadu', 67: 'Kerala', 68: 'Kerala', 69: 'Kerala', 70: 'West Bengal', 71: 'West Bengal', 72: 'West Bengal', 73: 'West Bengal', 74: 'West Bengal', 75: 'Odisha', 76: 'Odisha', 77: 'Odisha', 78: 'Assam', 80: 'Bihar', 81: 'Bihar', 82: 'Bihar', 83: 'Bihar', 84: 'Bihar', 85: 'Bihar' };
  if (p2 >= 20 && p2 <= 28) return 'Uttar Pradesh';
  return M[p2] || '';
}
function normAtm(grid, hdr, opts) {
  const { map } = hdr; const out = [];
  for (let r = hdr.row + (hdr.rows || 1); r < grid.rows.length; r++) {
    const row = grid.rows[r]; const get = f => map[f] !== undefined ? cellText(row[map[f]]) : '';
    const term = idLike(get('term')), cbs = idLike(get('cbs'));
    const id = (get('atmId').toUpperCase().replace(/\s/g, '')) || term || cbs; if (!id || id.length < 4) continue;
    const lat = parseFloat(get('lat')), lon = parseFloat(get('lon')); const okLL = isFinite(lat) && isFinite(lon) && lat > 5 && lat < 38 && lon > 67 && lon < 99;
    const pin = get('pincode').replace(/\D/g, '').slice(0, 6);
    out.push({ atmId: id, term: term !== id ? term : '', cbs: cbs !== id ? cbs : '', bank: get('bank'), address: uniq([cleanAddr(get('address')), cleanAddr(get('address2'))].filter(Boolean)).join(', '), city: get('city') || get('postOffice'), district: get('district'), state: get('state') || pinState(pin), pincode: pin, lat: okLL ? lat : null, lon: okLL ? lon : null });
  }
  return out;
}
function normPsDb(grid, hdr, opts) {
  const { map } = hdr; const out = [];
  for (let r = hdr.row + (hdr.rows || 1); r < grid.rows.length; r++) { const row = grid.rows[r]; const get = f => map[f] !== undefined ? cellText(row[map[f]]) : ''; const name = get('name'); if (!name) continue; const lat = parseFloat(get('lat')), lon = parseFloat(get('lon'));
    out.push({ name, district: get('district'), state: get('state'), phone: get('phone'), email: get('email'), address: get('address'), lat: isFinite(lat) && lat > 5 && lat < 38 ? lat : null, lon: isFinite(lon) && lon > 67 && lon < 99 ? lon : null }); }
  return out;
}
function normIfscDb(grid, hdr, opts) {
  const { map } = hdr; const out = [];
  for (let r = hdr.row + (hdr.rows || 1); r < grid.rows.length; r++) {
    const row = grid.rows[r]; const get = f => map[f] !== undefined ? cellText(row[map[f]]) : '';
    const ifsc = get('ifsc').toUpperCase().replace(/\s/g, ''); if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) continue;
    out.push({ ifsc, bank: get('bank'), branch: get('branch'), address: get('address'), city: get('city'), district: get('district'), state: get('state'), micr: get('micr'), contact: get('contact'), src: 'master' });
  }
  return out;
}

function normSms(grid, hdr, opts) {
  const { map } = hdr; const out = [];
  for (let r = hdr.row + (hdr.rows || 1); r < grid.rows.length; r++) {
    const row = grid.rows[r]; const get = f => map[f] !== undefined ? row[map[f]] : '';
    const msg = cellText(get('message')); if (!msg) continue;
    let d = parseDateTime(get('datetime')); if (d && !d.hasTime) { const t = parseTimeStr(get('time')); if (t) { const x = new Date(d.ts); d = { ts: mkTs(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate(), ...t), hasTime: true }; } }
    if (!d) continue;
    const otp = /\b(otp|one[\s-]?time|verification code|passcode)\b/i.test(msg) ? ((msg.match(/\b(\d{4,8})\b/) || [])[1] || 'yes') : '';
    const amt = (msg.match(/(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i) || [])[1];
    out.push({ msisdn: normPhone(cellText(get('msisdn'))) || normPhone(opts.target || ''), ts: d.ts, hasTime: d.hasTime, sender: cellText(get('sender')), msg: msg.slice(0, 500), otp: otp ? 'OTP' : '', amount: amt ? parseAmount(amt).v : null, src: { file: opts.fileName, sheet: grid.sheet, row: (grid.rowRef[r] || {}).row } });
  }
  return out;
}
