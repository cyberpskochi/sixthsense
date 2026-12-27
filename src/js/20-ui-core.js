/* =============================== UI CORE =============================== */
const SERIES = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263']; // v2.0.1: calmer dark-surface steps, checked for colour-blind separation (blue, orange, aqua first)
/* Six main tabs across the top, each with a drop-down of pages. '-Title' = section heading inside a drop-down.
   Item: [view, icon, label, one-line description, flag]  flag 'admin' = admins only.                                  */
const MENU = [
  ['CASE', 'Case', 'folder', '#00ff9d', [
    '-Start', ['cases', 'folder', 'All cases', 'Open, create or close a case'], ['start', 'upload', 'NCRP Trail (quick)', 'Only the NCRP file — graph and notices in a minute'], ['cdrstart', 'phone', 'CDR Quick', 'Only CDR files — analyzer, map and report, no case details'], ['caseup', 'grid', 'Case upload centre', 'Every upload of the case on one page'],
    '-Upload step by step', ['up_ncrp', 'tree', 'NCRP report', 'Layer-wise money trail from I4C / NCRP'], ['up_bank', 'bank', 'Bank statements', 'Excel, CSV, PDF and scanned statements'], ['up_upi', 'bolt', 'UPI app statements', 'Google Pay, PhonePe and Paytm statements (PDF)'], ['up_cdr', 'phone', 'CDR', 'Call detail records — Jio, Airtel, Vi, BSNL'], ['up_ip', 'globe', 'Login IP & IP lookup', 'Bank login IP logs and IP owner lookup'], ['import', 'folder', 'Other data', 'KYC, IPDR, SMS / OTP records'], ['quality', 'shield', 'Data quality', 'Rows that could not be read, and why']]],
  ['MONEY', 'Money Trail', 'flow', '#ffb300', [
    '-Overview', ['dashboard', 'grid', 'Dashboard', 'Case summary, layers and money flow'], ['ncrp', 'tree', 'NCRP money trail', 'Tables first; the graph when you need it'], ['verify', 'check', 'Trail verification', 'NCRP trail checked against the statements'],
    '-Statements', ['trail', 'flow', 'Statement trail', 'Money traced through the bank statements'], ['network', 'nodes', 'Network graph', 'Accounts and transfers as a graph'], ['accounts', 'bank', 'Accounts', 'Every account in the case'], ['txns', 'list', 'Transactions', 'All transactions with filters'],
    '-Checks', ['entities', 'users', 'Entities · UPI · POS', 'UPI IDs, merchants and linked persons'], ['dormant', 'clock', 'Dormant & freeze checks', 'Balance left, dormant and mule patterns'], ['geo', 'pin', 'IFSC & ATM map', 'Branches and ATM withdrawals on the map']]],
  ['PHONE', 'Phone & Location', 'phone', '#00e5ff', [
    '-CDR', ['cdrstart', 'upload', 'CDR Quick (no case)', 'Upload CDR files and analyse at once'], ['cdrsum', 'phone', 'CDR Analyzer', 'Key findings, map, journey, places, links, report'], ['cdrday', 'pin', 'CDR with money trail', 'Where each person was when the money moved'], ['telecom', 'nodes', 'Link analysis (many CDRs)', 'Direct calls, common contacts, same tower, IMEI'],
    '-Internet & places', ['ip', 'globe', 'IP intelligence', 'Login IP → IPDR → subscriber'], ['correlation', 'clock', 'Correlation timeline', 'Calls, logins and payments on one time line'], ['celldb', 'pin', 'Cell ID database', 'Cell sites and subscriber (SDR) details'], ['caf', 'users', 'CAF analysis', 'Subscriber forms (CAF): checks, links, PoS, SIM swap'], ['google', 'globe', 'Google / Gmail data', 'Google replies and Takeout: accounts, devices, login IPs'], ['mailhdr', 'mail', 'E-mail header analyzer', 'Spoofed mail, sender IP, SPF / DKIM / DMARC']]],
  ['INTEL', 'Intelligence', 'bolt', '#b388ff', [
    '-Findings', ['intel', 'bolt', 'Key findings', 'What the data shows, in plain words'], ['leads', 'flag', 'Leads', 'Observations to follow up'], ['patterns', 'chart', 'Patterns', 'Mule, layering and cash-out patterns'], ['tasks', 'check', 'Tasks', 'Investigation to-do list']]],
  ['LETTERS', 'Letters & Reports', 'letter', '#ff4d8d', [
    '-Notices', ['letters', 'letter', 'Notices (Sec. 94 / 106 BNSS)', 'Bank, ATM, cheque, POS, UPI, telecom, ISP and other notices'], ['requisitions', 'mail', 'Requisitions', 'Pending statements, KYC, CDR and IPDR'], ['reqform', 'doc', 'CDR · CAF · IP requests', 'Station proforma filled from the case; IP details ISP-wise in each ISP’s Excel format'],
    '-Reports', ['reports', 'doc', 'Reports & export', 'Case report, account report, Excel workbook']]],
  ['TOOLS', 'Tools', 'gear', '#ff8a65', [
    '-Tools', ['chat', 'msg', 'Chat viewer', 'Exported WhatsApp chats with media and analysis'], ['pdf', 'doc', 'PDF tools', 'Compress, merge, extract, edit and redact'], ['hash', 'shield', 'Hash certificate', 'Sec. 63(4)(c) BSA certificate with hash values'], ['apk', 'shield', 'APK analyzer', 'Fraud apps: what they do, where they send data, who signed them'], ['idcheck', 'check', 'Number checks', 'Aadhaar, IMEI, PAN, IFSC, UPI ID, SMS header'], ['nodal', 'phone', 'Nodal officers', 'Bank, telecom and platform nodal contacts'], ['phoneapp', 'phone', 'Phone app (Android)', 'Install SIXTH SENSE on officers’ phones'],
    '-System', ['backup', 'cloud', 'Drive backup', 'Encrypted backup to Google Drive'], ['users', 'ushield', 'Users & access', 'Approve officers and see the access log', 'admin'], ['settings', 'gear', 'Settings', 'Auto-lock, letterhead, preferences']]]
];
const NAV_BY = {}; MENU.forEach(([g, gl, gic, col, items]) => items.forEach(x => { if (Array.isArray(x)) NAV_BY[x[0]] = [x[0], x[1], x[2], col, g]; }));
NAV_BY.upload = NAV_BY.caseup;
const NAV_FREE = ['start', 'cdrstart', 'caseup', 'cases', 'settings', 'backup', 'users', 'nodal', 'hash', 'pdf', 'celldb', 'chat', 'phoneapp', 'mailhdr', 'apk', 'idcheck'];
const NAV_QCDR = ['cases', 'start', 'cdrstart', 'caseup', 'cdrsum', 'reqform', 'caf', 'google', 'mailhdr', 'apk', 'idcheck', 'telecom', 'celldb', 'chat', 'pdf', 'hash', 'nodal', 'phoneapp', 'backup', 'users', 'settings']; // CDR Quick: only what works on CDRs alone
const NAV_QUICK = ['cases', 'start', 'caseup', 'ncrp', 'letters', 'reqform', 'caf', 'google', 'mailhdr', 'apk', 'idcheck', 'chat', 'pdf', 'hash', 'nodal', 'phoneapp', 'backup', 'users', 'settings']; // an NCRP-trail-only session shows just these
const VIEWS = {}; let CHARTS = [];
function killCharts() { CHARTS.forEach(c => { try { c.destroy(); } catch {} }); CHARTS = []; if (typeof GraphKit !== 'undefined' && GraphKit.killAll) GraphKit.killAll(); }
function mkChart(canvas, cfg) {
  if (typeof Chart === 'undefined') return null;
  Chart.defaults.color = '#8fb3c9'; Chart.defaults.borderColor = 'rgba(0,229,255,.12)'; Chart.defaults.font.family = 'Rajdhani,Segoe UI,system-ui,sans-serif'; Chart.defaults.font.size = 12;
  cfg.options = Object.assign({ responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { labels: { boxWidth: 10, boxHeight: 10 } }, tooltip: { backgroundColor: 'rgba(6,23,42,.95)', borderColor: 'rgba(0,229,255,.45)', borderWidth: 1, titleColor: '#dff6ff', bodyColor: '#dff6ff' } } }, cfg.options || {});
  const ch = new Chart(canvas, cfg); CHARTS.push(ch); return ch;
}

