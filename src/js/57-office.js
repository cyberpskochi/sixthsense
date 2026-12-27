/* ============================ WORD / EXCEL ENGINE ============================
   Small, dependency-free helpers used by the request proformas, the provider-wise IP Excel files and
   the station's own Word templates:
   - OZIP: read any ZIP / DOCX / XLSX / APK (on a File or Blob) and write a ZIP (stored entries).
   - XLS:  a styled .xlsx writer (fonts, borders, wrap, merged cells, widths, heights, number formats) —
           SheetJS community edition cannot write cell styles, and the ISPs' request formats need them.
   - DOCX / WML: open a Word file, fill {{placeholders}} (even when Word split them into several runs),
           fill a form table by its row labels, put generated paragraphs / tables into the body, and save.
   Everything runs in this browser; nothing is uploaded.                                                    */
const OZIP = {
  async read(blob) { const ents = await chReadZip(blob); const m = new Map(); for (const e of ents) m.set(e.path, e); return m; },
  async bytes(ent) { const b = await ent.get(); return new Uint8Array(await b.arrayBuffer()); },
  async text(ent) { const b = await ent.get(); return await b.text(); },
  enc: s => new TextEncoder().encode(s)
};
/* ZIP with deflated entries (Word / Excel files stay small); falls back to stored entries */
async function zipDeflate(entries) {
  if (typeof CompressionStream === 'undefined') return zipStore(entries);
  const crc = d => { let c = 0xFFFFFFFF; for (let i = 0; i < d.length; i++) c = ZIPCRC[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const now = new Date(); const tm = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xFFFF, dt = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;
  const parts = [], cen = []; let off = 0;
  for (const e of entries) { const nm = new TextEncoder().encode(e.name); const d = e.data instanceof Uint8Array ? e.data : new Uint8Array(e.data); const c = crc(d);
    let z = d, method = 0; if (d.length > 64) { const cz = new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); if (cz.length < d.length) { z = cz; method = 8; } }
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, method, true); h.setUint16(10, tm, true); h.setUint16(12, dt, true); h.setUint32(14, c, true); h.setUint32(18, z.length, true); h.setUint32(22, d.length, true); h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), nm, z);
    const q = new DataView(new ArrayBuffer(46)); q.setUint32(0, 0x02014b50, true); q.setUint16(4, 20, true); q.setUint16(6, 20, true); q.setUint16(8, 0x0800, true); q.setUint16(10, method, true); q.setUint16(12, tm, true); q.setUint16(14, dt, true); q.setUint32(16, c, true); q.setUint32(20, z.length, true); q.setUint32(24, d.length, true); q.setUint16(28, nm.length, true); q.setUint32(42, off, true);
    cen.push(new Uint8Array(q.buffer), nm); off += 30 + nm.length + z.length; }
  const cs = cen.reduce((a, x) => a + x.length, 0); const eo = new DataView(new ArrayBuffer(22)); eo.setUint32(0, 0x06054b50, true); eo.setUint16(8, entries.length, true); eo.setUint16(10, entries.length, true); eo.setUint32(12, cs, true); eo.setUint32(16, off, true);
  return new Blob(parts.concat(cen, [new Uint8Array(eo.buffer)]), { type: 'application/zip' });
}
const xmlEsc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const xmlUnesc = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&');
const b64u8 = s => Uint8Array.from(atob(String(s).replace(/^data:[^,]*,/, '')), c => c.charCodeAt(0));
const u8b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };

/* ---------------------------------- styled XLSX writer ----------------------------------
   sheets: [{ name, cols: [widths], rows: [[cell]], merges: ['A1:A2'], heights: { rowNo: pt } }]
   cell: null | string | number | { v, t: 's' | 'n' | 'd' (wall-clock ms) | 'tm' (seconds of day), st: styleKey }
   styles: { key: { font: { name, sz, b, i, color }, border: 1, h, v, wrap, fmt, fill } }                       */
