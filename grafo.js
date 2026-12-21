/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — finestra del grafo. Riceve nodi e legami dalla finestra principale (grafo-dati.js)
   e li disegna nello spazio o nel piano, con più disposizioni. Non legge file e non chiama la rete. */
(function () {
  'use strict';

  var Core = window.SociusCore;
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var KIND = {
    'opera': { label: 'Testo tuo', v: '--ink' }, 'nota': { label: 'Nota', v: '--lapis' }, 'altro': { label: 'Altro materiale', v: '--warn' },
    'riflessione': { label: 'Riflessione', v: '--rubric' }, 'mancante': { label: 'Testo non indicizzato', v: '--rule' },
    'libro': { label: 'Opera in Zotero', v: '--lapis' }, 'autore': { label: 'Autore', v: '--ok' }, 'collezione': { label: 'Collezione', v: '--warn' },
    'manoscritto': { label: 'Manoscritto', v: '--rubric' }, 'pezzo': { label: 'Pezzo', v: '--rubric' },
    'tappa-fatto': { label: 'Tappa fatta', v: '--ok' }, 'tappa-in-corso': { label: 'Tappa in corso', v: '--warn' }, 'tappa-da-fare': { label: 'Tappa da fare', v: '--ink-2' }
  };
  var LINK = { passi: 'Passi in comune', termini: 'Termini in comune', collegamento: 'Collegamento dello Zibaldone', autore: 'Autore', collezione: 'Collezione', citazione: 'Citazione con riscontro', versione: 'Versione del pezzo', tappa: 'Tappa della filiera' };
  var FAM = ['#3F6FD8', '#C8452F', '#2E8B62', '#B8860B', '#8A56C2', '#1E97A8', '#D0669B', '#7A8B2A', '#E07B24', '#5E6B7D'];
  var FROM = { 'Memoria dell\'opera': '--lapis', 'Zibaldone': '--rubric', 'Schedario': '--ok', 'Officina': '--warn' };
  var VIEW_NAME = { memoria: 'Memoria dell\'opera', zibaldone: 'Zibaldone', schedario: 'Schedario', officina: 'Officina', tutto: 'Tutto' };

  var st = { view: 'memoria', dim: '3d', layout: 'libera', minTerms: 4, depth: 2, labels: true, rotate: false, focus: null, sel: null, selLink: null, match: null };
  try { var saved = JSON.parse(localStorage.getItem('socius.grafo.prefs') || '{}'); ['view', 'dim', 'minTerms', 'labels'].forEach(function (k) { if (saved[k] !== undefined) st[k] = saved[k]; }); } catch (e) { /* preferenze predefinite */ }
  function savePrefs() { try { localStorage.setItem('socius.grafo.prefs', JSON.stringify({ view: st.view, dim: st.dim, minTerms: st.minTerms, labels: st.labels })); } catch (e) { /* non conservate */ } }

  var chan = (typeof BroadcastChannel !== 'undefined') ? new BroadcastChannel('socius-grafo') : null;
  var data = null;                  // ultimo grafo ricevuto
  var shown = { nodes: [], links: [], byId: {}, adj: {} };
  var G = null, reqId = 0, gotAnswer = false, colors = {}, rotTimer = null, labelList = [], axis = [], whyKey = 0, firstFit = false;

  // ------------------------------------------------------------------ colori
  function readColors() {
    var cs = getComputedStyle(document.documentElement);
    ['--desk', '--sheet', '--ink', '--ink-2', '--rule', '--rubric', '--lapis', '--ok', '--warn'].forEach(function (v) { colors[v] = cs.getPropertyValue(v).trim() || '#888888'; });
  }
  function rgba(hex, a) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function idOf(x) { return (x && typeof x === 'object') ? x.id : x; }
  function baseColor(n) {
    if (st.layout === 'famiglie') return FAM[(n.fam || 0) % FAM.length];
    if (st.view === 'tutto' && n.from && FROM[n.from]) return colors[FROM[n.from]];
    return colors[(KIND[n.kind] || KIND.altro).v];
  }
  function near(id) { var o = {}; o[id] = 1; (shown.adj[id] || []).forEach(function (a) { o[a.id] = 1; }); return o; }
  var nearSel = null;
  function nodeColor(n) {
    var dim = (st.match && !st.match[n.id]) || (nearSel && !nearSel[n.id]);
    return rgba(baseColor(n), dim ? 0.16 : 1);
  }
  function linkColor(l) {
    var a = idOf(l.source), b = idOf(l.target);
    if (st.selLink && st.selLink === l) return rgba(colors['--rubric'], 1);
    if (st.sel) return (a === st.sel || b === st.sel) ? rgba(colors['--rubric'], 0.95) : rgba(colors['--ink-2'], 0.07);
    if (st.match && !(st.match[a] && st.match[b])) return rgba(colors['--ink-2'], 0.07);
    return l.certain ? rgba(colors['--ink'], 0.7) : rgba(colors['--ink-2'], 0.38);
  }
  function repaint() { if (G) G.nodeColor(G.nodeColor()).linkColor(G.linkColor()); }

  // ------------------------------------------------------------------ messaggi
  function msg(text, button, action) {
    var m = $('g-msg');
    m.textContent = '';
    if (!text) return;
    m.appendChild(el('div', null, text));
    if (button) { var b = el('button', null, button); b.onclick = action; m.appendChild(b); }
  }
  function post(m) { if (chan) chan.postMessage(m); }

  function request() {
    data = null; gotAnswer = false;
    var id = ++reqId;
    $('g-refresh').classList.remove('on'); $('g-refresh').textContent = 'Aggiorna';
    msg('Richiesta dei dati a Socius…');
    post({ t: 'get', view: st.view, id: id });
    setTimeout(function () {
      if (id === reqId && !gotAnswer) msg('Socius non risponde. Il grafo prende i dati dalla finestra principale: tienila aperta.', 'Riprova', request);
    }, 3000);
  }

  if (chan) chan.onmessage = function (ev) {
    var m = ev.data || {};
    if (m.t === 'ready') { if (!data && !gotAnswer) request(); return; }
    if (m.t === 'progress') { gotAnswer = true; if (!data) msg(m.text); return; }
    if (m.t === 'stale') { $('g-refresh').classList.add('on'); $('g-refresh').textContent = 'Aggiorna: i testi sono cambiati'; return; }
    if (m.t === 'data') {
      if (m.id !== reqId) return;
      gotAnswer = true;
      if (m.error) { data = { nodes: [], links: [], note: '' }; destroy(); clearSide(); summary(); msg(m.error); return; }
      data = m;
      st.sel = null; st.selLink = null; st.focus = null; nearSel = null;
      clearSide();
      build();
      return;
    }
    if (m.t === 'why' && m.key === whyKey) {
      var box = $('g-why');
      if (!box) return;
      box.textContent = '';
      if (!m.text) { box.appendChild(el('div', 'meta', 'Il passo comune non è più rintracciabile: i testi possono essere cambiati.')); return; }
      box.appendChild(el('div', 'gtext', '«' + (m.text.length > 700 ? m.text.slice(0, 700) + '…' : m.text) + '»'));
      box.appendChild(el('div', 'meta', 'È il più lungo tra ' + m.runs + (m.runs === 1 ? ' passo comune' : ' passi comuni') + ' (' + m.words + ' parole in tutto).'));
    }
  };

  // ------------------------------------------------------------------ dal grafo ricevuto a quello mostrato
  function posKey() { return 'socius.grafo.pos.' + st.view + '.' + st.dim + (st.layout === 'famiglie' ? '.famiglie' : ''); }
  /* Le posizioni ricordate. In Spazio valgono solo se hanno davvero una profondità: posizioni tutte sullo stesso piano
     (salvate per errore da un disegno in Piano) terrebbero il grafo schiacciato, perché su un piano le forze non hanno spinta in profondità. */
  function loadPos() {
    var o;
    try { o = JSON.parse(localStorage.getItem(posKey()) || '{}') || {}; } catch (e) { o = {}; }
    if (st.dim === '3d') {
      var ids = Object.keys(o), lo = Infinity, hi = -Infinity;
      ids.forEach(function (id) { var z = Number(o[id][2]) || 0; lo = Math.min(lo, z); hi = Math.max(hi, z); });
      if (ids.length > 3 && hi - lo < 2) { try { localStorage.removeItem(posKey()); } catch (e) { /* resta, ma non si usa */ } return {}; }
    }
    return o;
  }
  /* Salva le posizioni del grafo che è sullo schermo, sotto la chiave con cui è stato disegnato:
     al momento di ridisegnare, vista, dimensioni e disposizione possono essere già quelle nuove. */
  var drawn = null;      // { key, layout, dim } del grafo disegnato
  function savePos() {
    if (!G || !drawn || !shown.nodes.length || shown.nodes.length > 5000 || (drawn.layout !== 'libera' && drawn.layout !== 'famiglie')) return;
    var o = {};
    shown.nodes.forEach(function (n) { if (n.x != null && isFinite(n.x) && isFinite(n.y)) o[n.id] = [Math.round(n.x), Math.round(n.y), drawn.dim === '3d' ? Math.round(n.z || 0) : 0]; });
    try { localStorage.setItem(drawn.key, JSON.stringify(o)); } catch (e) { /* troppo grande: si rinuncia */ }
  }

  function build() {
    if (!data) return;
    savePos();
    var byId = {};
    data.nodes.forEach(function (n) { byId[n.id] = n; });
    var minStrength = Math.min(1, (st.minTerms - 2) / 10);
    var links = data.links.filter(function (l) { return byId[l.source] && byId[l.target] && l.source !== l.target && (l.certain || l.strength >= minStrength - 1e-9); });

    var adj0 = {};
    links.forEach(function (l) { (adj0[l.source] || (adj0[l.source] = [])).push(l.target); (adj0[l.target] || (adj0[l.target] = [])).push(l.source); });

    var keep = null;
    if (st.layout === 'dintorni') {
      if (!st.focus || !byId[st.focus]) {
        var top = null, deg = -1;
        data.nodes.forEach(function (n) { var d = (adj0[n.id] || []).length; if (d > deg) { deg = d; top = n.id; } });
        st.focus = top;
      }
      keep = {};
      var frontier = [st.focus];
      keep[st.focus] = 1;
      for (var depth = 0; depth < st.depth; depth++) {
        var next = [];
        frontier.forEach(function (id) { (adj0[id] || []).forEach(function (o) { if (!keep[o]) { keep[o] = 1; next.push(o); } }); });
        frontier = next;
      }
    }

    var solo = { riflessione: 1, pezzo: 1, manoscritto: 1 };
    var nodes = data.nodes.filter(function (n) { return keep ? keep[n.id] : (adj0[n.id] || solo[n.kind]); }).map(function (n) { return Object.assign({}, n); });
    var has = {};
    nodes.forEach(function (n) { has[n.id] = n; });
    links = links.filter(function (l) { return has[l.source] && has[l.target]; }).map(function (l) { return Object.assign({}, l); });

    shown = { nodes: nodes, links: links, byId: has, adj: {} };
    links.forEach(function (l) {
      (shown.adj[l.source] || (shown.adj[l.source] = [])).push({ id: l.target, link: l });
      (shown.adj[l.target] || (shown.adj[l.target] = [])).push({ id: l.source, link: l });
    });
    nodes.forEach(function (n) { n.deg = (shown.adj[n.id] || []).length; n.val = (n.size || 1) * (1 + Math.sqrt(n.deg) / 2); });

    if (st.layout === 'famiglie') {
      var idx = {};
      nodes.forEach(function (n, i) { idx[n.id] = i; });
      var fam = Core.communities(nodes.length, links.map(function (l) { return { s: idx[l.source], t: idx[l.target], w: l.certain ? 2 : l.strength }; }));
      nodes.forEach(function (n, i) { n.fam = fam[i]; });
    }

    axis = [];
    if (st.layout === 'tempo') {
      var years = nodes.map(function (n) { return n.year; }).filter(function (y) { return y; });
      if (years.length) {
        var lo = Math.min.apply(null, years), hi = Math.max.apply(null, years);
        var step = Math.min(70, 1500 / Math.max(1, hi - lo));
        var mid = (lo + hi) / 2;
        nodes.forEach(function (n) { if (n.year) n.fx = (n.year - mid) * step; });
        var every = Math.max(1, Math.ceil((hi - lo) / 14));
        for (var y = lo; y <= hi; y += every) axis.push({ year: y, x: (y - mid) * step });
      }
    }

    var hasPos = false;
    if (st.layout === 'libera' || st.layout === 'famiglie') {
      var pos = loadPos(), found = 0;
      nodes.forEach(function (n) { var p = pos[n.id]; if (p) { n.x = p[0]; n.y = p[1]; if (st.dim === '3d') n.z = p[2]; found++; } });
      hasPos = nodes.length > 0 && found / nodes.length > 0.7;
    }

    nearSel = (st.sel && has[st.sel]) ? near(st.sel) : null;
    if (st.sel && !has[st.sel]) { st.sel = null; clearSide(); }
    makeGraph(hasPos);
    pickLabels();
    summary();
    msg(nodes.length ? '' : 'Nessun legame da mostrare con queste impostazioni.');
  }

  function destroy() {
    if (rotTimer) { clearInterval(rotTimer); rotTimer = null; }
    stopSweep();
    if (G && G._destructor) { try { G._destructor(); } catch (e) { /* già rilasciato */ } }
    G = null; drawn = null;
    $('g-canvas').textContent = '';
    $('g-names').textContent = '';
    pool = [];
  }

  function makeGraph(hasPos) {
    destroy();
    var host = $('g-canvas');
    var is3 = st.dim === '3d';
    G = is3 ? new window.ForceGraph3D(host, { controlType: 'orbit' }) : new window.ForceGraph(host);
    G.width(host.clientWidth).height(host.clientHeight).backgroundColor(colors['--desk'])
      .nodeId('id').nodeVal(function (n) { return n.val; }).nodeRelSize(is3 ? 4 : 3)
      .nodeLabel(function (n) { return esc(n.label); })
      .nodeColor(nodeColor).linkColor(linkColor)
      .linkWidth(function (l) { return is3 ? (l === st.selLink ? 1.2 : 0) : (l.certain ? 1.5 : 0.8); })
      .onNodeClick(function (n) { select(n.id, true); })
      .onLinkClick(function (l) { selectLink(l); })
      .onBackgroundClick(function () { st.sel = null; st.selLink = null; nearSel = null; clearSide(); repaint(); pickLabels(); })
      .cooldownTime(hasPos ? 1800 : 8000)
      .onEngineStop(function () { savePos(); if (!firstFit) { firstFit = true; G.zoomToFit(600, 70); setTimeout(sweep, 800); } });
    if (is3) G.showNavInfo(false).nodeOpacity(1).linkOpacity(1).nodeResolution(14);
    else G.linkLineDash(function (l) { return l.certain ? null : [3, 3]; });
    if (st.layout === 'filiera') G.dagMode('lr').dagLevelDistance(is3 ? 46 : 38).onDagError(function () { /* cicli ignorati */ });

    var charge = G.d3Force('charge'); if (charge) charge.strength(is3 ? -70 : -55);
    var lf = G.d3Force('link'); if (lf) lf.distance(function (l) { return l.kind === 'tappa' ? 16 : (l.certain ? 34 : 58); });
    var all = [];
    var centre = function (alpha) {
      for (var i = 0; i < all.length; i++) {
        var n = all[i], k = (n.deg ? 0.012 : 0.07) * alpha;
        if (n.fx == null) n.vx -= n.x * k;
        n.vy -= n.y * k;
        if (is3) n.vz -= (n.z || 0) * k;
      }
    };
    centre.initialize = function (nodes) { all = nodes; };
    if (st.layout !== 'filiera') G.d3Force('centro', centre);
    if (st.layout === 'famiglie') {
      var ns = [];
      var force = function (alpha) {
        var c = {};
        ns.forEach(function (n) { var f = c[n.fam] || (c[n.fam] = { x: 0, y: 0, z: 0, n: 0 }); f.x += n.x || 0; f.y += n.y || 0; f.z += n.z || 0; f.n++; });
        ns.forEach(function (n) { var f = c[n.fam]; if (f.n < 2) return; n.vx += (f.x / f.n - n.x) * 0.3 * alpha; n.vy += (f.y / f.n - n.y) * 0.3 * alpha; if (is3) n.vz += (f.z / f.n - (n.z || 0)) * 0.3 * alpha; });
      };
      force.initialize = function (nodes) { ns = nodes; };
      G.d3Force('famiglie', force);
    }
    firstFit = hasPos;
    drawn = { key: posKey(), layout: st.layout, dim: st.dim };
    G.graphData({ nodes: shown.nodes, links: shown.links });
    if (hasPos) setTimeout(function () { if (G) G.zoomToFit(400, 70); setTimeout(sweep, 650); }, 300);
    else { setTimeout(function () { if (G) G.zoomToFit(900, 70); }, 1600); setTimeout(function () { if (G && !firstFit) G.zoomToFit(900, 70); }, 4200); }
    setRotate(st.rotate);
  }

  /* In Spazio, appena il grafo è disposto, un breve giro attorno all'asse: fermo e visto di fronte, un grafo in tre dimensioni
     sembra piatto. Si ferma al primo tocco, e non parte se si è chiesto al sistema di ridurre i movimenti. */
  var sweepTimer = null;
  function stopSweep() { if (sweepTimer) { clearInterval(sweepTimer); sweepTimer = null; } }
  function sweep() {
    stopSweep();
    if (!G || !drawn || drawn.dim !== '3d' || st.rotate || shown.nodes.length < 3) return;
    try { if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (e) { /* si procede */ }
    var i = 0, steps = 46, mine = G;
    sweepTimer = setInterval(function () {
      if (G !== mine || st.rotate || ++i > steps) { stopSweep(); return; }
      var cam = G.camera(), t = G.controls().target;
      var dx = cam.position.x - t.x, dz = cam.position.z - t.z, a = 0.011 * Math.sin(Math.PI * i / steps) * 1.6;
      G.cameraPosition({ x: t.x + dx * Math.cos(a) - dz * Math.sin(a), y: cam.position.y, z: t.z + dx * Math.sin(a) + dz * Math.cos(a) });
    }, 30);
  }
  document.getElementById('g-canvas').addEventListener('pointerdown', stopSweep, true);
  document.getElementById('g-canvas').addEventListener('wheel', stopSweep, { capture: true, passive: true });

  // ------------------------------------------------------------------ nomi sovrapposti al disegno
  var pool = [];
  function pickLabels() {
    var list = [];
    if (st.labels) {
      var sorted = shown.nodes.slice().sort(function (a, b) { return b.val - a.val; });
      var limit = st.dim === '3d' ? 70 : 140;
      sorted.slice(0, limit).forEach(function (n, i) { list.push({ n: n, big: i < 6 }); });
    }
    if (st.sel && shown.byId[st.sel]) {
      var seen = {};
      list.forEach(function (x) { seen[x.n.id] = 1; });
      if (!seen[st.sel]) list.push({ n: shown.byId[st.sel] });
      (shown.adj[st.sel] || []).slice(0, 40).forEach(function (a) { if (!seen[a.id] && shown.byId[a.id]) { seen[a.id] = 1; list.push({ n: shown.byId[a.id] }); } });
    }
    labelList = list;
    var layer = $('g-names');
    var need = list.length + axis.length;
    while (pool.length < need) { var d = el('div', 'gname'); layer.appendChild(d); pool.push(d); }
    pool.forEach(function (d, i) {
      if (i < list.length) { d.textContent = list[i].n.label; d.className = 'gname' + (list[i].big ? ' big' : '') + (list[i].n.id === st.sel ? ' sel' : ''); d.hidden = false; }
      else if (i < need) { d.textContent = String(axis[i - list.length].year); d.className = 'gname axis'; d.hidden = false; }
      else d.hidden = true;
    });
  }

  function frame() {
    requestAnimationFrame(frame);
    if (!G || !pool.length) return;
    var host = $('g-canvas'), w = host.clientWidth, h = host.clientHeight;
    var is3 = st.dim === '3d';
    var cam = null, dir = null;
    if (is3) { try { cam = G.camera(); dir = cam.getWorldDirection(cam.position.clone()); } catch (e) { cam = null; } }
    var taken = [];
    function place(d, x, y, z, fixedY, len, big, always) {
      var c;
      if (is3) {
        if (cam && ((x - cam.position.x) * dir.x + (y - cam.position.y) * dir.y + (z - cam.position.z) * dir.z) <= 0) { d.style.visibility = 'hidden'; return; }
        c = G.graph2ScreenCoords(x, y, z);
      } else c = G.graph2ScreenCoords(x, y);
      var sy = fixedY != null ? fixedY : c.y - 8;
      if (!c || c.x < -40 || c.x > w + 10 || sy < -10 || sy > h + 10) { d.style.visibility = 'hidden'; return; }
      var px = c.x + (fixedY != null ? -14 : 9);
      var bw = Math.min(240, len * (big ? 8.4 : 6.8)), bh = big ? 19 : 15;
      if (!always) {
        for (var t = 0; t < taken.length; t++) {
          var r = taken[t];
          if (px < r[0] + r[2] && px + bw > r[0] && sy < r[1] + r[3] && sy + bh > r[1]) { d.style.visibility = 'hidden'; return; }
        }
      }
      taken.push([px, sy, bw, bh]);
      d.style.visibility = 'visible';
      d.style.transform = 'translate(' + Math.round(px) + 'px,' + Math.round(sy) + 'px)';
    }
    // prima il nodo scelto, poi gli altri in ordine d'importanza: chi arriva dopo cede il posto
    var order = [];
    for (var o = 0; o < labelList.length; o++) if (labelList[o].n.id === st.sel) order.push(o);
    for (o = 0; o < labelList.length; o++) if (labelList[o].n.id !== st.sel) order.push(o);
    for (var q = 0; q < order.length; q++) {
      var i = order[q], n = labelList[i].n;
      if (n.x == null) { pool[i].style.visibility = 'hidden'; continue; }
      place(pool[i], n.x, n.y, n.z || 0, null, n.label.length, labelList[i].big, n.id === st.sel);
    }
    taken = [];
    for (var j = 0; j < axis.length; j++) place(pool[labelList.length + j], axis[j].x, 0, 0, h - 26, 4, false, false);
  }

  // ------------------------------------------------------------------ scelta di un nodo o di un legame
  function clearSide() { var s = $('g-side'); s.hidden = true; s.textContent = ''; }
  function kindLine(n) {
    var k = KIND[n.kind] || KIND.altro;
    var line = el('div', 'gkind');
    var dot = el('i'); dot.style.background = colors[k.v];
    line.appendChild(dot);
    line.appendChild(document.createTextNode(k.label + (n.from ? ' — ' + n.from : '')));
    return line;
  }
  function sideHead() {
    var s = $('g-side');
    s.textContent = ''; s.hidden = false;
    var x = el('button', 'ghost small gclose', 'Chiudi');
    x.onclick = function () { st.sel = null; st.selLink = null; nearSel = null; clearSide(); repaint(); pickLabels(); };
    s.appendChild(x);
    return s;
  }

  function fly(n) {
    if (!G || n.x == null) return;
    if (st.dim === '3d') {
      var d = Math.hypot(n.x, n.y, n.z || 0) || 1, r = 1 + 150 / d;
      G.cameraPosition({ x: n.x * r, y: n.y * r, z: (n.z || 0) * r }, { x: n.x, y: n.y, z: n.z || 0 }, 900);
    } else { G.centerAt(n.x, n.y, 600); if (G.zoom() < 2.2) G.zoom(2.2, 600); }
  }

  function select(id, move) {
    var n = shown.byId[id];
    if (!n) return;
    st.sel = id; st.selLink = null; nearSel = near(id);
    repaint(); pickLabels();
    if (move) fly(n);
    var s = sideHead();
    s.appendChild(kindLine(n));
    s.appendChild(el('h2', null, n.label));
    if (n.sub) s.appendChild(el('div', 'meta', n.sub));
    if (n.terms && n.terms.length) s.appendChild(el('div', 'meta', 'Termini caratteristici: ' + n.terms.join(', ')));
    if (n.text) s.appendChild(el('div', 'gtext', n.text));
    var act = el('div', 'actions');
    if (n.open || n.goto) {
      var o = el('button', null, n.open ? 'Apri in Socius' : 'Vai alla sezione in Socius');
      o.onclick = function () { post({ t: 'open', node: { id: n.id, goto: n.goto || null } }); };
      act.appendChild(o);
    }
    var mp = el('button', 'ghost', 'Fanne una mappa');
    mp.title = 'Apre in Socius una mappa nuova con questo nodo e i suoi vicini';
    mp.onclick = function () {
      post({ t: 'map', node: { id: n.id, label: n.label }, near: (shown.adj[id] || []).map(function (x) { var o = shown.byId[x.id]; return o ? { id: o.id, label: o.label, link: x.link.kind === 'termini' ? 'affine' : x.link.kind === 'passi' ? 'condivide passi' : (LINK[x.link.kind] || '').toLowerCase() } : null; }).filter(Boolean) });
    };
    act.appendChild(mp);
    if (st.layout !== 'dintorni' || st.focus !== id) {
      var a = el('button', 'ghost', 'Mostra i dintorni');
      a.onclick = function () { st.focus = id; setLayout('dintorni'); };
      act.appendChild(a);
    }
    s.appendChild(act);
    var nb = (shown.adj[id] || []).slice().sort(function (x, y) { return (y.link.certain - x.link.certain) || (y.link.weight - x.link.weight); });
    s.appendChild(el('h2', 'sect', nb.length ? (nb.length === 1 ? 'Un legame' : nb.length + ' legami') : 'Nessun legame'));
    nb.slice(0, 80).forEach(function (x) {
      var o2 = shown.byId[x.id];
      if (!o2) return;
      var b = el('button', 'gnb');
      b.appendChild(document.createTextNode(o2.label));
      b.appendChild(el('span', 'meta', (LINK[x.link.kind] || '') + (x.link.kind === 'termini' ? ': ' + (x.link.shared || []).join(', ') : x.link.kind === 'passi' ? ', circa ' + x.link.weight + ' parole' : '')));
      b.onclick = function () { select(x.id, true); };
      s.appendChild(b);
    });
  }

  function selectLink(l) {
    var a = shown.byId[idOf(l.source)], b = shown.byId[idOf(l.target)];
    if (!a || !b) return;
    st.selLink = l; st.sel = null; nearSel = null;
    repaint(); pickLabels();
    var s = sideHead();
    var line = el('div', 'gkind');
    line.appendChild(document.createTextNode((LINK[l.kind] || 'Legame') + (l.certain ? '' : ' — dedotto dalle parole')));
    s.appendChild(line);
    [a, b].forEach(function (n) {
      var bt = el('button', 'gnb');
      bt.appendChild(document.createTextNode(n.label));
      bt.appendChild(el('span', 'meta', (KIND[n.kind] || KIND.altro).label));
      bt.onclick = function () { select(n.id, true); };
      s.appendChild(bt);
    });
    if (l.why) s.appendChild(el('div', 'meta', l.why + '.'));
    if (l.kind === 'termini' && l.shared) s.appendChild(el('div', 'gtext', l.shared.join(', ')));
    if (l.kind === 'passi') {
      var box = el('div'); box.id = 'g-why';
      box.appendChild(el('div', 'meta', 'Ricerca del passo comune…'));
      s.appendChild(box);
      whyKey++;
      post({ t: 'why', key: whyKey, a: a.id, b: b.id });
      var act = el('div', 'actions');
      var c = el('button', null, 'Confronta in Socius');
      c.title = 'Apre i due testi affiancati, ciascuno sul passo comune';
      c.onclick = function () { post({ t: 'compare', a: a.id, b: b.id }); };
      act.appendChild(c);
      s.appendChild(act);
    }
  }

  // ------------------------------------------------------------------ riepilogo e legenda
  function summary() {
    var leg = $('g-legend');
    leg.textContent = '';
    if (st.layout === 'famiglie') {
      var fams = {};
      shown.nodes.forEach(function (n) { fams[n.fam] = (fams[n.fam] || 0) + 1; });
      var big = Object.keys(fams).filter(function (f) { return fams[f] > 1; }).length;
      leg.appendChild(el('span', 'gleg', big + (big === 1 ? ' famiglia' : ' famiglie') + ', un colore ciascuna'));
    } else if (st.view === 'tutto') {
      var froms = {};
      shown.nodes.forEach(function (n) { if (n.from) froms[n.from] = 1; });
      Object.keys(FROM).forEach(function (f) {
        if (!froms[f]) return;
        var it = el('span', 'gleg'); var d0 = el('i'); d0.style.background = colors[FROM[f]];
        it.appendChild(d0); it.appendChild(document.createTextNode(f)); leg.appendChild(it);
      });
    } else {
      var kinds = {};
      shown.nodes.forEach(function (n) { kinds[n.kind] = 1; });
      Object.keys(KIND).forEach(function (k) {
        if (!kinds[k]) return;
        var item = el('span', 'gleg'); var dot = el('i'); dot.style.background = colors[KIND[k].v];
        item.appendChild(dot); item.appendChild(document.createTextNode(KIND[k].label)); leg.appendChild(item);
      });
    }
    var soft = shown.links.some(function (l) { return !l.certain; }), hard = shown.links.some(function (l) { return l.certain; });
    if (hard) { var i1 = el('span', 'gleg'); i1.appendChild(el('i', 'line')); i1.appendChild(document.createTextNode('legame certo')); leg.appendChild(i1); }
    if (soft) { var i2 = el('span', 'gleg'); i2.appendChild(el('i', 'line soft')); i2.appendChild(document.createTextNode('dedotto dalle parole')); leg.appendChild(i2); }
    $('g-count').textContent = shown.nodes.length + (shown.nodes.length === 1 ? ' nodo, ' : ' nodi, ') + shown.links.length + (shown.links.length === 1 ? ' legame' : ' legami');
    $('g-note').textContent = (data && data.note) || '';
    var lexical = data && data.links.some(function (l) { return !l.certain; });
    $('g-thr-row').hidden = !lexical;
    $('g-thr-val').textContent = 'da ' + st.minTerms + ' in comune';
    $('g-depth-row').hidden = st.layout !== 'dintorni';
    $('g-depth-val').textContent = st.depth === 1 ? 'un passo' : st.depth + ' passi';
    document.title = 'Socius — Grafo: ' + VIEW_NAME[st.view];
  }

  // ------------------------------------------------------------------ comandi
  function mark(group, attr, value) { Array.prototype.forEach.call($(group).children, function (b) { b.classList.toggle('on', b.dataset[attr] === value); }); }
  function syncBar() {
    mark('g-view', 'view', st.view); mark('g-dim', 'dim', st.dim); mark('g-layout', 'layout', st.layout);
    $('g-layout').querySelector('[data-layout=filiera]').disabled = st.view !== 'officina';
    $('g-rot').disabled = st.dim !== '3d';
    $('g-rot').classList.toggle('on', st.rotate && st.dim === '3d');
    $('g-lab').classList.toggle('on', st.labels);
  }
  function setLayout(l) {
    st.layout = l;
    syncBar(); build();
  }
  function setRotate(on) {
    st.rotate = on;
    if (rotTimer) { clearInterval(rotTimer); rotTimer = null; }
    if (on && G && st.dim === '3d') {
      rotTimer = setInterval(function () {
        if (!G) return;
        var cam = G.camera(), t = G.controls().target;
        var dx = cam.position.x - t.x, dz = cam.position.z - t.z, a = 0.005;
        G.cameraPosition({ x: t.x + dx * Math.cos(a) - dz * Math.sin(a), y: cam.position.y, z: t.z + dx * Math.sin(a) + dz * Math.cos(a) });
      }, 30);
    }
    syncBar();
  }
  function zoomBy(f) {
    if (!G) return;
    if (st.dim === '3d') {
      var cam = G.camera(), t = G.controls().target;
      G.cameraPosition({ x: t.x + (cam.position.x - t.x) * f, y: t.y + (cam.position.y - t.y) * f, z: t.z + (cam.position.z - t.z) * f }, undefined, 250);
    } else G.zoom(G.zoom() / f, 250);
  }

  $('g-view').onclick = function (ev) {
    var b = ev.target.closest('button'); if (!b || b.dataset.view === st.view) return;
    savePos();
    st.view = b.dataset.view;
    if (st.layout === 'filiera' && st.view !== 'officina') st.layout = 'libera';
    if (st.layout === 'dintorni') st.layout = 'libera';
    destroy(); shown = { nodes: [], links: [], byId: {}, adj: {} }; clearSide();
    savePrefs(); syncBar(); request();
  };
  $('g-dim').onclick = function (ev) { var b = ev.target.closest('button'); if (!b || b.dataset.dim === st.dim) return; savePos(); st.dim = b.dataset.dim; savePrefs(); syncBar(); build(); };
  $('g-layout').onclick = function (ev) { var b = ev.target.closest('button'); if (!b || b.disabled || b.dataset.layout === st.layout) return; savePos(); setLayout(b.dataset.layout); };
  $('g-in').onclick = function () { zoomBy(0.72); };
  $('g-out').onclick = function () { zoomBy(1.4); };
  $('g-fit').onclick = function () { if (G) G.zoomToFit(600, 70); };
  $('g-rot').onclick = function () { setRotate(!st.rotate); };
  $('g-lab').onclick = function () { st.labels = !st.labels; savePrefs(); syncBar(); pickLabels(); };
  $('g-refresh').onclick = request;
  $('g-thr').oninput = function () { st.minTerms = 3 + Math.round(Number(this.value) / 100 * 9); savePrefs(); summary(); clearTimeout(this._t); this._t = setTimeout(build, 180); };
  $('g-depth').oninput = function () { st.depth = Number(this.value); build(); };
  $('g-q').addEventListener('input', function () {
    var q = Core.normalize(this.value.trim());
    st.match = null;
    if (q.length >= 2) { st.match = {}; shown.nodes.forEach(function (n) { if (Core.normalize(n.label).indexOf(q) !== -1) st.match[n.id] = 1; }); }
    repaint();
  });
  $('g-q').addEventListener('keydown', function (ev) {
    if (ev.key !== 'Enter' || !st.match) return;
    var hits = shown.nodes.filter(function (n) { return st.match[n.id]; }).sort(function (a, b) { return b.val - a.val; });
    if (hits[0]) select(hits[0].id, true);
  });

  window.addEventListener('resize', function () { if (G) { var h = $('g-canvas'); G.width(h.clientWidth).height(h.clientHeight); } });
  window.addEventListener('beforeunload', savePos);
  window.addEventListener('storage', function (ev) {
    if (ev.key !== 'socius.theme') return;
    if (ev.newValue === 'light' || ev.newValue === 'dark') document.documentElement.setAttribute('data-theme', ev.newValue); else document.documentElement.removeAttribute('data-theme');
    readColors();
    if (G) { G.backgroundColor(colors['--desk']); repaint(); summary(); }
  });

  // ------------------------------------------------------------------ avvio
  readColors();
  $('g-thr').value = Math.round((st.minTerms - 3) / 9 * 100);
  syncBar(); summary();
  requestAnimationFrame(frame);
  // torna alla finestra principale: quella che ha aperto il grafo, oppure una nuova se è stata chiusa
  $('g-home').onclick = function () {
    try { if (window.opener && !window.opener.closed) { window.opener.focus(); window.open('', 'socius-main'); return; } } catch (e) { /* finestra non raggiungibile */ }
    window.open('index.html', 'socius-main');
  };
  if (!chan) msg('Questo browser non consente alle due finestre di parlarsi: usa Edge o Chrome.');
  else request();

  window.SociusGrafo = { state: st, get graph() { return G; }, get shown() { return shown; }, select: select, selectLink: selectLink };
})();
