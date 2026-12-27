/* ------------------------------ GraphKit: shared graph canvas + toolbar ------------------------------
   Used by the Network Graph and the NCRP Graph. Layouts: Tree ↓, Tree →, Network (force).
   Node style: cards (boxes with layer badge) or dots. Search, focus-on-path, zoom, fit, fullscreen, PNG. */
const GK_STATE = {};
const GK_LIVE = new Map(); // key -> live cytoscape instance (destroyed on re-mount / view change so render loops never pile up)
const GK_BIG = 350;        // above this many nodes: dots, no arrow labels, lighter rendering (cards stay available on request)
const GraphKit = {
  killAll() { for (const cy of GK_LIVE.values()) { try { cy.destroy(); } catch { } } GK_LIVE.clear(); },
  kill(key) { const cy = GK_LIVE.get(key); if (cy) { try { cy.destroy(); } catch { } GK_LIVE.delete(key); } },
  mount(host, opt) {
    GraphKit.kill(opt.key); for (const [k, c] of GK_LIVE) { const ct = c.container && c.container(); if (!ct || !ct.isConnected) GraphKit.kill(k); }
    const big = opt.nodes.length > GK_BIG;
    const st = GK_STATE[opt.key] = Object.assign({ layout: opt.defaultLayout || 'tree', style: 'auto', labels: opt.labels != null ? opt.labels : opt.edges.length <= 60 }, GK_STATE[opt.key] || {});
    if (big && st.bigSet !== opt.nodes.length) { st.bigSet = opt.nodes.length; if (st.style === 'auto') st.style = 'dots'; st.labels = false; }
    const lay = [['tree', 'flow', 'Tree ↓'], ['lr', 'list', 'Tree →'], ['net', 'nodes', 'Network']].filter(x => !opt.layouts || opt.layouts.includes(x[0])); // v2: the circular (radial) layout is removed
    if (!lay.some(x => x[0] === st.layout)) st.layout = lay.some(x => x[0] === opt.defaultLayout) ? opt.defaultLayout : lay[0][0];
    host.innerHTML = `<div class="gk" id="gkWrap">
      <div class="gk-bar">
        <div class="seg">${lay.map(([k, ic, t]) => `<button class="btn-sm ${st.layout === k ? 'on' : ''}" data-lay="${k}" title="${t} layout">${icon(ic)}<span>${t}</span></button>`).join('')}</div>
        <div class="seg"><button class="btn-sm ${st.style === 'cards' || (st.style === 'auto' && ['tree', 'lr'].includes(st.layout)) ? 'on' : ''}" data-sty="cards" title="Show nodes as cards">▭ Cards</button><button class="btn-sm ${st.style === 'dots' || (st.style === 'auto' && !['tree', 'lr'].includes(st.layout)) ? 'on' : ''}" data-sty="dots" title="Show nodes as dots">● Dots</button><button class="btn-sm ${st.labels ? 'on' : ''}" data-lbl="1" title="Amounts on arrows">${esc(opt.labelName || '₹ Amounts')}</button></div>
        <div class="gk-search"><input id="gkQ" placeholder="Find account / UPI / mobile…" autocomplete="off"><button class="btn-sm" id="gkGo">⌕</button></div>
        <div class="seg"><button class="btn-sm" id="gkFocus" title="Show only the money path through the selected node">◎ Focus path</button><button class="btn-sm" id="gkCut" title="Hide the selected accounts / transactions (Shift+click to select several)">✂ Cut selected</button><button class="btn-sm" id="gkUndo" title="Undo the last hide / cut (Ctrl+Z)" disabled>↶ Undo</button><button class="btn-sm" id="gkAll" title="Show everything again">Show all</button></div>
        <div class="seg"><button class="btn-sm" id="gkIn" title="Zoom in">＋</button><button class="btn-sm" id="gkOut" title="Zoom out">－</button><button class="btn-sm" id="gkFit" title="Fit to screen">⤢ Fit</button><button class="btn-sm" id="gkFull" title="Full screen">⛶</button><button class="btn-sm" id="gkPng" title="Save as picture">⇩ PNG</button></div>
        <div class="gk-stats">${(opt.stats || []).map(s => `<span class="chip ${s.cls || 'on'}">${esc(s.label)}: <b>${s.value}</b></span>`).join('')}</div>
      </div>
      ${opt.legend ? `<div class="legend gk-legend">${opt.legend}</div>` : ''}
      <div class="gk-cvw"><div class="gk-cv" id="gkCv"></div>${opt.layers ? `<div class="gk-layers" id="gkLay">${opt.layers.map(l => `<button class="gk-lq on" data-lk="${esc(l.key)}" style="--lc:${l.color}" title="Show / hide ${esc(l.title || l.label)}">${esc(l.label)}</button>`).join('')}</div>` : ''}</div><div class="gk-tip" id="gkTip" hidden></div>
      <div class="gk-hint small dim">Click a node for details · drag to move · scroll to zoom · select a node then “Focus path” to see only its money chain</div>
    </div>`;
    if (typeof cytoscape === 'undefined') { $('#gkCv', host).innerHTML = emptyState('Graph library not loaded.'); return null; }
    if (!opt.nodes.length) { $('#gkCv', host).innerHTML = emptyState(opt.empty || 'Nothing to draw yet.'); return null; }
    const ids = new Set(opt.nodes.map(n => n.id));
    const els = opt.nodes.map(n => ({ data: Object.assign({ size: 26, color: '#2f9bff', sub: '', badge: '' }, n, { card: n.card || [n.badge ? '[' + n.badge + ']  ' + n.label : n.label, n.sub || ''].filter(Boolean).join('\n'), ch: n.ch || 54, cw: n.cw || 196, _cl: n.cardLines || [n.label, n.sub].filter(Boolean) }) }))
      .concat(opt.edges.filter(e => ids.has(e.source) && ids.has(e.target) && e.source !== e.target).map((e, i) => ({ data: Object.assign({ id: 'e' + i, color: '#00e5ff', w: 1.6, label: '' }, e) })));
    const cardsOn = () => st.style === 'cards' || (st.style === 'auto' && ['tree', 'lr'].includes(st.layout));
    const cy = cytoscape({ container: $('#gkCv', host), elements: els, minZoom: 0.02, maxZoom: 3,
      textureOnViewport: big, hideEdgesOnViewport: big, hideLabelsOnViewport: big, motionBlur: false, pixelRatio: big ? 1 : 'auto',
      style: [
        { selector: 'node', style: { 'background-color': 'data(color)', label: 'data(label)', color: '#dfe8f1', 'font-size': 10, 'font-weight': 600, 'text-valign': 'center', 'text-halign': 'right', 'text-margin-x': 6, width: 'data(size)', height: 'data(size)', 'border-width': 2, 'border-color': '#070d1a', 'text-outline-color': '#070d1a', 'text-outline-width': 2 } },
        { selector: 'node.card', style: { shape: 'round-rectangle', width: 'data(cw)', height: 'data(ch)', 'background-color': '#0c1828', 'border-color': '#2a3c52', 'border-width': 1, label: 'data(card)', 'text-wrap': 'wrap', 'text-max-width': 'data(cw)', 'text-halign': 'center', 'text-margin-x': 0, 'font-size': 10.5, 'line-height': 1.35, 'text-outline-width': 0, color: '#e6f4ff' } },
        { selector: 'node.card[svg]', style: { label: '', 'background-image': 'data(svg)', 'background-fit': 'none', 'background-width': 'data(cw)', 'background-height': 'data(ch)', 'background-clip': 'node', 'background-image-smoothing': 'yes', 'background-image-containment': 'inside' } },
        { selector: 'node[shape]', style: { shape: 'data(shape)' } },
        { selector: 'node.card[shape]', style: { shape: 'round-rectangle' } },
        { selector: 'edge', style: { width: 'mapData(w, 1, 8, 1.2, 3.2)', 'line-color': '#5b6b80', 'target-arrow-color': '#5b6b80', 'target-arrow-shape': 'triangle', 'arrow-scale': 0.8, 'curve-style': big ? 'straight' : 'bezier', opacity: .9 } },
        { selector: 'edge[cash]', style: { 'line-color': '#8a4a4f', 'target-arrow-color': '#8a4a4f' } },
        { selector: 'edge[dash]', style: { 'line-style': 'dashed', 'target-arrow-shape': 'none' } },
        { selector: 'edge.lbl[label]', style: { label: 'data(label)', 'text-events': 'yes', 'text-wrap': 'wrap', 'font-size': 9.5, color: '#dfe8f1', 'text-rotation': 'none', 'text-background-color': '#0c1828', 'text-background-opacity': 1, 'text-background-padding': 3, 'text-background-shape': 'round-rectangle', 'text-border-color': '#2a3c52', 'text-border-width': 1, 'text-border-opacity': 1 } },
        { selector: 'node.hdr', style: { shape: 'round-rectangle', width: 'data(cw)', height: 34, 'background-color': '#0c1828', 'background-opacity': 1, 'border-width': 1, 'border-color': 'data(color)', label: 'data(label)', color: '#dfe8f1', 'font-size': 12, 'font-weight': 700, 'text-valign': 'center', 'text-halign': 'center', 'text-margin-x': 0, 'text-wrap': 'wrap', 'text-max-width': 'data(cw)', 'text-outline-width': 0, events: 'no' } },
        { selector: '.dim', style: { opacity: 0.07 } },
        { selector: '.cut', style: { display: 'none' } },
                { selector: 'node[hold]', style: { 'border-width': 2, 'border-color': '#2fbf4a' } },
        { selector: 'edge:selected', style: { 'line-color': '#00e5ff', 'target-arrow-color': '#00e5ff', width: 3 } },
        { selector: 'edge.hov', style: { label: 'data(label)', 'text-wrap': 'wrap', 'font-size': 10, color: '#dfe8f1', 'text-rotation': 'none', 'text-background-color': '#0c1828', 'text-background-opacity': 1, 'text-background-padding': 3, 'text-background-shape': 'round-rectangle', 'text-border-color': '#00e5ff', 'text-border-width': 1, 'text-border-opacity': 1, 'line-color': '#00e5ff', 'target-arrow-color': '#00e5ff', 'z-index': 99 } },
        { selector: '.hit', style: { 'border-color': '#ffb300', 'border-width': 3 } },
        { selector: 'node:selected', style: { 'border-color': '#00e5ff', 'border-width': 3 } }] });
    GK_LIVE.set(opt.key, cy);
    const applyStyle = () => { cy.batch(() => { const on = cardsOn(); const ns = cy.nodes().not('.hdr');
      if (on) ns.forEach(n => { if (!n.data('svg')) { const d = n.data(); n.data('svg', GraphKit.cardSvg(d._cl, d.badge || '', d.color || '#2f9bff', d.cw || 196, d.ch || 54)); } });
      ns.toggleClass('card', on); cy.edges().toggleClass('lbl', !!st.labels); }); };
    const runLayout = () => {
      cy.remove('.hdr'); applyStyle(); const card = cardsOn();
      if (st.layout === 'net') cy.layout({ name: 'cose', animate: false, nodeRepulsion: () => card ? 60000 : 14000, idealEdgeLength: () => card ? 220 : 110, nodeOverlap: 20, componentSpacing: 90, padding: 30, randomize: true }).run();
      else if (st.layout === 'radial') { const dep = GraphKit.depths(cy, opt.roots); const mx = maxOf(0, dep.values()); cy.layout({ name: 'concentric', concentric: n => mx - (dep.get(n.id()) ?? mx), levelWidth: () => 1, minNodeSpacing: card ? 60 : 24, padding: 30, animate: false }).run(); }
      else if (opt.strict) { const r = GraphKit.strictPositions(cy, st.layout === 'lr', card); cy.layout({ name: 'preset', positions: r.pos, fit: false }).run(); GraphKit.addHeaders(cy, r, opt.levelTitles || {}, st.layout === 'lr', card); return; }
      else cy.layout({ name: 'preset', positions: GraphKit.treePositions(cy, opt.roots, st.layout === 'lr', card), fit: true, padding: 30 }).run();
      cy.fit(undefined, 30);
    };
    runLayout();
    const tip = $('#gkTip', host);
    cy.on('mouseover', 'node', e => { const d = e.target.data(); if (!d.tip) return; tip.innerHTML = d.tip; tip.hidden = false; const p = e.renderedPosition; tip.style.left = (p.x + 16) + 'px'; tip.style.top = (p.y + 10) + 'px'; });
    cy.on('mouseout', 'node', () => { tip.hidden = true; });
    cy.on('tap', 'node', e => { tip.hidden = true; opt.onTap && opt.onTap(e.target.id(), e.target.data()); });
    cy.on('tap', 'edge', e => { opt.onEdgeTap && opt.onEdgeTap(e.target.data()); });
    // blinking cash-out nodes (ATM / cheque …)
    // v2: no blinking — cash-outs are marked by their red strip and badge. Hovering an arrow shows its amount.
    cy.on('mouseover', 'edge', e => e.target.addClass('hov')); cy.on('mouseout', 'edge', e => e.target.removeClass('hov'));
    // layer squares: show / hide a whole layer
    const hidden = new Set(); const applyCut = () => { cy.batch(() => { cy.elements().removeClass('cut'); cy.nodes().filter(n => hidden.has(String(n.data('lk'))) || n.data('_cut')).addClass('cut'); cy.edges().filter(e => e.data('_cut') || e.source().hasClass('cut') || e.target().hasClass('cut')).addClass('cut'); }); };
    const hist = []; const undoBtn = $('#gkUndo', host); const syncUndo = () => { undoBtn.disabled = !hist.length; undoBtn.textContent = hist.length ? '↶ Undo (' + hist.length + ')' : '↶ Undo'; };
    const syncSq = () => $$('.gk-lq', host).forEach(b => b.classList.toggle('on', !hidden.has(b.dataset.lk)));
    const undo = () => { const h = hist.pop(); if (!h) return toast('Nothing to undo', 'warn', 1500);
      if (h.t === 'layer') { if (h.was) hidden.add(h.k); else hidden.delete(h.k); } else if (h.t === 'cut') h.ids.forEach(id => { const x = cy.getElementById(id); if (x.length) x.removeData('_cut'); });
      else if (h.t === 'all') { h.hidden.forEach(k => hidden.add(k)); h.cut.forEach(id => { const x = cy.getElementById(id); if (x.length) x.data('_cut', 1); }); }
      syncSq(); applyCut(); syncUndo(); toast('Undone', 'ok', 1200); };
    undoBtn.onclick = undo;
    const onKey = e => { if (!host.isConnected) return document.removeEventListener('keydown', onKey); if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.target.closest('input,textarea,select') && hist.length) { e.preventDefault(); undo(); } };
    document.addEventListener('keydown', onKey);
    $$('.gk-lq', host).forEach(b => b.onclick = () => { const k = b.dataset.lk; hist.push({ t: 'layer', k, was: hidden.has(k) }); if (hidden.has(k)) hidden.delete(k); else hidden.add(k); syncSq(); applyCut(); syncUndo(); });
    $('#gkCut', host).onclick = () => { const sel = cy.$(':selected'); if (!sel.length) return toast('Click an account or an amount box first (Shift+click to select several).', 'warn'); hist.push({ t: 'cut', ids: sel.map(x => x.id()) }); sel.forEach(x => x.data('_cut', 1)); sel.unselect(); applyCut(); syncUndo(); toast(sel.length + ' item(s) hidden — “Show all” brings them back', 'ok', 2500); };
    $$('[data-lay]', host).forEach(b => b.onclick = () => { st.layout = b.dataset.lay; st.style = big ? (cardsOn() ? 'cards' : 'dots') : 'auto'; $$('[data-lay]', host).forEach(x => x.classList.toggle('on', x === b)); syncSty(); runLayout(); });
    const syncSty = () => { $$('[data-sty]', host).forEach(x => x.classList.toggle('on', (x.dataset.sty === 'cards') === cardsOn())); };
    $$('[data-sty]', host).forEach(b => b.onclick = () => { if (big && b.dataset.sty === 'cards' && !cardsOn()) toast(`Large graph (${nfmt(opt.nodes.length)} boxes): cards may be slow — use “Show layers up to” or Focus path for a smaller picture.`, 'warn', 5000); st.style = b.dataset.sty; syncSty(); runLayout(); });
    $('[data-lbl]', host).onclick = e => { st.labels = !st.labels; e.currentTarget.classList.toggle('on', st.labels); applyStyle(); };
    const find = () => {
      const q = $('#gkQ', host).value.trim().toUpperCase().replace(/\s/g, ''); cy.nodes().removeClass('hit'); if (!q) return;
      const hits = cy.nodes().not('.hdr').filter(n => (n.id() + ' ' + (n.data('label') || '') + ' ' + (n.data('sub') || '') + ' ' + (n.data('search') || '')).toUpperCase().replace(/\s/g, '').includes(q));
      if (!hits.length) return toast('Not found in this graph: ' + q, 'warn');
      hits.addClass('hit'); cy.animate({ fit: { eles: hits, padding: 120 } }, { duration: 400 }); if (hits.length === 1) hits.select();
      toast(hits.length + ' match(es)', 'ok', 1800);
    };
    $('#gkGo', host).onclick = find; $('#gkQ', host).onkeydown = e => { if (e.key === 'Enter') find(); };
    $('#gkFocus', host).onclick = () => { const s = cy.$('node:selected'); if (!s.length) return toast('Click a node first, then Focus path.', 'warn'); const keep = s.union(s.predecessors()).union(s.successors()); cy.elements().addClass('dim'); keep.removeClass('dim'); cy.animate({ fit: { eles: keep, padding: 60 } }, { duration: 400 }); };
    $('#gkAll', host).onclick = () => { const cutIds = cy.elements().filter(x => x.data('_cut')).map(x => x.id()); if (cutIds.length || hidden.size) { hist.push({ t: 'all', hidden: Array.from(hidden), cut: cutIds }); syncUndo(); } cy.elements().forEach(x => x.removeData('_cut')); hidden.clear(); $$('.gk-lq', host).forEach(b => b.classList.add('on')); cy.elements().removeClass('dim hit cut'); cy.fit(undefined, 30); };
    $('#gkIn', host).onclick = () => cy.zoom({ level: cy.zoom() * 1.25, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
    $('#gkOut', host).onclick = () => cy.zoom({ level: cy.zoom() / 1.25, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
    $('#gkFit', host).onclick = () => cy.fit(undefined, 30);
    $('#gkFull', host).onclick = () => { const w = $('#gkWrap', host); if (document.fullscreenElement) document.exitFullscreen(); else if (w.requestFullscreen) w.requestFullscreen(); };
    const onFs = () => setTimeout(() => { if (!host.isConnected) return document.removeEventListener('fullscreenchange', onFs); cy.resize(); cy.fit(undefined, 30); }, 120);
    document.addEventListener('fullscreenchange', onFs);
    $('#gkPng', host).onclick = () => { const uri = cy.png({ full: true, scale: 2, bg: '#070d1a', maxWidth: 12000, maxHeight: 12000 }); fetch(uri).then(r => r.blob()).then(b => downloadBlob(b, `${CONFIG.FILE_PREFIX}_${fileSafe(S.cur ? S.cur.meta.id : 'graph')}_${opt.file || 'graph'}.png`)); };
    return cy;
  },
  depths(cy, roots) {
    const dep = new Map(); let q = (roots || []).filter(id => cy.getElementById(id).length);
    if (!q.length) q = cy.nodes().filter(n => n.indegree(false) === 0).map(n => n.id());
    if (!q.length && cy.nodes().length) q = [cy.nodes()[0].id()];
    q.forEach(id => dep.set(id, 0));
    while (q.length) { const nx = []; for (const id of q) { const d = dep.get(id); cy.getElementById(id).outgoers('node').forEach(n => { if (!dep.has(n.id())) { dep.set(n.id(), d + 1); nx.push(n.id()); } }); } q = nx; }
    // nodes not reachable from a root: place them by their own layer (or after the deepest level)
    const mx = maxOf(0, dep.values());
    cy.nodes().forEach(n => { if (!dep.has(n.id())) { const l = n.data('layer'); dep.set(n.id(), Number.isFinite(l) && l < 50 ? l : mx + 1); } });
    return dep;
  },
  // Box drawn as an SVG picture: coloured layer badge in the top-left corner + text lines.
  cardSvg(lines, badge, color, w, h) {
    const X = t => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const fit = (t, px, fs) => { t = String(t ?? ''); const max = Math.max(4, Math.floor(px / (fs * 0.56))); return t.length > max ? t.slice(0, max - 1) + '…' : t; };
    const bw = badge ? Math.max(24, Math.round(String(badge).length * 7 + 12)) : 0; const F = "font-family='Segoe UI,Arial,Helvetica,sans-serif'";
    const dark = /^#(dc3c3d|1b64be|338ced|7d8ea3|8a9bb0)$/i.test(color); const ink = dark ? '#ffffff' : '#0e2a4f';
    let out = `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'><rect x='0' y='0' width='${w}' height='${h}' fill='#0c1828'/><rect x='0' y='0' width='4' height='${h}' fill='${X(color)}'/>`;
    if (badge) out += `<rect x='10' y='5' width='${bw}' height='16' rx='3' fill='${X(color)}'/><text x='${10 + bw / 2}' y='16.8' text-anchor='middle' ${F} font-size='10' font-weight='700' fill='${ink}'>${X(badge)}</text>`;
    const [t0, ...rest] = lines; out += `<text x='${badge ? bw + 16 : 12}' y='17.5' ${F} font-size='11.5' font-weight='700' fill='#eef3f8'>${X(fit(t0, w - (badge ? bw + 20 : 16), 11.5))}</text>`;
    rest.forEach((t, i) => { const last = i === rest.length - 1 && rest.length > 2; out += `<text x='12' y='${34 + i * 13.5}' ${F} font-size='10' fill='${last ? '#eef3f8' : '#9fb3c8'}' ${last ? "font-weight='700'" : ''}>${X(fit(t, w - 18, 10))}</text>`; });
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(out + '</svg>');
  },
  /* Strict layer layout: one column (Tree →) or one row (Tree ↓) per level — a level is never wrapped
     or mixed with another level. Level = data('lv') (falls back to data('layer')). */
  strictPositions(cy, lr, card) {
    const levels = new Map(); const lvOf = n => { const v = n.data('lv') ?? n.data('layer'); return Number.isFinite(v) ? v : 99; };
    cy.nodes().not('.hdr').forEach(n => { const d = lvOf(n); if (!levels.has(d)) levels.set(d, []); levels.get(d).push(n); });
    const ds = Array.from(levels.keys()).sort((a, b) => a - b); const order = new Map();
    for (const d of ds) {
      const arr = levels.get(d);
      const key = n => { const ps = n.incomers('node').map(p => order.get(p.id())).filter(v => v != null); return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : 1e9; };
      const ks = new Map(arr.map(n => [n.id(), key(n)]));
      arr.sort((a, b) => ks.get(a.id()) - ks.get(b.id()) || (b.data('w8') || 0) - (a.data('w8') || 0) || String(a.id()).localeCompare(String(b.id())));
      arr.forEach((n, i) => order.set(n.id(), i));
    }
    const cw = maxOf(120, cy.nodes().not('.hdr').map(n => n.data('cw') || 196)), ch = maxOf(30, cy.nodes().not('.hdr').map(n => n.data('ch') || 54));
    const along = card ? (lr ? ch + 24 : cw + 30) : (lr ? 42 : 70); // spacing inside a level
    const across = card ? (lr ? cw + 100 : ch + 110) : (lr ? 230 : 130); // spacing between levels
    const pos = {}, cols = [];
    if (lr) ds.forEach((d, k) => {
      const arr = levels.get(d);
      arr.forEach((n, i) => { pos[n.id()] = { x: k * across, y: i * along }; });
      cols.push({ lv: d, b: k * across, min: 0, n: arr.length });
    });
    else { // top to bottom: each level is a band; a big level wraps into rows so it never becomes one endless line
      const per = card ? 6 : 18, rowH = card ? ch + 26 : 46; let y = 0;
      ds.forEach(d => { const arr = levels.get(d); const rows = Math.ceil(arr.length / per);
        arr.forEach((n, i) => { const r = Math.floor(i / per), inRow = Math.min(per, arr.length - r * per); pos[n.id()] = { x: (i % per) * along - (inRow - 1) * along / 2, y: y + r * rowH }; });
        cols.push({ lv: d, b: y, min: -(Math.min(per, arr.length) - 1) * along / 2, n: arr.length }); y += (rows - 1) * rowH + across; });
    }
    return { pos, cols, cw, ch };
  },
  addHeaders(cy, r, titles, lr, card) {
    const minA = minOf(0, r.cols.map(c => c.min));
    const hw = card ? r.cw : 150;
    const add = r.cols.filter(c => titles[c.lv]).map(c => { const t = titles[c.lv]; const off = (card ? (lr ? r.ch / 2 : hw / 2 + 20) : 20) + (lr ? 44 : 30);
      return { group: 'nodes', classes: 'hdr', data: { id: 'H:' + c.lv, label: t.label, color: t.color || '#00e5ff', cw: lr ? hw : Math.max(hw, 170), lk: t.lk || '' }, position: lr ? { x: c.b, y: minA - off } : { x: minA - off - 60, y: c.b }, locked: true, selectable: false, grabbable: false }; });
    if (add.length) cy.add(add);
    GraphKit.readableFit(cy);
  },
  // Fit the graph; when that would make the boxes unreadable, zoom to a readable size and start at the top (headers + first layers).
  readableFit(cy, minZ) {
    if (minZ == null) minZ = cy.nodes().length <= 30 ? 0.45 : 0.7;
    cy.fit(undefined, 30); if (cy.zoom() >= minZ) return;
    const z = 0.82; cy.zoom(z); const bb = cy.elements().not('.cut').boundingBox();
    const x = bb.w * z < cy.width() - 40 ? (cy.width() - bb.w * z) / 2 - bb.x1 * z : 30 - bb.x1 * z;
    cy.pan({ x, y: 52 - bb.y1 * z });
  },
  treePositions(cy, roots, lr, card) {
    const dep = this.depths(cy, roots); const levels = new Map();
    for (const [id, d] of dep) { if (!levels.has(d)) levels.set(d, []); levels.get(d).push(id); }
    const order = new Map(); const ds = Array.from(levels.keys()).sort((a, b) => a - b);
    for (const d of ds) {
      const arr = levels.get(d);
      const key = id => { const ps = cy.getElementById(id).incomers('node').map(n => order.get(n.id())).filter(v => v != null); return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : 1e9; };
      arr.sort((a, b) => key(a) - key(b) || String(a).localeCompare(String(b))); arr.forEach((id, i) => order.set(id, i));
    }
    const gapA = card ? (lr ? 70 : 225) : (lr ? 34 : 70), gapB = card ? (lr ? 300 : 150) : (lr ? 220 : 120), gapSub = card ? (lr ? 230 : 78) : (lr ? 120 : 46);
    const total = cy.nodes().length; const maxPer = Math.max(8, Math.ceil(Math.sqrt(total) * (lr ? 1.0 : 1.2)));
    const pos = {}; let band = 0;
    for (const d of ds) {
      const arr = levels.get(d); const per = Math.min(arr.length, maxPer); const rows = Math.ceil(arr.length / maxPer); const w = (per - 1) * gapA;
      arr.forEach((id, i) => { const sub = Math.floor(i / maxPer), j = i % maxPer; const stagger = rows > 1 && sub % 2 ? gapA / 2 : 0; const a = j * gapA - w / 2 + stagger, b = band + sub * gapSub; pos[id] = lr ? { x: b, y: a } : { x: a, y: b }; });
      band += (rows - 1) * gapSub + gapB;
    }
    return pos;
  }
};