const XLS = {
  col(i) { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = (i - m - 1) / 26; } return s; },
  serial(ms) { return ms / 864e5 + 25569; },
  async build(sheets, styles = {}) {
    const fonts = ['<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>'], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
    const borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>', '<border><left style="thin"><color indexed="64"/></left><right style="thin"><color indexed="64"/></right><top style="thin"><color indexed="64"/></top><bottom style="thin"><color indexed="64"/></bottom><diagonal/></border>'];
    const fmts = []; const xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>']; const sid = { '': 0 };
    const BUILTIN = { 'General': 0, '0': 1, '@': 49, 'h:mm:ss': 21, 'mm-dd-yy': 14 };
    for (const [k, s] of Object.entries(styles)) {
      const f = s.font || {}; const fx = `<font>${f.b ? '<b/>' : ''}${f.i ? '<i/>' : ''}<sz val="${f.sz || 11}"/>${f.color ? `<color rgb="FF${f.color}"/>` : ''}<name val="${xmlEsc(f.name || 'Calibri')}"/><family val="2"/></font>`;
      let fi = fonts.indexOf(fx); if (fi < 0) { fonts.push(fx); fi = fonts.length - 1; }
      let fl = 0; if (s.fill) { const fx2 = `<fill><patternFill patternType="solid"><fgColor rgb="FF${s.fill}"/><bgColor indexed="64"/></patternFill></fill>`; fl = fills.indexOf(fx2); if (fl < 0) { fills.push(fx2); fl = fills.length - 1; } }
      let nf = 0; if (s.fmt) { if (BUILTIN[s.fmt] != null) nf = BUILTIN[s.fmt]; else { let j = fmts.indexOf(s.fmt); if (j < 0) { fmts.push(s.fmt); j = fmts.length - 1; } nf = 164 + j; } }
      const al = (s.h || s.v || s.wrap) ? `<alignment${s.h ? ` horizontal="${s.h}"` : ''}${s.v ? ` vertical="${s.v}"` : ''}${s.wrap ? ' wrapText="1"' : ''}/>` : '';
      xfs.push(`<xf numFmtId="${nf}" fontId="${fi}" fillId="${fl}" borderId="${s.border ? 1 : 0}" xfId="0"${nf ? ' applyNumberFormat="1"' : ''} applyFont="1"${fl ? ' applyFill="1"' : ''}${s.border ? ' applyBorder="1"' : ''}${al ? ' applyAlignment="1">' + al + '</xf>' : '/>'}`);
      sid[k] = xfs.length - 1;
    }
    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${fmts.length ? `<numFmts count="${fmts.length}">${fmts.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${xmlEsc(f)}"/>`).join('')}</numFmts>` : ''}<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    const sheetXml = sh => {
      const cols = (sh.cols || []).map((w, i) => w ? `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>` : '').join('');
      const rows = (sh.rows || []).map((r, ri) => { const rn = ri + 1; const ht = sh.heights && sh.heights[rn];
        const cells = (r || []).map((c, ci) => { if (c == null || c === '') return c === '' ? '' : ''; const o = typeof c === 'object' ? c : { v: c, t: typeof c === 'number' ? 'n' : 's' }; const ref = XLS.col(ci) + rn; const s = sid[o.st] || 0; const sa = s ? ` s="${s}"` : '';
          if (o.v == null || o.v === '') return s ? `<c r="${ref}"${sa}/>` : '';
          if (o.t === 'n') return `<c r="${ref}"${sa}><v>${+o.v}</v></c>`;
          if (o.t === 'd') return `<c r="${ref}"${sa}><v>${XLS.serial(o.v)}</v></c>`;
          if (o.t === 'tm') return `<c r="${ref}"${sa}><v>${(+o.v) / 86400}</v></c>`;
          return `<c r="${ref}"${sa} t="inlineStr"><is><t xml:space="preserve">${xmlEsc(o.v)}</t></is></c>`; }).join('');
        return `<row r="${rn}"${ht ? ` ht="${ht}" customHeight="1"` : ''}>${cells}</row>`; }).join('');
      const mg = (sh.merges || []).length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '';
      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/>${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${rows}</sheetData>${mg}<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>`;
    };
    const names = sheets.map((s, i) => String(s.name || 'Sheet' + (i + 1)).replace(/[\[\]*?:\/\\]/g, ' ').slice(0, 31));
    const files = [
      ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`],
      ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`],
      ['docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:creator>SIXTH SENSE</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`],
      ['docProps/app.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Excel</Application></Properties>`],
      ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${names.map((n, i) => `<sheet name="${xmlEsc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', stylesXml]
    ].concat(sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)]));
    return new Blob([await zipDeflate(files.map(([name, x]) => ({ name, data: OZIP.enc(x) })))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
};

/* ---------------------------------- WordprocessingML builders ---------------------------------- */
const WML = {
  run(t, o = {}) {
    const rp = (o.font ? `<w:rFonts w:ascii="${o.font}" w:hAnsi="${o.font}" w:cs="${o.font}"/>` : '') + (o.b ? '<w:b/><w:bCs/>' : '') + (o.i ? '<w:i/><w:iCs/>' : '') + (o.color ? `<w:color w:val="${o.color}"/>` : '') + (o.sz ? `<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>` : '') + (o.u ? '<w:u w:val="single"/>' : ''); // schema order
    const parts = String(t == null ? '' : t).split('\n');
    const inner = parts.map((p, i) => (i ? '<w:br/>' : '') + p.split('\t').map((q, j) => (j ? '<w:tab/>' : '') + (q ? `<w:t xml:space="preserve">${xmlEsc(q)}</w:t>` : '')).join('')).join('');
    return `<w:r>${rp ? `<w:rPr>${rp}</w:rPr>` : ''}${inner || '<w:t xml:space="preserve"></w:t>'}</w:r>`; // an empty run keeps its size (the empty line keeps its height)
  },
  rich(runs, o = {}) { return runs.map(r => WML.run(r.t, Object.assign({}, o, { b: o.b || !!r.b, i: o.i || !!r.i }))).join(''); },
  para(inner, o = {}) {
    const pp = (o.style ? `<w:pStyle w:val="${o.style}"/>` : '') + (o.keep ? '<w:keepNext/>' : '') + (o.tabs ? `<w:tabs>${o.tabs.map(t => `<w:tab w:val="${t.k || 'left'}" w:pos="${t.pos}"/>`).join('')}</w:tabs>` : '') + `<w:spacing${o.before ? ` w:before="${o.before}"` : ''} w:after="${o.after == null ? 120 : o.after}"${o.line ? ` w:line="${o.line}"` : ''}/>` + (o.ind ? `<w:ind${o.ind.left != null ? ` w:left="${o.ind.left}"` : ''}${o.ind.hanging != null ? ` w:hanging="${o.ind.hanging}"` : ''}${o.ind.first != null ? ` w:firstLine="${o.ind.first}"` : ''}/>` : '') + (o.jc ? `<w:jc w:val="${o.jc}"/>` : '');
    return `<w:p><w:pPr>${pp}</w:pPr>${typeof inner === 'string' && !inner.startsWith('<w:r') ? WML.run(inner, o.run || {}) : inner}</w:p>`;
  },
  pageBreak() { return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'; },
  table(head, rows, widthsPct, o = {}) {
    const TW = o.tw || 9638; const w = widthsPct.map(p => Math.round(TW * p / 100)); const bz = o.bsz || 6; const B = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(k => `<w:${k} w:val="single" w:sz="${bz}" w:space="0" w:color="000000"/>`).join('');
    const mar = o.mar ? `<w:tcMar><w:top w:w="${o.mar[0]}" w:type="dxa"/><w:left w:w="${o.mar[1]}" w:type="dxa"/><w:bottom w:w="${o.mar[2]}" w:type="dxa"/><w:right w:w="${o.mar[3]}" w:type="dxa"/></w:tcMar>` : '';
    const cell = (t, i, hd) => `<w:tc><w:tcPr><w:tcW w:w="${w[i] || 1000}" w:type="dxa"/>${hd && o.headFill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.headFill}"/>` : ''}${mar}<w:vAlign w:val="center"/></w:tcPr>${WML.para(WML.run(t, { b: hd, sz: o.sz || 19, font: o.font || '', color: hd && o.headColor ? o.headColor : '' }), { after: 0, jc: o.jc || 'center' })}</w:tc>`;
    return `<w:tbl><w:tblPr><w:tblW w:w="${TW}" w:type="dxa"/>${o.center === false ? '' : '<w:jc w:val="center"/>'}<w:tblBorders>${B}</w:tblBorders><w:tblLayout w:type="fixed"/>${o.mar ? '' : '<w:tblCellMar><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar>'}</w:tblPr><w:tblGrid>${w.map(x => `<w:gridCol w:w="${x}"/>`).join('')}</w:tblGrid>` +
      `<w:tr><w:trPr><w:tblHeader/></w:trPr>${head.map((h, i) => cell(h, i, true)).join('')}</w:tr>` + rows.map(r => `<w:tr>${o.split === false ? '' : '<w:trPr><w:cantSplit/></w:trPr>'}${r.map((x, i) => cell(x == null ? '' : String(x), i, false)).join('')}</w:tr>`).join('') + '</w:tbl>';
  }
};

/* ---------------------------------- DOCX template engine ---------------------------------- */
const DOCX = {
  async open(src) { // src: Blob / File / Uint8Array / base64
    const blob = src instanceof Blob ? src : new Blob([src instanceof Uint8Array ? src : b64u8(src)]);
    const ents = await chReadZip(blob); const files = new Map(); const order = [];
    for (const e of ents) { files.set(e.path, await OZIP.bytes(e)); order.push(e.path); }
    if (!files.has('word/document.xml')) throw new Error('This is not a Word (.docx) file. In Word use File → Save As → Word Document (*.docx).');
    return { files, order };
  },
  get(pkg, p) { const u = pkg.files.get(p); return u ? new TextDecoder().decode(u) : null; },
  set(pkg, p, s) { if (!pkg.files.has(p)) pkg.order.push(p); pkg.files.set(p, OZIP.enc(s)); },
  parts(pkg) { return pkg.order.filter(p => /^word\/(document|header\d*|footer\d*)\.xml$/.test(p)); },
  async blob(pkg) { const ord = pkg.order.slice().sort((a, b) => (a === '[Content_Types].xml' ? -1 : b === '[Content_Types].xml' ? 1 : 0)); return new Blob([await zipDeflate(ord.map(name => ({ name, data: pkg.files.get(name) })))], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }); },
  /* the plain text of a piece of WordprocessingML */
  text(x) { return xmlUnesc((String(x).match(/<w:t(?:\s[^>]*)?>[^<]*<\/w:t>|<w:tab\/>|<w:br\/>/g) || []).map(t => t === '<w:tab/>' ? '\t' : t === '<w:br/>' ? '\n' : t.replace(/<[^>]+>/g, '')).join('')); },
  /* every top-level <tag>…</tag> (same-tag nesting aware) */
  each(xml, tag, fn) {
    const open = new RegExp(`<${tag}(?=[\\s>/])`, 'g'), close = `</${tag}>`; let out = '', pos = 0, m;
    const nextOpen = from => { const r = new RegExp(`<${tag}(?=[\\s>/])`, 'g'); r.lastIndex = from; const x = r.exec(xml); return x ? x.index : -1; };
    while ((m = open.exec(xml))) { const st = m.index; let depth = 0, i = st, end = -1;
      while (i < xml.length) { const o = nextOpen(i), c = xml.indexOf(close, i); if (c < 0) break;
        if (o >= 0 && o < c) { const sc = xml.indexOf('>', o); if (xml[sc - 1] === '/') { i = sc + 1; if (depth === 0) { end = sc + 1; break; } continue; } depth++; i = sc + 1; continue; }
        depth--; i = c + close.length; if (depth <= 0) { end = i; break; } }
      if (end < 0) break; out += xml.slice(pos, st) + fn(xml.slice(st, end)); pos = end; open.lastIndex = end; }
    return out + xml.slice(pos);
  },
  placeholders(pkg) { const s = new Set(); for (const p of DOCX.parts(pkg)) { const x = DOCX.get(pkg, p); DOCX.innerParas(x, para => { const t = DOCX.text(para); for (const m of t.matchAll(/\{\{\s*([A-Za-z_][\w]*)\s*\}\}/g)) s.add(m[1]); return para; }); } return Array.from(s); },
  /* innermost paragraphs only (paragraphs inside text boxes are handled on their own) */
  innerParas(xml, fn) { return String(xml).replace(/<w:p\b[^>]*>(?:(?!<w:p\b)[\s\S])*?<\/w:p>/g, p => fn(p)); },
  /* replace {{name}} in every paragraph; blocks[name] = XML that replaces the whole paragraph holding only {{name}} */
  fill(xml, vars, blocks = {}) {
    const lc = {}; for (const k of Object.keys(vars)) lc[k.toLowerCase()] = vars[k]; const blc = {}; for (const k of Object.keys(blocks)) blc[k.toLowerCase()] = blocks[k];
    return DOCX.innerParas(xml, para => {
      const t = DOCX.text(para); if (!t.includes('{{')) return para;
      const only = t.trim().match(/^\{\{\s*([A-Za-z_]\w*)\s*\}\}$/); if (only && blc[only[1].toLowerCase()] != null) { const bx = blc[only[1].toLowerCase()]; return /<\/w:tbl>\s*$/.test(bx) ? bx + '<w:p/>' : bx; } // a table may not be the last thing in a cell
      const nt = t.replace(/\{\{\s*([A-Za-z_]\w*)\s*\}\}/g, (all, k) => { const v = lc[k.toLowerCase()]; return v == null ? all : String(v); }); if (nt === t) return para;
      return DOCX.setParaText(para, nt);
    });
  },
  /* put new text into a paragraph, keeping its paragraph format and the format of its first text run */
  setParaText(para, text) {
    const pPr = (para.match(/<w:pPr>[\s\S]*?<\/w:pPr>/) || [''])[0]; const open = para.match(/^<w:p\b[^>]*>/)[0];
    const runs = para.match(/<w:r\b[^>]*>[\s\S]*?<\/w:r>/g) || []; const fr = runs.find(r => /<w:t[\s>]/.test(r)) || runs[0] || ''; const rPr = (fr.match(/<w:rPr>[\s\S]*?<\/w:rPr>/) || [''])[0];
    const lines = String(text).split('\n'); const body = lines.map((ln, i) => (i ? '<w:br/>' : '') + ln.split('\t').map((q, j) => (j ? '<w:tab/>' : '') + (q ? `<w:t xml:space="preserve">${xmlEsc(q)}</w:t>` : '')).join('')).join('');
    const keep = runs.filter(r => /<w:drawing|<w:pict|<mc:AlternateContent|<w:object/.test(r)).join(''); // pictures in the paragraph stay
    return `${open}${pPr}${keep}<w:r>${rPr}${body}</w:r></w:p>`;
  },
  /* form tables: a row whose first cell matches a rule gets the value in its second cell (only if that cell is empty) */
  labelFill(xml, rules, opt = {}) {
    const hit = new Set();
    const out = DOCX.each(xml, 'w:tr', tr => {
      const cells = []; DOCX.each(tr, 'w:tc', tc => { cells.push(tc); return tc; }); if (cells.length < 2) return tr;
      const label = DOCX.text(cells[0]).replace(/\s+/g, ' ').trim(); const rule = rules.find(r => !hit.has(r) && r.rx.test(label)); if (!rule) return tr;
      const cur = DOCX.text(cells[1]).trim(); if (cur && !opt.overwrite) { hit.add(rule); return tr; } hit.add(rule);
      const val = rule.v == null ? '' : String(rule.v); if (!val) return tr;
      const tc = cells[1]; const tcPr = (tc.match(/<w:tcPr>[\s\S]*?<\/w:tcPr>/) || [''])[0]; const inner = tc.match(/<w:p\b[^>]*>(?:(?!<w:p\b)[\s\S])*?<\/w:p>/g) || []; const p0 = (inner.find(q => !/<w:drawing|<w:pict|<mc:AlternateContent/.test(q)) || '<w:p></w:p>').replace(/<w:r\b[^>]*>(?:(?!<\/w:r>)[\s\S])*?(?:<w:drawing|<w:pict)[\s\S]*?<\/w:r>/g, '');
      const newTc = `<w:tc>${tcPr}${val.split('\n').map(line => DOCX.setParaText(p0, line)).join('')}</w:tc>`;
      let k = 0; return DOCX.each(tr, 'w:tc', c => (k++ === 1 ? newTc : c));
    });
    return { xml: out, hit };
  },
  /* the document body split into: before <w:body>, content, the last section properties, the rest */
  split(doc) { const bs = doc.indexOf('<w:body>') + 8, be = doc.lastIndexOf('</w:body>'); const inner = doc.slice(bs, be); const si = inner.lastIndexOf('<w:sectPr'); const sect = si >= 0 && inner.slice(si).trim().endsWith('</w:sectPr>') ? inner.slice(si) : ''; return { pre: doc.slice(0, bs), body: sect ? inner.slice(0, si) : inner, sect, post: doc.slice(be) }; },
  trimEnd(body) { let b = body; for (;;) { const m = b.match(/<w:p\b[^>]*>(?:(?!<w:p\b)[\s\S])*?<\/w:p>\s*$/); if (!m || DOCX.text(m[0]).trim() || /<w:drawing|<w:pict|<w:sectPr/.test(m[0])) break; b = b.slice(0, m.index); } return b; }
};