function isAdmin() { return !!(S.user && S.user.role === 'admin'); }
const casePillInner = c => `<span>${c ? (isQuick(c) ? 'NCRP trail only' : isQuickCdr(c) ? 'CDR analysis only' : esc(c.meta.conf) + ' · ' + esc(c.meta.type)) : 'No case open'}</span><b>${c ? esc(caseTitle(c.meta)) + (c.meta.ps ? ' — ' + esc(c.meta.ps) : '') : 'Select or create a case'}</b>`;
/* After a change to the case title: refresh the header only (renderShell would empty the page that is showing). */
function refreshCaseHead() { const p = $('.case-pill'); if (p) p.innerHTML = casePillInner(S.cur); renderNav(); }
function renderShell() {
  setTimeout(() => IFSCDB.load(), 1500); // built-in IFSC branch database, in the background
  const app = $('#app'); app.hidden = false; $('#boot').hidden = true; NetFx.intensity = .55;
  const c = S.cur;
  app.innerHTML = `
  ${c && c.meta.demo ? '<div class="demo-banner">DEMO DATA — NOT REAL INVESTIGATION DATA</div>' : ''}
  <div class="layout">
    <header class="top">
      <button class="btn-g btn-sm" id="menuBtn" title="Menu">☰</button>
      <span class="brand-mark" id="brandHome" title="All cases" style="cursor:pointer"><svg viewBox="0 0 64 64" class="logoSvg"></svg></span>
      <div class="tb-title"><span class="tb-name">SIXTH SENSE</span><small>See Beyond the Data · Detect. Analyse. Act.</small></div>
      <div class="case-pill">${casePillInner(c)}</div>
      <div class="search"><input id="gsearch" type="search" placeholder="Search account, mobile, UPI, UTR, IP, IMEI, name…" title="Type and press Enter — searches the case, NCRP trail or CDR analysis that is open" enterkeyhint="search"><button type="button" class="gs-go" id="gsGo" title="Search" aria-label="Search">${icon('search').replace('<svg', '<svg width="16" height="16"')}</button></div>
      <button type="button" class="btn-g btn-sm gs-mob" id="gsMob" title="Search" aria-label="Search">${icon('search').replace('<svg', '<svg width="17" height="17"')}</button>
      <span class="grow"></span>
      <span class="chip on hide-s" title="Case data is encrypted in this browser"><span class="dot"></span>AES-256</span>
      <span class="chip hide-s ${isAdmin() ? 'adm' : 'on'}" title="${esc(S.user.email)}"><span class="dot"></span>${esc((S.user.name || S.user.email).split(' ')[0])} · ${isAdmin() ? 'ADMIN' : 'USER'}</span>
      <span class="chip hide-s mono" id="idleChip" title="Auto-lock countdown">⏱ --:--</span>
      <button class="btn-sm btn-amber" id="lockBtn" title="Lock the vault (keeps you signed in)">${icon('lock').replace('<svg', '<svg width="15" height="15"')}<span class="tb-bt"> LOCK</span></button>
      <button class="btn-sm btn-d" id="outBtn" title="Sign out">${icon('power').replace('<svg', '<svg width="15" height="15"')}<span class="tb-bt"> SIGN OUT</span></button>
      <div class="avatar" title="${esc(S.user.email)}">${S.user.picture ? `<img src="${esc(S.user.picture)}" referrerpolicy="no-referrer" alt="">` : esc((S.user.name || S.user.email)[0].toUpperCase())}</div>
    </header>
    <nav class="mtabs" id="nav"></nav>
    <main class="main"><div class="content" id="content"></div><nav class="bbar" id="bbar" aria-label="Main pages"></nav><div class="mfoot">© ARUN R · SIXTH SENSE v${CONFIG.VERSION} · AES-256 vault${Vault.sessionOnly ? ' · session-only' : ''}</div></main>
  </div>`;
  paintLogos(app); renderNav(); applyNavMode();
  $('#brandHome').onclick = () => go(S.cur ? (isQuick(S.cur) ? 'ncrp' : isQuickCdr(S.cur) ? 'cdrsum' : 'dashboard') : 'cases');
  $('#lockBtn').onclick = () => lockApp('Locked by user');
  $('#outBtn').onclick = () => signOut('Signed out');
  $('#menuBtn').onclick = e => { e.stopPropagation(); const n = $('#nav'), h = $('.top'); if (h) n.style.top = Math.round(h.getBoundingClientRect().bottom) + 'px'; n.classList.toggle('open'); };
  const gs = $('#gsearch'); if (gs) gs.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (gs.value.trim()) globalSearch(gs.value.trim()); else toast('Type an account number, mobile, UTR, UPI ID, IMEI, name or tower, then press Enter.', 'ok', 4000); } });
  const gg = $('#gsGo'); if (gg) gg.onclick = () => { const v = gs && gs.value.trim(); if (v) globalSearch(v); else if (gs) { gs.focus(); toast('Type what to search, then press Enter.', 'ok', 3000); } };
  // phones and tablets: the bar is hidden, the ⌕ button asks for the text
  const gm = $('#gsMob'); if (gm) gm.onclick = () => { const m = modal({ title: 'Search', size: 'sm', body: `<input id="gsM" type="search" enterkeyhint="search" style="width:100%" placeholder="Account, mobile, UTR, UPI, IMEI, name, tower…" value="${esc((gs && gs.value) || '')}"><div class="small dim" style="margin-top:6px">Searches the case, NCRP trail or CDR analysis that is open.</div>`, foot: '<button data-c>Cancel</button><button class="btn-p" data-o>Search</button>' }); const inp = $('#gsM', m.el); const run = () => { const v = inp.value.trim(); if (!v) return inp.focus(); m.close(); if (gs) gs.value = v; globalSearch(v); }; inp.focus(); inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); run(); } }); $('[data-o]', m.el).onclick = run; $('[data-c]', m.el).onclick = () => m.close(); };
}
function renderNav() {
  const c = S.cur; const quick = isQuick(c), qcdr = isQuickCdr(c); const nav = $('#nav'); if (!nav) return;
  const cnt = { up_ncrp: c && c.work.ncrp.length ? nfmt(c.work.ncrp.length) : '', up_bank: c ? c.accts.filter(a => (IX.txByAcct.get(a.id) || []).length).length + '/' + c.accts.length : '', up_cdr: c && c.telecom.cdr.length ? uniq(c.telecom.cdr.map(r => r.target)).length : '', up_ip: c && c.ip.logs.length ? nfmt(c.ip.logs.length) : '', accounts: c ? c.accts.length : '', txns: c ? nfmt(c.txns.length) : '', users: isAdmin() && ADM.pending ? ADM.pending + ' new' : '', chat: typeof CHAT !== 'undefined' && CHAT.chats.length ? CHAT.chats.length : '' };
  const curG = (NAV_BY[S.view] || [])[4];
  const item = (x, col) => { const [k, ic, t, d, fl] = x; if (fl === 'admin' && !isAdmin()) return ''; if (quick && !NAV_QUICK.includes(k)) return ''; if (qcdr && !NAV_QCDR.includes(k)) return ''; const need = !c && !NAV_FREE.includes(k);
    return `<a data-v="${k}" class="mi${S.view === k || (k === 'caseup' && S.view === 'upload') ? ' on' : ''}${need ? ' needcase' : ''}" style="--pc:${col}" title="${need ? 'Open a case first' : esc(d || t)}">${icon(ic)}<span class="mi-t"><b>${esc(t)}</b><small>${esc(d || '')}</small></span>${cnt[k] ? `<span class="cnt">${cnt[k]}</span>` : ''}</a>`; };
  nav.innerHTML = `<div class="mt-row">${MENU.map(([g, gl, gic, col, items]) => {
    const secs = []; let curS = null; items.forEach(x => { if (typeof x === 'string') { curS = { t: x.slice(1), l: [] }; secs.push(curS); } else { const h = item(x, col); if (h) { if (!curS) { curS = { t: '', l: [] }; secs.push(curS); } curS.l.push(h); } } });
    const vis = secs.filter(s2 => s2.l.length); if (!vis.length) return '';
    return `<div class="mt${curG === g ? ' cur' : ''}" data-g="${g}" style="--pc:${col}"><button class="mt-h" data-g="${g}">${icon(gic)}<span>${esc(gl)}</span><i class="chev">▾</i></button>
      <div class="mt-dd${vis.length > 1 && vis.reduce((a, s2) => a + s2.l.length, 0) > 6 ? ' wide' : ''}">${vis.map(s2 => `<div class="mt-sec">${s2.t ? `<div class="mt-st">${esc(s2.t)}</div>` : ''}${s2.l.join('')}</div>`).join('')}</div></div>`; }).join('')}
    <span class="grow"></span><span class="mt-cur" title="Current page">${(() => { const nv = NAV_BY[S.view]; return nv ? `<i style="background:${nv[3]}"></i>${esc(nv[2])}` : ''; })()}</span></div>`;
  const closeAll = () => { $$('#nav .mt.open').forEach(x => x.classList.remove('open')); };
  $$('#nav .mt-h').forEach(b => { b.onclick = e => { e.stopPropagation(); const m = b.parentElement; const was = m.classList.contains('open'); if (was && Date.now() - (m._ht || 0) < 700) return; /* just opened by hovering: a click keeps it open */ closeAll(); if (!was) m.classList.add('open'); };
    b.parentElement.onmouseenter = () => { if (window.matchMedia('(hover:hover) and (min-width:900px)').matches && $('#nav .mt.open') && !b.parentElement.classList.contains('open')) { closeAll(); b.parentElement.classList.add('open'); b.parentElement._ht = Date.now(); } }; });
  $$('#nav a.mi').forEach(a => a.onclick = e => { e.preventDefault(); closeAll(); nav.classList.remove('open'); go(a.dataset.v); });
  const bb = $('#bbar'); if (bb) { const home = c ? (quick ? 'ncrp' : qcdr ? 'cdrsum' : 'dashboard') : 'cases'; const B = qcdr ? [['cdrsum', 'grid', 'Analyzer'], ['cdrstart', 'upload', 'Upload'], ['cdr:map', 'pin', 'Map'], ['cdr:report', 'doc', 'Report'], ['menu', 'list', 'Menu']] : [[home, 'grid', 'Home'], ['caseup', 'upload', 'Upload'], [quick ? 'start' : 'ncrp', 'tree', 'NCRP'], ['letters', 'letter', 'Notices'], ['menu', 'list', 'Menu']];
    bb.innerHTML = B.map(([k, ic, t]) => `<button data-bb="${k}" class="${S.view === k || (k === 'caseup' && S.view === 'upload') ? 'on' : ''}">${icon(ic)}<span>${t}</span></button>`).join('');
    $$('[data-bb]', bb).forEach(b => b.onclick = e => { e.stopPropagation(); if (b.dataset.bb === 'menu') { const n = $('#nav'), h = $('.top'); if (h) n.style.top = Math.round(h.getBoundingClientRect().bottom) + 'px'; n.classList.toggle('open'); return; } nav.classList.remove('open'); const k = b.dataset.bb; if (k.startsWith('cdr:')) { CDA.tab = k.slice(4); CDA.jump = true; go('cdrsum'); } else go(k); }); }
  if (!renderNav.bound) { renderNav.bound = true; document.addEventListener('click', e => { if (!e.target.closest('#nav')) { $$('#nav .mt.open').forEach(x => x.classList.remove('open')); const n = $('#nav'); if (n) n.classList.remove('open'); } }); document.addEventListener('keydown', e => { if (e.key === 'Escape') $$('#nav .mt.open').forEach(x => x.classList.remove('open')); }); }
}
/* v2: no side menu any more — the page always uses the full width. Kept for older callers. */
function applyNavMode() { }
function go(view, arg) {
  if (!Libs.done) { const el = $('#content'); if (el) el.innerHTML = `<div class="empty" style="margin-top:60px"><div class="spin"></div>Loading analysis modules…</div>`; Libs.load().then(() => go(view, arg)); return; }
  const FREE = NAV_FREE;
  if (view === 'upload' || view === 'caseup') view = S.cur && !isQuick(S.cur) && !isQuickCdr(S.cur) ? 'upload' : (view === 'caseup' ? 'caseup' : isQuickCdr(S.cur) ? 'cdrstart' : 'start'); // an open full case shows the complete upload centre
  if (view === 'dashboard' && isQuick(S.cur)) view = S.cur.work.ncrp.length ? 'ncrp' : 'start';
  if (isQuickCdr(S.cur) && (view === 'dashboard' || view === 'up_cdr')) view = view === 'dashboard' && S.cur.telecom.cdr.length ? 'cdrsum' : 'cdrstart';
  if (!S.cur && !FREE.includes(view)) { toast(S.index.length ? 'Open a case first: click a case tile below.' : 'No case yet: click “＋ New case” or “▶ Load demo case” first.', 'warn', 4500); view = 'cases'; setTimeout(() => $$('#cNew,#cDemo,.tile').forEach(b => { b.classList.add('flash'); setTimeout(() => b.classList.remove('flash'), 2400); }), 50); }
  if (view === 'users' && !isAdmin()) { toast('Only an admin can manage users.', 'err'); view = S.cur ? 'dashboard' : 'cases'; }
  if (view === 'dashboard' && S.cur && !S.cur.meta.demo && !S.cur.txns.length && !S.cur.work.ncrp.length && !S.cur.telecom.cdr.length) view = 'up_ncrp';
  const prevView = S.view; S.view = view; S.viewArg = arg; killCharts(); renderNav(); applyNavMode();
  const el = $('#content'); el.scrollTop = 0; el.innerHTML = '';
  if (prevView !== view && (document.scrollingElement || document.documentElement).scrollTop) window.scrollTo(0, 0); // phones scroll the whole page: a new page starts at its top
  try { (VIEWS[view] || VIEWS.dashboard)(el, arg); }
  catch (e) { console.error(e); el.innerHTML = `<div class="notice err">This view failed to render: ${esc(e.message)}</div>`; }
}
function pageHead(title, sub, actions = '') {
  const nv = NAV_BY[S.view] || ['', 'grid', '', '#00e5ff'];
  if (['MONEY', 'PHONE', 'INTEL'].includes(nv[4]) && S.cur) actions += `<button class="btn-sm" data-ptask="${esc(title)}" title="Add an investigation task from this page">＋ Task</button>`;
  return `<div class="crumb">${esc(S.cur ? caseTitle(S.cur.meta) : CONFIG.APP_NAME)} › ${esc(title)}</div><div class="pagehead"><div class="ph"><div class="hexi" style="--pc:${nv[3]}">${icon(nv[1])}</div><div><h2>${esc(title)}</h2>${sub ? `<p>${sub}</p>` : ''}</div></div><div class="row no-print">${actions}</div></div>`;
}
function kpi(label, value, sub = '', color = 'rgba(0,229,255,.3)') {
  const m = String(color).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/); const solid = m ? `rgb(${m[1]},${m[2]},${m[3]})` : color;
  return `<div class="card kpi" style="--kc:${color.replace(/,\s*[\d.]+\)$/, ',.35)')};--kc2:${solid}"><div class="pulse"></div><div class="l">${esc(label)}</div><div class="v">${esc(value)}</div>${sub !== '' && sub != null ? `<div class="s">${esc(sub)}</div>` : ''}</div>`; // label, value and caption are always escaped (data such as bank names can reach them)
}
function emptyState(msg, btn) { return `<div class="empty">${msg}${btn ? `<div style="margin-top:10px">${btn}</div>` : ''}</div>`; }

