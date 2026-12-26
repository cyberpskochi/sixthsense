/* ============================ CHAT VIEWER ============================
   Exported WhatsApp chats (.txt, or the .zip with media) in a WhatsApp-style window — same reader
   as the SIXTH SENSE WhatsApp Chat Viewer: Android and iPhone export formats, date order detection,
   attached photos / videos / voice notes / documents from the ZIP, search and jump to date — plus
   an analysis of the chat for cyber-fraud work: UPI IDs, phone numbers, account numbers, IFSC,
   links, amounts and transaction references found in the messages, deleted messages, number
   changes and keyword groups. Chats stay in this browser; "Keep in this case" saves the text
   (not the media) in the encrypted case store.                                                      */
const CHAT = { chats: [], cur: null, q: '', hits: [], hi: -1, tab: 'chat', from: 0, caseId: '' };
const CH_RE_A = /^[\u200e\u200f\u202a-\u202e]*(\d{1,4})[\/.\-](\d{1,2})[\/.\-](\d{1,4}),?\s+(\d{1,2})[:.](\d{2})(?::(\d{2}))?\s?([AaPp]\.?\s?[Mm]\.?)?\s+[-–—]\s+(.*)$/;
const CH_RE_I = /^[\u200e\u200f\u202a-\u202e]*\[(\d{1,4})[\/.\-](\d{1,2})[\/.\-](\d{1,4}),?\s+(\d{1,2})[:.](\d{2})(?::(\d{2}))?\s?([AaPp]\.?\s?[Mm]\.?)?\]\s?(.*)$/;
const CH_SYS = /(changed|added|removed|joined|left|created|deleted|updated|turned|security code|disappearing|admin|invited)/i;
const CH_RX = [['UPI ID', /\b[\w.\-]{2,}@(?:ok\w*|ybl|ibl|axl|paytm|upi|apl|yapl|ikwik|fbl|pz|kotak|sbi|icici|hdfcbank|axisbank|idfcbank|federal|jupiteraxis|freecharge|mbk|airtel|jio|barodampay|cnrb|indus|rbl|abfspay|naviaxis|superyes|waicici|wahdfcbank|wasbi|waaxis|ptyes|ptaxis|pthdfc|ptsbi)\b(?![.\w]*\.[a-z]{2,})/gi], ['E-mail', /\b[\w.+-]+@[\w-]+\.[\w.]{2,}\b/g], ['Link', /https?:\/\/[^\s<>"']+|\bwww\.[^\s<>"']+|\b(?:bit\.ly|t\.me|wa\.me|tinyurl\.com)\/[^\s<>"']+/gi],
  ['IFSC', /\b[A-Z]{4}0[A-Z0-9]{6}\b/g], ['Phone', /(?<![\d])(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?![\d])/g], ['Bank account', /(?<![\d])\d{9,18}(?![\d])/g], ['Amount', /(?:₹|rs\.?|inr)\s?[\d,]+(?:\.\d+)?|\b[\d,]{3,}(?:\.\d+)?\s?(?:rs|rupees|\/-)/gi], ['Crypto wallet', /\b(?:T[1-9A-HJ-NP-Za-km-z]{33}|0x[a-fA-F0-9]{40}|bc1[a-z0-9]{25,39}|[13][1-9A-HJ-NP-Za-km-z]{25,34})\b/g]];
const CH_SPECIAL = [['Message deleted', /^(this message was deleted|you deleted this message)/i], ['Message edited', /<this message was edited>|\(edited\)/i], ['Media left out of export', /<media omitted>|omitted>$|^\s*(image|video|audio|sticker|gif|document) omitted\s*$/i], ['View once media', /view once/i], ['Voice / video call', /(missed )?(voice|video) call/i], ['Security code changed', /security code (changed|with)/i], ['Number changed', /changed (their|his|her) phone number|changed to \+?\d|changed their number/i], ['Joined / left / added / removed', /\b(joined using|added|removed|left|was added|were added)\b/i], ['Disappearing messages', /disappearing messages/i], ['Location shared', /location:|maps\.google|goo\.gl\/maps|live location/i], ['Contact card', /\.vcf|contact card/i]];
const CH_KW = { 'Investment / task fraud': ['task', 'prepaid task', 'commission', 'profit', 'return', 'invest', 'trading', 'ipo', 'stock', 'telegram', 'merchant', 'rating', 'review task', 'like and subscribe', 'vip'], 'KYC / OTP / bank': ['otp', 'kyc', 'pan update', 'account blocked', 'aadhaar', 'cvv', 'pin', 'net banking', 'reward points', 'credit card'], 'Digital arrest / police / customs': ['cbi', 'customs', 'parcel', 'courier', 'fedex', 'narcotics', 'arrest', 'warrant', 'money laundering', 'rbi', 'trai', 'cyber cell', 'video call verification'],
  'Loan app / extortion': ['loan', 'emi', 'repay', 'morphed', 'contacts list', 'nude', 'video call', 'viral', 'blackmail'], 'Crypto / USDT': ['usdt', 'binance', 'crypto', 'wallet address', 'trc20', 'bitcoin', 'p2p'], 'Remote access / APK': ['apk', 'anydesk', 'teamviewer', 'quick support', 'screen share', 'install this app', 'download this'], 'Job / part-time': ['part time', 'work from home', 'job offer', 'salary', 'registration fee', 'joining fee'], 'Mule account / cash': ['account rent', 'current account', 'commission per', 'cash withdraw', 'atm', 'cheque', 'courier the card', 'debit card', 'sim card'] };