/* ------------------------------ virtual table ------------------------------ */
function vtable(host, opt) {
  const rowH = opt.rowH || 30; let rows = opt.rows || []; let sortK = null, sortDir = 1; let selected = opt.selected || null;
  const wrap = document.createElement('div'); wrap.className = 'vt'; wrap.style.height = (opt.height || 520) + 'px';
  const totalW = sum(opt.cols, c => c.w || 120);
  wrap.innerHTML = `<div class="vh" style="width:${totalW}px">${opt.cols.map((c, i) => `<div data-i="${i}" style="width:${c.w || 120}px${c.num ? ';text-align:right' : ''}" title="${esc(c.label)}">${esc(c.label)}</div>`).join('')}</div><div class="vb" style="position:relative;width:${totalW}px"></div>`;
  host.appendChild(wrap); const body = $('.vb', wrap);
  function draw() {
    if (!wrap.isConnected || !S.cur) return;
    body.style.height = rows.length * rowH + 'px';
    const top = wrap.scrollTop - 34, h = wrap.clientHeight; const a = Math.max(0, Math.floor(top / rowH) - 8), b = Math.min(rows.length, Math.ceil((top + h) / rowH) + 8);
    let html = '';
    for (let i = a; i < b; i++) {
      const r = rows[i]; const cls = (opt.rowClass ? opt.rowClass(r) : '') + (selected && selected.has && selected.has(opt.key ? opt.key(r) : i) ? ' sel' : '');
      html += `<div class="vr ${cls}" data-r="${i}" style="top:${i * rowH}px;height:${rowH}px">` + opt.cols.map(c => `<div class="${c.num ? 'num' : ''}${c.cls ? ' ' + c.cls(r) : ''}" style="width:${c.w || 120}px">${c.html ? c.html(r) : esc(c.get ? c.get(r) : r[c.k])}</div>`).join('') + '</div>';
    }
    body.innerHTML = html;
  }
  wrap.addEventListener('scroll', () => requestAnimationFrame(draw));
  body.addEventListener('click', e => { const vr = e.target.closest('.vr'); if (!vr || e.target.closest('a,button,input')) return; opt.onClick && opt.onClick(rows[+vr.dataset.r], e); });
  $('.vh', wrap).addEventListener('click', e => { const d = e.target.closest('[data-i]'); if (!d) return; const c = opt.cols[+d.dataset.i]; const f = c.sort || c.get || (r => r[c.k]); if (sortK === d.dataset.i) sortDir *= -1; else { sortK = d.dataset.i; sortDir = 1; } rows = rows.slice().sort((x, y) => { const a = f(x), b = f(y); return (a > b ? 1 : a < b ? -1 : 0) * sortDir; }); draw(); });
  draw(); new ResizeObserver(() => draw()).observe(wrap);
  return { set(r) { rows = r; wrap.scrollTop = 0; draw(); }, redraw: draw, rows: () => rows, el: wrap };
}
function simpleTable(cols, rows, opt = {}) {
  if (!rows.length) return emptyState(opt.empty || 'No records.');
  const cap = opt.limit === 0 ? 0 : (opt.limit || 1500); // very long tables freeze the browser: show the first rows, the rest via filter / export
  if (cap && rows.length > cap) return simpleTable(cols, rows.slice(0, cap), Object.assign({}, opt, { limit: 0 })) + `<div class="small dim" style="margin-top:6px">Showing the first ${nfmt(cap)} of ${nfmt(rows.length)} rows — use the filter or Export to Excel for all rows.</div>`;
  return `<div class="tbl-wrap" style="max-height:${opt.maxH || 520}px"><table class="tbl"><thead><tr>${cols.map(c => `<th class="${c.num ? 'num' : ''}">${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr class="${opt.click ? 'click' : ''}" data-i="${i}">${cols.map(c => `<td class="${c.num ? 'num' : ''}">${c.html ? c.html(r) : esc(c.get ? c.get(r) : r[c.k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function bindRows(host, rows, fn) { $$('tr.click', host).forEach(tr => tr.onclick = e => { if (e.target.closest('button,a,input,select')) return; fn(rows[+tr.dataset.i]); }); }
function exportTable(name, cols, rows) {
  const data = [cols.map(c => c.label)].concat(rows.map(r => cols.map(c => { const v = c.x ? c.x(r) : c.get ? c.get(r) : r[c.k]; return safeCell(v == null ? '' : v); })));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data), name.slice(0, 30));
  XLSX.writeFile(wb, `${CONFIG.FILE_PREFIX}_${fileSafe(S.cur ? S.cur.meta.id : 'ADMIN')}_${fileSafe(name)}.xlsx`); audit('Exported table', name);
}

/* the same table as a PDF (landscape A4, Latin text) */
function exportTablePdf(name, cols, rows) {
  const { jsPDF } = window.jspdf; const pdf = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape', compress: true }); const W = pdf.internal.pageSize.getWidth();
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(13); pdf.text(String(name).replace(/₹/g, 'Rs.'), 40, 40); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8.5); pdf.setTextColor(90); pdf.text((S.cur ? (S.cur.meta.crimeNo || S.cur.meta.id) + ' · ' : '') + 'made ' + fmtDT(Date.now() + 5.5 * 3600000), 40, 56); pdf.setTextColor(0);
  pdf.autoTable({ startY: 66, head: [cols.map(c => c.label)], body: rows.map(r => cols.map(c => { const v = c.x ? c.x(r) : c.get ? c.get(r) : r[c.k]; return String(v == null ? '' : v).replace(/₹\s?/g, 'Rs. '); })), theme: 'grid', margin: { left: 40, right: 40 }, styles: { fontSize: 8, cellPadding: 3, overflow: 'linebreak' }, headStyles: { fillColor: [22, 32, 90], textColor: 255 } });
  const n = pdf.internal.getNumberOfPages(); for (let i = 1; i <= n; i++) { pdf.setPage(i); pdf.setFontSize(7.5); pdf.setTextColor(140); pdf.text(`Page ${i} of ${n}`, W - 40, pdf.internal.pageSize.getHeight() - 18, { align: 'right' }); }
  pdf.save(`${CONFIG.FILE_PREFIX}_${fileSafe(S.cur ? S.cur.meta.id : 'ADMIN')}_${fileSafe(name).slice(0, 60)}.pdf`); audit('Exported table (PDF)', name);
}

/* ------------------------------ global search ------------------------------ */
/* Search in the open case / NCRP trail / CDR analysis: accounts, NCRP trail rows, numbers, transactions, CDR records,
   IP logins and IPDR. v2.3: works in every mode, never stops on an incomplete record, and opens the right page. */
function globalSearch(q) {
  q = String(q || '').trim(); if (!q) return; const c = S.cur;
  if (!c) { toast('Open a case, an NCRP trail or a CDR analysis first — the search looks inside the one that is open.', 'warn', 5000); return; }
  try { gsShow(q, gsFind(c, q)); audit('Search', q); } catch (e) { console.error(e); toast('Search could not finish: ' + e.message, 'err', 6000); }
}
function gsFind(c, q) {
  const Q = q.toLowerCase(), QU = q.toUpperCase().replace(/\s/g, ''), qd = q.replace(/\D/g, ''), qn = normPhone(q) || '', qa = acctKey(q) || '', qi = normIP(q);
  const txt = v => String(v == null ? '' : v); const has = (v, x, min) => x.length >= min && txt(v).toLowerCase().includes(x.toLowerCase());
  const amt = /^[\d,]+(\.\d{1,2})?$/.test(q.replace(/^rs\.?\s*/i, '')) && (q.includes(',') || q.includes('.') || qd.length <= 7) ? parseFloat(q.replace(/^rs\.?\s*/i, '').replace(/,/g, '')) : null;
  const R = { accts: [], ncrp: [], ncrpAcc: [], nums: [], txns: [], cdr: [], ips: [], ipdr: [] };
  const akey = v => acctKey(txt(v)) || '';
  R.accts = (c.accts || []).filter(a => (qa.length >= 4 && akey(a.acctNo).includes(qa)) || has(a.holder, Q, 3) || ((a.mobiles || []).concat(a.altMobiles || []).some(m => qn.length >= 6 && txt(m).includes(qn))) || (a.pan && txt(a.pan).toLowerCase() === Q) || (a.emails || []).some(e => has(e, Q, 4)) || ((a.kyc && a.kyc.upi) || []).some(u => has(u, Q, 4)) || (a.ifsc && txt(a.ifsc).toUpperCase() === QU));
  const W = (c.work && c.work.ncrp) || [];
  R.ncrp = W.filter(r => (qa.length >= 4 && [r.acctNo, r.fromAcct, r.toAcct].some(v => v && akey(v).includes(qa))) || (QU.length >= 4 && [r.utr, r.toUtr].some(v => v && txt(v).toUpperCase().includes(QU))) || (qd.length >= 4 && r.ackNo && txt(r.ackNo).includes(qd)) || [r.bank, r.toBank, r.remarks, r.atmPlace, r.merchant].some(v => has(v, Q, 3)) || (QU.length >= 4 && [r.ifsc, r.toIfsc, r.atmId].some(v => v && txt(v).toUpperCase() === QU)) || (amt != null && amt > 0 && [r.amount, r.disputed, r.hold, r.toAmount].some(v => Math.abs((v || 0) - amt) < .005))).slice(0, 2000);
  if (R.ncrp.length && typeof ncrpModel === 'function') { const m = ncrpModel(Object.assign({}, NCRPF, { cash: 1, ack: '' })); const want = new Set(); for (const r of R.ncrp) for (const v of [r.acctNo, r.fromAcct, r.toAcct]) if (v && (qa.length < 4 || akey(v).includes(qa) || amt != null || QU.length >= 4)) want.add(akey(v));
    for (const n of m.N.values()) if (!n.exit && !n.unknown && want.has(akey(n.id)) && (qa.length < 4 || akey(n.id).includes(qa) || !R.ncrp.some(r => akey(r.acctNo).includes(qa)))) R.ncrpAcc.push(n); R.ncrpAcc = R.ncrpAcc.slice(0, 60); R.model = m; }
  R.nums = Array.from((IX.numInfo && IX.numInfo.values()) || []).filter(x => qn.length >= 6 && txt(x.num).includes(qn)).slice(0, 60);
  R.txns = (c.txns || []).filter(t => (QU.length >= 4 && [t.utr, t.ref, t.id].some(v => v && txt(v).toUpperCase().includes(QU))) || (t.upi && has(t.upi, Q, 4)) || has(t.narr, Q, 4) || (amt != null && amt > 0 && Math.abs((t.dr || t.cr || 0) - amt) < .005)).slice(0, 500);
  const cdr = (c.telecom && c.telecom.cdr) || []; const nm = typeof cpName === 'function' ? cpName : () => '';
  R.cdr = cdr.filter(r => (qd.length >= 5 && qd.length <= 13 && (txt(r.target).includes(qn || qd) || txt(r.other).includes(qn || qd))) || (qd.length >= 8 && (txt(r.imei).startsWith(qd) || txt(r.imsi).startsWith(qd))) || (Q.length >= 3 && !qd && has(nm(r.other), Q, 3)) || (QU.length >= 4 && txt(r.cell).toUpperCase() === QU) || has(r.addr, Q, 4)).slice(0, 2000);
  R.ips = ((c.ip && c.ip.logs) || []).filter(l => (qi && l.ip === qi) || (l.device && txt(l.device).toLowerCase() === Q)).slice(0, 500);
  R.ipdr = ((c.ip && c.ip.ipdr) || []).filter(r => (qi && r.ip === qi) || (qn && r.msisdn === qn)).slice(0, 500);
  R.caf = ((c.work && c.work.caf) || []).filter(r => (qn.length >= 6 && (String(r.mobile).includes(qn) || (r.altNums || []).some(a => a.includes(qn)))) || has(r.name, Q, 3) || has(r.father, Q, 3) || has(r.posName, Q, 3) || (QU.length >= 4 && [r.posCode, r.imsi, r.cafNo].some(v => v && String(v).toUpperCase().includes(QU)))).slice(0, 200);
  const G = (c.work && c.work.google) || {}; R.gacc = (G.accounts || []).filter(a => has(a.email, Q, 3) || has(a.name, Q, 3) || has(a.recoveryEmail, Q, 3) || (qn.length >= 6 && (a.phones || []).some(p => String(p.num).includes(qn)))); R.gip = (G.ips || []).filter(e => qi && e.ip === qi).slice(0, 200);
  return R;
}
function gsShow(q, R) {
  const sec = (title, n, html) => n ? `<h4 style="margin:14px 0 6px">${title} <span class="dim">(${nfmt(n)})</span></h4>${html}` : '';
  const total = R.accts.length + R.ncrp.length + R.nums.length + R.txns.length + R.cdr.length + R.ips.length + R.ipdr.length + (R.caf || []).length + (R.gacc || []).length + (R.gip || []).length;
  const cdrNums = uniq(R.cdr.map(r => r.target));
  const body = !total ? `<div class="empty" style="padding:18px">Nothing found for “${esc(q)}” in this ${isQuick(S.cur) ? 'NCRP trail' : isQuickCdr(S.cur) ? 'CDR analysis' : 'case'}.<div class="small dim" style="margin-top:8px">Account numbers and UTRs: type at least 4 characters · mobile numbers: 6 digits or more · IMEI: 8 digits or more · amounts: like 49,999 or 2500.00</div></div>` :
    `<div class="cp-chips">${[['Accounts', R.accts.length + R.ncrpAcc.length], ['NCRP trail rows', R.ncrp.length], ['Numbers', R.nums.length], ['Transactions', R.txns.length], ['CDR records', R.cdr.length], ['IP / IPDR', R.ips.length + R.ipdr.length]].filter(x => x[1]).map(([t, n]) => `<span class="chip on">${t}: <b>${nfmt(n)}</b></span>`).join('')}</div>` +
    sec('Accounts in the NCRP trail', R.ncrpAcc.length, R.ncrpAcc.map(n => `<div class="sr-item" data-na="${esc(n.id)}"><span class="chip ${n.layer === 0 ? 'on' : 'adm'}">${n.layer == null ? '—' : n.layer === 0 ? 'Complainant' : 'L' + n.layer}</span> <span class="mono">${esc(n.id)}</span> <span class="dim">${esc(n.bank || '')}${n.ifsc ? ' · ' + esc(n.ifsc) : ''}</span> · in ${inr(n.in || 0)}${n.hold ? ' · on hold ' + inr(n.hold) : ''}</div>`).join('')) +
    sec('Case accounts', R.accts.length, R.accts.map(a => `<div class="sr-item" data-a="${a.id}">${badge(a.role || 'Unassigned', roleColor(a.role))} <span class="mono">${esc(a.acctNo)}</span> ${esc(a.holder || '')} <span class="dim">${esc(a.bank || '')}</span></div>`).join('')) +
    sec('NCRP trail rows', R.ncrp.length, `<div class="tbl-wrap" style="max-height:260px">${simpleTable([{ label: 'Layer', get: r => r.layer == null ? '' : r.layer }, { label: 'Date', get: r => r.ts ? fmtDT(r.ts, r.hasTime) : '' }, { label: 'From', get: r => r.fromAcct || '' }, { label: 'To account', get: r => r.acctNo || '' }, { label: 'Bank', get: r => r.bank || '' }, { label: 'Amount', num: 1, get: r => inr(r.amount || 0) }, { label: 'UTR', get: r => r.utr || '' }, { label: 'Action', get: r => r.action || r.status || '' }], R.ncrp.slice(0, 200))}</div>`) +
    sec('Numbers', R.nums.length, R.nums.map(n => `<div class="sr-item" data-n="${n.num}"><span class="mono">${n.num}</span> <span class="small muted">${esc((n.links || []).map(l => l.kind + ': ' + l.label).join('; '))}</span></div>`).join('')) +
    sec('Transactions', R.txns.length, R.txns.slice(0, 60).map(t => `<div class="sr-item" data-t="${t.id}"><span class="mono">${t.id}</span> ${fmtDT(t.ts, t.hasTime)} <b class="${t.dr ? 'dr' : 'cr'}">${inr(t.dr || t.cr)}</b> <span class="small muted">${esc(String(t.narr || '').slice(0, 70))}</span></div>`).join('')) +
    sec('CDR records', R.cdr.length, R.cdr.slice(0, 30).map(r => `<div class="small">${fmtDT(r.ts)} <span class="mono">${esc(r.target)}</span> ${r.dir === 'OUT' ? '→' : r.dir === 'IN' ? '←' : '·'} <span class="mono">${esc(r.other || '')}</span>${typeof cpName === 'function' && cpName(r.other) ? ' (' + esc(cpName(r.other)) + ')' : ''} ${esc(r.kind)}${r.kind === 'CALL' ? ' ' + (r.dur || 0) + 's' : ''} · ${esc(r.addr || r.cell || '')}</div>`).join('') + `<div class="row" style="margin-top:8px"><button class="btn-sm btn-p" data-gcdr>Show all ${nfmt(R.cdr.length)} in the CDR Analyzer (Search & filter)</button></div>`) +
    sec('CAF (subscriber forms)', R.caf.length, R.caf.map(r => `<div class="sr-item" data-gcaf="1"><span class="mono">${esc(r.mobile)}</span> ${esc(r.name || '')} <span class="small dim">${esc([r.operator, r.posName, r.act ? fmtDT(r.act) : ''].filter(Boolean).join(' · '))}</span></div>`).join('')) +
    sec('Google accounts', R.gacc.length + R.gip.length, R.gacc.map(a => `<div class="sr-item" data-ggo="1">${esc(a.email || a.id)} <span class="small dim">${esc(a.name || '')}</span></div>`).join('') + R.gip.slice(0, 30).map(e => `<div class="small sr-item" data-ggo="1">${fmtDT(e.ts)} ${esc(e.ip)} → ${esc(e.acct)} ${esc(e.type || '')}</div>`).join('')) +
    sec('IP logins · IPDR', R.ips.length + R.ipdr.length, R.ips.slice(0, 30).map(l => `<div class="small">${fmtDT(l.ts)} ${esc(l.ip)} → ${esc(acctLabel(IX.acctById.get(l.acctId)))} ${esc(l.channel || '')}</div>`).join('') + R.ipdr.slice(0, 30).map(r => `<div class="small">IPDR ${esc(r.ip)}:${r.port || ''} ${fmtDT(r.start)}–${fmtTime(r.end)} → ${esc(r.msisdn)}</div>`).join(''));
  const m = modal({ title: 'Search: ' + esc(q), body, foot: false }); const root = m.el || document;
  $$('[data-a]', root).forEach(x => x.onclick = () => { m.close(); openAccount(x.dataset.a); });
  $$('[data-t]', root).forEach(x => x.onclick = () => { m.close(); openTx(x.dataset.t); });
  $$('[data-n]', root).forEach(x => x.onclick = () => { m.close(); openNumber(x.dataset.n); });
  $$('[data-na]', root).forEach(x => x.onclick = () => { m.close(); ncrpNodeModal(R.model, x.dataset.na); });
  $$('[data-gcaf]', root).forEach(x => x.onclick = () => { m.close(); CAFV.q = q; CAFV.tab = 'list'; go('caf'); }); $$('[data-ggo]', root).forEach(x => x.onclick = () => { m.close(); GOV.tab = 'ip'; GOV.q = q; go('google'); });
  const gc = $('[data-gcdr]', root); if (gc) gc.onclick = () => { m.close(); const qd = q.replace(/\D/g, ''); CGL.log = Object.assign({}, CGL.log, { num: qd.length >= 5 && qd.length <= 13 && !/[a-z]/i.test(q) ? (normPhone(q) || qd) : '' }); CDA.q = CGL.log.num ? '' : q; CDA.num = '*'; CDA.tab = 'log'; go('cdrsum'); };
}

/* ------------------------------ lock / idle ------------------------------ */
function touch() { S.lastActivity = Date.now(); }
['mousemove', 'keydown', 'click', 'scroll', 'touchstart'].forEach(e => document.addEventListener(e, touch, { passive: true, capture: true }));
setInterval(() => {
  if (!Vault.key) return; const left = (S.prefs.autoLockMin || 15) * 60000 - (Date.now() - S.lastActivity);
  const ch = $('#idleChip'); if (ch) { const s = Math.max(0, Math.round(left / 1000)); ch.textContent = '⏱ ' + pad(Math.floor(s / 60)) + ':' + pad(s % 60); ch.style.color = s < 60 ? 'var(--red)' : ''; }
  if (left <= 0) lockApp('Auto-locked after inactivity');
}, 1000);
setInterval(async () => { // optional auto-backup (explicitly enabled only)
  if (!Vault.key || !S.cur || !S.prefs.autoBackup || S.cur.meta.demo || !GAuth.valid() || !S.cur._changedSinceBackup) return;
  const last = S.cur._lastAuto || 0; if (Date.now() - last < (S.prefs.autoBackupMin || 30) * 60000) return;
  S.cur._lastAuto = Date.now(); try { await backupCaseToDrive(); toast('Auto-backup to Google Drive complete', 'ok'); } catch (e) { toast('Auto-backup failed: ' + e.message, 'warn'); }
}, 60000);
async function lockApp(reason) {
  try { await saveNow(); } catch {}
  try { await Vault.forget(); } catch {}
  Vault.lock(); GEO.reset(); NODAL.reset(); S.cur = null; S.derived = null; S.index = []; NCRP_MEMO.clear(); ACCT_KEY_MEMO.clear(); chatWipe(); killCharts(); $('#modalRoot').innerHTML = '';
  $('#app').innerHTML = ''; $('#app').hidden = true; showVaultScreen(reason, true);
}
window.addEventListener('beforeunload', e => { if (S.dirty.size) { saveNow(); e.preventDefault(); e.returnValue = ''; } });

document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-ptask]'); if (b && S.cur) taskDialog({ task: b.dataset.ptask + ': ' }); });