const chEsc = s => esc(s).replace(/\n/g, '<br>');
const chBase = n => String(n).split('/').pop();
const chNorm = n => chBase(n).toLowerCase().replace(/[\u200e\u200f]/g, '').trim();
const chKind = n => /\.(jpe?g|png|gif|webp|heic)$/i.test(n) ? 'image' : /\.(mp4|3gp|mov|mkv|webm)$/i.test(n) ? 'video' : /\.(opus|ogg|mp3|m4a|aac|amr|wav)$/i.test(n) ? 'audio' : /\.pdf$/i.test(n) ? 'pdf' : /\.vcf$/i.test(n) ? 'vcf' : 'file';
const chPh = v => { const d = String(v || '').replace(/\D/g, ''); return /^(91)?[6-9]\d{9}$/.test(d) ? d.slice(-10) : ''; };
async function chReadZip(file) {
  const size = file.size, tl = Math.min(size, 65557 + 22 + 30); const tail = new DataView(await file.slice(size - tl).arrayBuffer());
  let eo = -1; for (let i = tl - 22; i >= 0; i--) { if (tail.getUint32(i, true) === 0x06054b50) { eo = i; break; } } if (eo < 0) throw new Error('not a valid ZIP file');
  let cnt = tail.getUint16(eo + 10, true), csz = tail.getUint32(eo + 12, true), coff = tail.getUint32(eo + 16, true);
  if (cnt === 0xFFFF || csz === 0xFFFFFFFF || coff === 0xFFFFFFFF) { const li = eo - 20; if (li >= 0 && tail.getUint32(li, true) === 0x07064b50) { const o64 = Number(tail.getBigUint64(li + 8, true)); const d = new DataView(await file.slice(o64, o64 + 56).arrayBuffer()); cnt = Number(d.getBigUint64(32, true)); csz = Number(d.getBigUint64(40, true)); coff = Number(d.getBigUint64(48, true)); } }
  const cd = new DataView(await file.slice(coff, coff + csz).arrayBuffer()); const u8 = new Uint8Array(cd.buffer), dec = new TextDecoder('utf-8'); const out = []; let p = 0;
  for (let n = 0; n < cnt && p + 46 <= cd.byteLength; n++) {
    if (cd.getUint32(p, true) !== 0x02014b50) break; const method = cd.getUint16(p + 10, true); let cs = cd.getUint32(p + 20, true), us = cd.getUint32(p + 24, true), lho = cd.getUint32(p + 42, true);
    const nl = cd.getUint16(p + 28, true), el = cd.getUint16(p + 30, true), cl = cd.getUint16(p + 32, true); const name = dec.decode(u8.subarray(p + 46, p + 46 + nl)); let ep = p + 46 + nl; const ee = ep + el;
    while (ep + 4 <= ee) { const id = cd.getUint16(ep, true), sz = cd.getUint16(ep + 2, true); if (id === 1) { let q = ep + 4; if (us === 0xFFFFFFFF) { us = Number(cd.getBigUint64(q, true)); q += 8; } if (cs === 0xFFFFFFFF) { cs = Number(cd.getBigUint64(q, true)); q += 8; } if (lho === 0xFFFFFFFF) { lho = Number(cd.getBigUint64(q, true)); q += 8; } } ep += 4 + sz; }
    p += 46 + nl + el + cl; if (name.endsWith('/') || name.startsWith('__MACOSX/') || chBase(name).startsWith('._')) continue;
    out.push({ name: chBase(name), path: name, size: us, get: async () => { const h = new DataView(await file.slice(lho, lho + 30).arrayBuffer()); const st = lho + 30 + h.getUint16(26, true) + h.getUint16(28, true); const raw = file.slice(st, st + cs);
      if (method === 0) return raw; if (method === 8) return await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob(); throw new Error('unsupported ZIP compression'); } });
  }
  return out;
}
function chParse(text, order = 'auto') {
  text = text.replace(/^\ufeff/, ''); const lines = text.split(/\r?\n/); let dmy = 0, mdy = 0; const hdr = [];
  for (const ln of lines) { const m = CH_RE_A.exec(ln) || CH_RE_I.exec(ln); hdr.push(m); if (m && m[1].length < 4) { if (+m[1] > 12) dmy++; if (+m[2] > 12) mdy++; } }
  const ord = order !== 'auto' ? order : (mdy > 0 && dmy === 0 ? 'mdy' : 'dmy'); const msgs = []; let skipped = 0;
  for (let i = 0; i < lines.length; i++) { const m = hdr[i];
    if (m) { let y, mo, d; if (m[1].length === 4) { y = +m[1]; mo = +m[2]; d = +m[3]; } else { if (ord === 'mdy') { mo = +m[1]; d = +m[2]; } else { d = +m[1]; mo = +m[2]; } y = +m[3]; if (m[3].length <= 2) y += 2000; }
      if (mo < 1 || mo > 12 || d < 1 || d > 31) { if (msgs.length) msgs[msgs.length - 1].text += '\n' + lines[i]; else skipped++; continue; }
      let h = +m[4]; const ap = m[7]; if (ap) { const pm = /p/i.test(ap); if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
      const ts = Date.UTC(y, mo - 1, d, h, +m[5], +(m[6] || 0)); const rest = m[8]; let sender = null, body = rest; const sm = /^([^:\n]{1,64}?): ([\s\S]*)$/.exec(rest.replace(/^[\u200e\u200f]+/, ''));
      if (sm && !/["“”]/.test(sm[1]) && !CH_SYS.test(sm[1])) { sender = sm[1].replace(/[\u200e\u200f\u202a-\u202e]/g, '').trim(); body = sm[2]; } else if (rest.endsWith(':') && !CH_SYS.test(rest) && rest.length < 64) { sender = rest.slice(0, -1).replace(/[\u200e\u200f]/g, '').trim(); body = ''; }
      msgs.push({ i: msgs.length, ts, sender, sys: !sender, text: body, media: null }); }
    else if (msgs.length) msgs[msgs.length - 1].text += '\n' + lines[i]; else if (lines[i].trim()) skipped++; }
  for (const m of msgs) m.text = m.text.replace(/\n+$/, ''); return { msgs, order: ord, skipped };
}
function chClassify(m, map) {
  m.media = null; m.deleted = false; m.loc = null; m.caption = ''; const clean = m.text.replace(/[\u200e\u200f]/g, ''); const lines = clean.split('\n'), first = lines[0].trim(); let mm;
  const setMedia = name => { const e = map.get(chNorm(name)); m.media = { name, kind: chKind(name), entry: e || null, size: e ? e.size : 0 }; m.caption = lines.slice(1).join('\n').trim(); };
  if (m.sys) { m.call = /\b(voice|video) call\b/i.test(clean); return; }
  if ((mm = /^<attached:\s*(.+?)>$/i.exec(first)) || (mm = /^(.+?\.[A-Za-z0-9]{2,5})\s*\(file attached\)$/i.exec(first))) setMedia(mm[1].trim());
  else if (/^<?(media|image|video|audio|sticker|document|gif|voice message|contact card|video note)\s+omitted>?$/i.test(first)) m.media = { omitted: true, kind: 'omit', label: first.replace(/[<>]/g, '') };
  else if (map.has(chNorm(first))) setMedia(first);
  else if (/^(you deleted this message|this message was deleted)\.?$/i.test(first)) m.deleted = true;
  else if ((mm = /^location:\s*(https?:\/\/\S+)/i.exec(first))) m.loc = mm[1];
}
async function chIngest(files) {
  const groups = []; const loose = [];
  for (const f of files) { if (/\.zip$/i.test(f.name)) { const ents = await chReadZip(f); const txts = ents.filter(e => /\.txt$/i.test(e.name)); if (!txts.length) { toast(f.name + ': no chat text file inside the ZIP', 'warn'); continue; } const main = txts.find(e => /whatsapp chat|_chat\.txt|chat/i.test(e.name)) || txts[0]; groups.push({ title: f.name.replace(/\.zip$/i, '').replace(/^WhatsApp Chat (with|-)\s*/i, ''), txt: main, ents, file: f }); }
    else if (/\.txt$/i.test(f.name)) groups.push({ title: f.name.replace(/\.txt$/i, '').replace(/^WhatsApp Chat (with|-)\s*/i, ''), txtFile: f, ents: [], file: f }); else loose.push(f); }
  let n = 0;
  for (const g of groups) { const text = g.txt ? await (await g.txt.get()).text() : await g.txtFile.text(); const P = chParse(text); if (!P.msgs.length) { toast(g.file.name + ': no WhatsApp messages found (is it an exported chat?)', 'warn'); continue; }
    const map = new Map(g.ents.filter(e => e !== g.txt).map(e => [chNorm(e.name), e])); for (const f of loose) map.set(chNorm(f.name), { name: f.name, size: f.size, get: async () => f });
    P.msgs.forEach(m => chClassify(m, map)); const senders = countBy(P.msgs.filter(m => m.sender), m => m.sender); const parts = Array.from(senders).sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
    const buf = new TextEncoder().encode(text); const hash = await sha256Hex(buf);
    CHAT.chats.push({ id: rid(6), title: g.title || parts.map(p => p.name).slice(0, 2).join(', '), file: g.file.name, hash, msgs: P.msgs, parts, me: parts.length === 2 ? ((parts.find(p0 => p0.name.toLowerCase() !== String(g.title || '').toLowerCase() && parts.some(p1 => p1.name.toLowerCase() === String(g.title || '').toLowerCase())) || {}).name || '') : '', order: P.order, media: g.ents.length + loose.length, added: Date.now(), saved: false, urls: new Map() }); n++;
    if (S.cur) audit('Opened chat export', `${g.file.name} sha256=${hash.slice(0, 16)}… messages=${P.msgs.length}`); }
  return n;
}
/* ---------- analysis ---------- */
function chScan(c) { if (c._scan) return c._scan; const ids = new Map(), sp = new Map(), kw = new Map(), hrs = new Array(24).fill(0), days = new Map();
  for (const m of c.msgs) { const t = String(m.text || ''); hrs[new Date(m.ts).getUTCHours()]++; const dk = dayKey(m.ts); days.set(dk, (days.get(dk) || 0) + 1);
    for (const [lab, re] of CH_SPECIAL) if (re.test(t)) { (sp.get(lab) || sp.set(lab, []).get(lab)).push(m); break; }
    const seen = new Set(); for (const [lab, re] of CH_RX) { re.lastIndex = 0; let x; while ((x = re.exec(t))) { let v = x[0].trim(); let lab2 = lab;
      if (lab === 'Bank account' && (chPh(v) || v.length === 15)) continue; if (lab === 'Bank account' && /(ref|utr|rrn|txn|transaction)[^\d]{0,12}$/i.test(t.slice(Math.max(0, x.index - 20), x.index))) lab2 = 'Transaction reference';
      if (lab === 'Phone') { v = chPh(v); if (!v) continue; } if (lab === 'Amount') { v = v.replace(/[,.]+$/, ''); if (!/\d{2,}/.test(v.replace(/,/g, ''))) continue; } const key = lab2 + '|' + v.toLowerCase(); if (seen.has(key)) continue; seen.add(key);
      let o = ids.get(key); if (!o) { o = { lab: lab2, v, n: 0, snd: new Set(), f: m.ts, l: m.ts, ms: [] }; ids.set(key, o); } o.n++; if (m.sender) o.snd.add(m.sender); o.f = Math.min(o.f, m.ts); o.l = Math.max(o.l, m.ts); if (o.ms.length < 200) o.ms.push(m.i); } }
    const lt = t.toLowerCase(); for (const [g, W] of Object.entries(CH_KW)) for (const w of W) if (new RegExp('(^|[^a-z])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z]|$)').test(lt)) { let o = kw.get(g + '|' + w); if (!o) { o = { g, w, n: 0, ms: [] }; kw.set(g + '|' + w, o); } o.n++; if (o.ms.length < 300) o.ms.push(m.i); break; } }
  return (c._scan = { ids: Array.from(ids.values()).sort((a, b) => b.n - a.n), sp, kw: Array.from(kw.values()).sort((a, b) => b.n - a.n), hrs, days }); }
/* ---------- rendering ---------- */
const CH_PAGE = 400;
function chBubble(c, m, q) {
  if (m.sys) return `<div class="ch-sys" data-i="${m.i}"><span>${chHl(m.text, q)}</span><small>${esc(fmtDT(m.ts).slice(0, 16))}</small></div>`;
  const me = c.me && m.sender === c.me; let body = '';
  if (m.media) { if (m.media.omitted) body = `<div class="ch-med omit">📎 ${esc(m.media.label)}</div>`; else if (m.media.entry) { const k = m.media.kind; body = `<div class="ch-med" data-med="${m.i}" data-k="${k}">${k === 'image' ? '<div class="ch-ph">🖼 loading photo…</div>' : k === 'video' ? '<div class="ch-ph">🎬 loading video…</div>' : k === 'audio' ? '<div class="ch-ph">🎙 loading voice note…</div>' : `<a href="#" data-open="${m.i}">📄 ${esc(m.media.name)}</a> <span class="small dim">${(m.media.size / 1024).toFixed(0)} KB</span>`}</div>`; } else body = `<div class="ch-med omit">📎 ${esc(m.media.name)} <span class="small dim">(file not in the ZIP)</span></div>`; if (m.caption) body += `<div>${chHl(m.caption, q)}</div>`; }
  else if (m.deleted) body = `<i class="dim">🚫 ${esc(m.text)}</i>`; else if (m.loc) body = `📍 <a href="${esc(m.loc)}" target="_blank" rel="noopener noreferrer">Location</a>`; else body = chHl(m.text, q);
  return `<div class="ch-row ${me ? 'me' : ''}" data-i="${m.i}"><div class="ch-b">${!me ? `<div class="ch-s" style="color:${chColor(m.sender)}">${esc(m.sender)}</div>` : ''}${body}<div class="ch-t">${esc(fmtDT(m.ts).slice(11, 16))}</div></div></div>`;
}
const CH_COLS = ['#00e5ff', '#ffb300', '#00ff9d', '#ff7aa8', '#b388ff', '#ff8a65', '#7ee0a0', '#7fb2ff'];
function chColor(s) { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return CH_COLS[h % CH_COLS.length]; }
function chHl(t, q) { if (!q) return chEsc(t); const e = chEsc(t); const rq = esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return e.replace(new RegExp(rq, 'gi'), x => `<mark>${x}</mark>`); }
async function chHydrate(host, c) {
  for (const el of host.querySelectorAll('[data-med]')) { if (el.dataset.done) continue; el.dataset.done = 1; const m = c.msgs[+el.dataset.med]; if (!m || !m.media || !m.media.entry) continue;
    try { let u = c.urls.get(m.i); if (!u) { const b = await m.media.entry.get(); const typ = { image: 'image/' + (/png$/i.test(m.media.name) ? 'png' : /webp$/i.test(m.media.name) ? 'webp' : 'jpeg'), video: 'video/mp4', audio: /\.opus$|\.ogg$/i.test(m.media.name) ? 'audio/ogg' : 'audio/mpeg', pdf: 'application/pdf' }[m.media.kind] || 'application/octet-stream'; u = URL.createObjectURL(b.type ? b : new Blob([b], { type: typ })); c.urls.set(m.i, u); }
      const k = el.dataset.k; if (k === 'image') el.innerHTML = `<img src="${u}" alt="${esc(m.media.name)}" loading="lazy" data-zoom="${m.i}">`; else if (k === 'video') el.innerHTML = `<video src="${u}" controls preload="metadata"></video>`; else if (k === 'audio') el.innerHTML = `<audio src="${u}" controls preload="none"></audio>`;
    } catch (e) { el.innerHTML = `<span class="small dim">Could not open ${esc(m.media.name)}: ${esc(e.message)}</span>`; } }
}
VIEWS.chat = el => {
  if (CHAT.caseId !== (S.cur ? S.cur.meta.id : '')) { CHAT.caseId = S.cur ? S.cur.meta.id : ''; CHAT.savedLoaded = false; CHAT.chats = CHAT.chats.filter(x => !x.saved); }
  if (S.cur && !CHAT.savedLoaded && Vault.key) { CHAT.savedLoaded = true; (async () => { try { const ks = await Vault.keys('chat:' + S.cur.meta.id + ':'); for (const k of ks) { const v = await Vault.get(k); if (v && !CHAT.chats.some(c => c.id === v.id)) CHAT.chats.push(Object.assign(v, { urls: new Map(), saved: true, media: 0 })); } if (ks.length && S.view === 'chat') go('chat'); } catch (e) { console.warn(e); } })(); }
  const c = CHAT.cur = CHAT.chats.find(x => x.id === (CHAT.cur && CHAT.cur.id)) || CHAT.chats[0] || null;
  el.innerHTML = pageHead('Chat viewer', 'Open exported WhatsApp chats (.txt or the .zip with media). Read them like WhatsApp, search, and see the UPI IDs, numbers, accounts and links found in the messages.', `<button class="btn-p" id="chOpen">⇪ Open chat export</button>`) +
    (CHAT.chats.length ? `<div class="ch-wrap"><aside class="ch-list card">${CHAT.chats.map(x => `<div class="ch-li ${c && x.id === c.id ? 'on' : ''}" data-c="${x.id}"><b>${esc(x.title)}</b><small>${nfmt(x.msgs.length)} messages · ${esc(fmtDate(x.msgs[0].ts))} – ${esc(fmtDate(x.msgs[x.msgs.length - 1].ts))}${x.saved ? ' · saved in case' : ''}</small></div>`).join('')}</aside>
      <section class="ch-main card">${c ? `<div class="ch-head"><div><b>${esc(c.title)}</b><div class="small dim">${c.parts.slice(0, 6).map(p => esc(p.name) + ' ' + nfmt(p.count)).join(' · ')}${c.parts.length > 6 ? ' …' : ''}</div></div><span class="grow"></span>
        <label class="small">Phone owner (right side)<select id="chMe"><option value="">— not set —</option>${c.parts.map(p => `<option ${c.me === p.name ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
        <div class="seg">${[['chat', 'Chat'], ['ana', 'Analysis']].map(([k, t]) => `<button class="btn-sm ${CHAT.tab === k ? 'on' : ''}" data-ct="${k}">${t}</button>`).join('')}</div></div>
        <div id="chBody"></div>` : emptyState('Select a chat.')}</section></div>`
      : `<div class="card ch-drop" id="chDrop"><div style="font-size:42px">💬</div><h3>Drop the WhatsApp export here</h3><p class="small muted">In WhatsApp: open the chat → ⋮ → More → Export chat → “Include media” gives a .zip, “Without media” gives a .txt. Several chats at once are fine. Nothing leaves this computer.</p><button class="btn-p" id="chOpen2">⇪ Choose files</button></div>`);
  const pick = () => { const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = '.zip,.txt,.jpg,.jpeg,.png,.webp,.mp4,.opus,.ogg,.m4a,.mp3,.pdf,.vcf'; i.onchange = async () => { const fs = Array.from(i.files); if (!fs.length) return; toast('Reading ' + fs.length + ' file(s)…', 'ok', 1500); try { const n = await chIngest(fs); if (n) { CHAT.cur = CHAT.chats[CHAT.chats.length - 1]; CHAT.from = -1; CHAT.tab = 'chat'; toast(n + ' chat(s) opened', 'ok'); renderNav(); } } catch (e) { console.error(e); toast('Could not read: ' + e.message, 'err'); } go('chat'); }; i.click(); };
  $('#chOpen', el).onclick = pick; if ($('#chOpen2', el)) $('#chOpen2', el).onclick = pick;
  const dz = $('#chDrop', el) || el; dz.addEventListener('dragover', e => { e.preventDefault(); }); dz.addEventListener('drop', async e => { e.preventDefault(); const fs = Array.from(e.dataTransfer.files || []); if (!fs.length) return; const n = await chIngest(fs); if (n) { CHAT.cur = CHAT.chats[CHAT.chats.length - 1]; CHAT.from = -1; } go('chat'); });
  $$('[data-c]', el).forEach(d => d.onclick = () => { CHAT.cur = CHAT.chats.find(x => x.id === d.dataset.c); CHAT.from = -1; CHAT.q = ''; CHAT.hits = []; go('chat'); });
  if (!c) return;
  $('#chMe', el).onchange = e => { c.me = e.target.value; if (c.saved) chSave(c, true); go('chat'); };
  $$('[data-ct]', el).forEach(b => b.onclick = () => { CHAT.tab = b.dataset.ct; go('chat'); });
  const body = $('#chBody', el);
  if (CHAT.tab === 'ana') return chAnalysis(body, c);
  if (CHAT.from < 0 || CHAT.from >= c.msgs.length) CHAT.from = Math.max(0, c.msgs.length - CH_PAGE);
  const days = Array.from(new Set(c.msgs.map(m => dayKey(m.ts))));
  body.innerHTML = `<div class="ch-tools"><input id="chQ" placeholder="Search in this chat…" value="${esc(CHAT.q)}"><span class="small dim" id="chQn">${CHAT.hits.length ? (CHAT.hi + 1) + ' / ' + CHAT.hits.length : ''}</span><button class="btn-sm" id="chQp">▲</button><button class="btn-sm" id="chQd">▼</button>
      <select id="chDay"><option value="">Jump to date…</option>${days.map(d => `<option value="${d}">${esc(fmtDate(Date.parse(d + 'T00:00:00Z')))}</option>`).join('')}</select><span class="grow"></span>
      <button class="btn-sm" id="chPrint">🖶 Print / PDF</button><button class="btn-sm" id="chKeep">${c.saved ? '✓ Kept in case' : '🔒 Keep in this case'}</button><button class="btn-sm btn-d" id="chClose">✕ Close chat</button></div>
    <div class="ch-pane" id="chPane">${CHAT.from > 0 ? `<button class="btn-sm ch-more" id="chUp">Show earlier messages (${nfmt(CHAT.from)} more)</button>` : ''}${chRender(c)}${CHAT.from + CH_PAGE < c.msgs.length ? `<button class="btn-sm ch-more" id="chDn">Show later messages</button>` : ''}</div>`;
  const pane = $('#chPane', body); chHydrate(pane, c);
  pane.addEventListener('click', async e => { const z = e.target.closest('[data-zoom]'); if (z) { const u = c.urls.get(+z.dataset.zoom); if (u) modal({ title: esc(c.msgs[+z.dataset.zoom].media.name), body: `<img src="${u}" style="max-width:100%;max-height:75vh;display:block;margin:auto">` }); return; }
    const o = e.target.closest('[data-open]'); if (o) { e.preventDefault(); const m = c.msgs[+o.dataset.open]; try { const b = await m.media.entry.get(); downloadBlob(b, m.media.name); } catch (er) { toast(er.message, 'err'); } } });
  if ($('#chUp', body)) $('#chUp', body).onclick = () => { CHAT.from = Math.max(0, CHAT.from - CH_PAGE); go('chat'); }; if ($('#chDn', body)) $('#chDn', body).onclick = () => { CHAT.from = Math.min(c.msgs.length - 1, CHAT.from + CH_PAGE); go('chat'); };
  if (CHAT.jump != null) { const t = pane.querySelector(`[data-i="${CHAT.jump}"]`); if (t) { t.classList.add('ch-hit'); t.scrollIntoView({ block: 'center' }); } CHAT.jump = null; } else if (!CHAT.q) pane.scrollTop = pane.scrollHeight;
  const goTo = i => { CHAT.jump = i; CHAT.from = Math.max(0, Math.min(c.msgs.length - CH_PAGE, i - CH_PAGE / 2)); go('chat'); };
  CHAT.goTo = goTo;
  const runQ = () => { const q = CHAT.q.toLowerCase(); CHAT.hits = q.length >= 2 ? c.msgs.filter(m => (m.text || '').toLowerCase().includes(q) || (m.sender || '').toLowerCase().includes(q)).map(m => m.i) : []; CHAT.hi = CHAT.hits.length ? 0 : -1; if (CHAT.hits.length) goTo(CHAT.hits[0]); else { $('#chQn', body).textContent = q.length >= 2 ? 'no match' : ''; } };
  let qt; $('#chQ', body).oninput = e => { CHAT.q = e.target.value; clearTimeout(qt); qt = setTimeout(runQ, 450); };
  $('#chQd', body).onclick = () => { if (!CHAT.hits.length) return; CHAT.hi = (CHAT.hi + 1) % CHAT.hits.length; goTo(CHAT.hits[CHAT.hi]); }; $('#chQp', body).onclick = () => { if (!CHAT.hits.length) return; CHAT.hi = (CHAT.hi - 1 + CHAT.hits.length) % CHAT.hits.length; goTo(CHAT.hits[CHAT.hi]); };
  $('#chDay', body).onchange = e => { const d = e.target.value; const m = c.msgs.find(x => dayKey(x.ts) === d); if (m) goTo(m.i); };
  $('#chClose', body).onclick = async () => { if (c.saved && !await confirmBox('Close chat', 'This chat is kept in the case. Remove it from the case too?', 'Remove', true)) { } else if (c.saved) { try { await Vault.del('chat:' + S.cur.meta.id + ':' + c.id); } catch (e) { console.warn(e); } }
    c.urls.forEach(u => URL.revokeObjectURL(u)); CHAT.chats = CHAT.chats.filter(x => x !== c); CHAT.cur = null; renderNav(); go('chat'); };
  $('#chKeep', body).onclick = () => chSave(c);
  $('#chPrint', body).onclick = () => { const L = c.msgs.slice(CHAT.from, CHAT.from + CH_PAGE); cpPrint(`<div class="cp-page"><h3>${esc(c.title)}</h3><p style="text-indent:0">Exported WhatsApp chat · ${esc(c.file)} · SHA-256 ${esc(c.hash)} · messages ${CHAT.from + 1} to ${CHAT.from + L.length} of ${c.msgs.length}</p><table><tr><th>Date & time</th><th>Sender</th><th>Message</th></tr>${L.map(m => `<tr><td>${esc(fmtDT(m.ts).slice(0, 16))}</td><td>${esc(m.sender || '—')}</td><td>${chEsc(m.media ? (m.media.name || m.media.label) + (m.caption ? '\n' + m.caption : '') : m.text)}</td></tr>`).join('')}</table></div>`); };
};
function chRender(c) { const q = CHAT.q; let last = ''; return c.msgs.slice(CHAT.from, CHAT.from + CH_PAGE).map(m => { const d = dayKey(m.ts); const sep = d !== last ? `<div class="ch-day"><span>${esc(fmtDate(m.ts))}</span></div>` : ''; last = d; return sep + chBubble(c, m, q); }).join(''); }
async function chSave(c, quiet) { if (!S.cur) return toast('Open a case first to keep the chat in it', 'warn'); try { const rec = { id: c.id, title: c.title, file: c.file, hash: c.hash, parts: c.parts, me: c.me, order: c.order, added: c.added, msgs: c.msgs.map(m => ({ i: m.i, ts: m.ts, sender: m.sender, sys: m.sys, text: m.text, media: m.media ? { name: m.media.name || '', kind: m.media.kind, omitted: !!m.media.omitted, label: m.media.label || '' } : null, deleted: m.deleted, loc: m.loc, caption: m.caption })) };
  await Vault.put('chat:' + S.cur.meta.id + ':' + c.id, rec); c.saved = true; if (!quiet) { await audit('Kept chat in case', c.file + ' sha256=' + c.hash.slice(0, 16)); toast('Chat text kept in this case (encrypted). Media stays in the ZIP.', 'ok', 4500); go('chat'); } } catch (e) { toast('Could not save: ' + e.message, 'err'); } }
function chAnalysis(host, c) {
  const A = chScan(c); const labs = uniq(A.ids.map(x => x.lab)); let lab = CHAT.lab && labs.includes(CHAT.lab) ? CHAT.lab : '';
  const mx = maxOf(1, A.hrs);
  host.innerHTML = `<div class="grid g4" style="margin:6px 0 14px">${kpi('Messages', nfmt(c.msgs.length), fmtDate(c.msgs[0].ts) + ' – ' + fmtDate(c.msgs[c.msgs.length - 1].ts))}${kpi('Participants', nfmt(c.parts.length), c.parts.slice(0, 2).map(p => p.name).join(', '))}${kpi('Identifiers found', nfmt(A.ids.length), labs.slice(0, 4).join(', '), 'rgba(255,179,0,.35)')}${kpi('Deleted messages', nfmt((A.sp.get('Message deleted') || []).length), 'by sender', 'rgba(255,77,94,.35)')}</div>
    <div class="ch-ana"><div class="card"><div class="row sb"><h3 style="margin:0">Identifiers in the messages</h3><button class="btn-sm" id="chIx">⇩ Excel</button></div><div class="small dim" style="margin:4px 0 8px">Click a row to see the messages. “Search in case” looks for it in the accounts, statements and CDRs of this case.</div>
      <div class="cp-chips" style="margin-bottom:8px"><span class="chip ${!lab ? 'on' : ''}" data-lab="">All ${A.ids.length}</span>${labs.map(l => `<span class="chip ${lab === l ? 'on' : ''}" data-lab="${esc(l)}">${esc(l)} ${A.ids.filter(x => x.lab === l).length}</span>`).join('')}</div><div id="chIt"></div></div>
      <div class="card"><h3 style="margin-top:0">Activity by hour</h3><div class="ch-hrs">${A.hrs.map((v, h) => `<div title="${h}:00 – ${v} messages"><i style="height:${Math.round(v / mx * 100)}%"></i><span>${h}</span></div>`).join('')}</div>
        <h3>Special events</h3><div class="cp-chips">${Array.from(A.sp).map(([k, l]) => `<span class="chip" data-sp="${esc(k)}" style="cursor:pointer">${esc(k)} · ${l.length}</span>`).join('') || '<span class="small dim">None</span>'}</div>
        <h3>Keyword groups</h3><div id="chKw"></div></div></div>`;
  const cols = [{ label: 'Type', get: x => x.lab }, { label: 'Value', html: x => `<span class="mono">${esc(x.v)}</span>`, x: x => x.v }, { label: 'Times', num: 1, get: x => x.n }, { label: 'Sent by', get: x => Array.from(x.snd).join(', ') }, { label: 'First', get: x => fmtDT(x.f).slice(0, 16) }, { label: 'Last', get: x => fmtDT(x.l).slice(0, 16) }, { label: '', html: x => S.cur ? `<button class="btn-sm" data-gs="${esc(x.v)}">Search in case</button>` : '' }];
  const draw = () => { const l = lab ? A.ids.filter(x => x.lab === lab) : A.ids; $('#chIt', host).innerHTML = simpleTable(cols, l, { maxH: 460, click: 1, empty: 'No UPI ID, number, account or link found.' }); bindRows($('#chIt', host), l, x => chShowMsgs(c, x.ms, x.lab + ' ' + x.v));
    $$('[data-gs]', host).forEach(b => b.onclick = e => { e.stopPropagation(); globalSearch(b.dataset.gs); }); };
  $$('[data-lab]', host).forEach(ch => ch.onclick = () => { lab = CHAT.lab = ch.dataset.lab; $$('[data-lab]', host).forEach(x => x.classList.toggle('on', x === ch)); draw(); }); draw();
  $('#chIx', host).onclick = () => exportTable('Chat identifiers', cols.slice(0, 6), A.ids);
  $$('[data-sp]', host).forEach(s => s.onclick = () => chShowMsgs(c, (A.sp.get(s.dataset.sp) || []).map(m => m.i), s.dataset.sp));
  const G = groupBy(A.kw, k => k.g); $('#chKw', host).innerHTML = G.size ? Array.from(G).map(([g, l]) => `<div style="margin-bottom:8px"><b class="small">${esc(g)}</b><div class="cp-chips" style="margin-top:4px">${l.map(k => `<span class="chip" data-kw="${esc(k.g + '|' + k.w)}" style="cursor:pointer">${esc(k.w)} · ${k.n}</span>`).join('')}</div></div>`).join('') : '<span class="small dim">No keyword of the fraud groups found.</span>';
  $$('[data-kw]', host).forEach(s => s.onclick = () => { const k = A.kw.find(x => x.g + '|' + x.w === s.dataset.kw); if (k) chShowMsgs(c, k.ms, k.w); });
}
function chShowMsgs(c, idx, title) { const L = idx.slice(0, 300).map(i => c.msgs[i]).filter(Boolean);
  const md = modal({ title: esc(title) + ' — ' + L.length + ' message(s)', body: `<div class="ch-pane ch-mini">${L.map(m => `<div class="ch-mrow" data-gi="${m.i}"><small>${esc(fmtDT(m.ts).slice(0, 16))} · <b>${esc(m.sender || 'system')}</b></small><div>${chEsc(String(m.text).slice(0, 600))}</div></div>`).join('')}</div>`, foot: '<span class="small dim" style="margin-right:auto">Click a message to open it in the chat</span>' });
  $$('[data-gi]', md.el).forEach(r => r.onclick = () => { md.close(); CHAT.tab = 'chat'; CHAT.jump = +r.dataset.gi; CHAT.from = Math.max(0, Math.min(c.msgs.length - CH_PAGE, +r.dataset.gi - CH_PAGE / 2)); go('chat'); }); }
/* lock / sign-out: chats and their media leave memory */
function chatWipe() { try { CHAT.chats.forEach(c => c.urls && c.urls.forEach(u => URL.revokeObjectURL(u))); } catch { } CHAT.chats = []; CHAT.cur = null; CHAT.caseId = ''; CHAT.savedLoaded = false; CHAT.q = ''; CHAT.hits = []; }
