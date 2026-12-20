/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — Mappe: mappe di idee, di concetti e di argomenti. Si costruiscono con il mouse (i «+» sul nodo,
   la barretta, il menu del tasto destro) o da tastiera; hanno la scaletta gemella, quattro disposizioni,
   etichette, segni, forme, sticker, riquadri e riepiloghi; i nodi si ancorano alle fonti.
   Ogni mappa è un file .canvas: nel vault di Obsidian, in una cartella qualsiasi, oppure nel browser.
   Importazione, esportazione, presentazione e mappa dal testo stanno in mappe-piu.js. */
(function () {
  'use strict';

  var S = window.Socius, Core = window.SociusCore, M = window.SociusMappe, V = window.SociusVault, Model = window.SociusModel;
  if (!S || !M || !V || !document.getElementById('view-mappe')) return;
  var $ = function (id) { return document.getElementById(id); };
  var el = S.el;
  var NS = 'http://www.w3.org/2000/svg';

  var KIND = { idee: 'Idee', concetti: 'Concetti', argomento: 'Argomento' };
  var MARKS = {
    p1: { g: '1', c: 'rubric', t: 'Priorità alta' }, p2: { g: '2', c: 'warn', t: 'Priorità media' }, p3: { g: '3', c: 'lapis', t: 'Priorità bassa' },
    stella: { g: '★', c: 'warn', t: 'Importante' }, bandiera: { g: '⚑', c: 'rubric', t: 'Da riprendere' }, dubbio: { g: '?', c: 'warn', t: 'Dubbio' },
    idea: { g: '✦', c: 'lapis', t: 'Idea' }, attenzione: { g: '!', c: 'rubric', t: 'Attenzione' }, ok: { g: '✓', c: 'ok', t: 'Va bene' },
    no: { g: '✕', c: 'ko', t: 'Da scartare' }, verificare: { g: '≟', c: 'warn', t: 'Da verificare' }, citare: { g: '❝', c: 'lapis', t: 'Da citare' }
  };
  var STICKERS = ['💡', '🧭', '📌', '🔑', '🎯', '⚖️', '🧩', '🔍', '📚', '📖', '✍️', '📝', '🗂️', '📎', '🧠', '💬', '❓', '❗', '⚠️', '✅', '❌', '⭐', '🔥', '🌱', '🌳', '🌊', '⛰️', '☀️', '🌙', '⏳',
    '📅', '🏛️', '🏗️', '⚙️', '🤖', '🧪', '🔬', '🌍', '🕊️', '🤝', '👥', '🧑‍🏫', '🎓', '🎤', '🎧', '📣', '📈', '📉', '💶', '🚧', '🚀', '🏁', '♻️', '🔗', '🧵', '🪞', '🕯️', '🗝️'];
  var NCOL = 8;
  var THEMES = { carta: 'Carta: un solo inchiostro', rami: 'Un colore per ramo', pieno: 'Rami a tinta piena' };

  var cur = null;          // { file, map, undo, redo, sel, zoom, px, py, focus, find, filterTag }
  var files = [];
  var saveTimer = null, editing = null, linking = null, lay = null, fitted = false, zot = undefined;
  var clip = null, presenting = false;
  var prefs = loadPrefs();

  function loadPrefs() {
    var p = {};
    try { p = JSON.parse(localStorage.getItem('socius.mappe') || '{}') || {}; } catch (e) { p = {}; }
    return { mini: p.mini !== false, live: p.live !== false, nosup: !!p.nosup, coach: p.coach !== false, libero: p.libero !== false };
  }
  function savePrefs() { try { localStorage.setItem('socius.mappe', JSON.stringify(prefs)); } catch (e) { /* non conservate */ } }
  function msg(cls, text) { var m = $('m-msg'); m.className = 'progress ' + (cls || ''); m.textContent = text || ''; }
  function ownDocs() { return S.state.docs.filter(function (d) { return d.path.indexOf('Socius/') !== 0; }); }
  function shortText(t, n) { t = String(t).replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '') + '…' : t; }

  // ------------------------------------------------------------------ dove stanno le mappe
  /* Tre posti possibili: Socius/mappe nel vault di Obsidian, una cartella qualsiasi, l'archivio del browser. */
  var store = { kind: '', dir: null, pending: false, label: '' };
  function where() { try { return localStorage.getItem('socius.mappe.dove') || ''; } catch (e) { return ''; } }
  function setWhere(k) { try { localStorage.setItem('socius.mappe.dove', k); } catch (e) { /* non conservato */ } }

  async function storeInit() {
    var pref = where();
    await V.load();
    store = { kind: '', dir: null, pending: false, label: '' };
    if (pref === 'browser') { store.kind = 'browser'; store.label = 'nel browser'; return; }
    if (pref === 'cartella') {
      var h = null;
      try { h = await S.kvGet('mappe-cartella'); } catch (e) { h = null; }
      if (h) {
        store.kind = 'cartella'; store.dir = h; store.label = 'nella cartella «' + h.name + '»';
        var p = 'prompt';
        try { p = await h.queryPermission({ mode: 'readwrite' }); } catch (e) { p = 'prompt'; }
        store.pending = p !== 'granted';
        return;
      }
    }
    if (V.name) { store.kind = 'vault'; store.pending = !V.ready; store.label = 'nel vault «' + V.name + '»'; }
  }
  async function storeDir() { return store.kind === 'vault' ? V.dir('mappe', true) : store.dir; }
  async function storeList() {
    if (store.kind === 'browser') {
      var all = (await S.kvGet('mappe-browser')) || {};
      return Object.keys(all).map(function (k) { return { name: k, text: all[k].text, mtime: all[k].mtime }; });
    }
    return V.listFiles(await storeDir(), /\.canvas$/i);
  }
  async function storeWrite(name, text) {
    if (store.kind === 'browser') { var all = (await S.kvGet('mappe-browser')) || {}; all[name] = { text: text, mtime: Date.now() }; await S.kvSet('mappe-browser', all); return; }
    await V.writeNote(await storeDir(), name, text);
  }
  async function storeExists(name) {
    if (store.kind === 'browser') { var all = (await S.kvGet('mappe-browser')) || {}; return !!all[name]; }
    return V.exists(await storeDir(), name);
  }

  function setupCard() {
    var box = $('m-setup');
    box.textContent = '';
    if (store.kind && !store.pending) { box.hidden = true; return false; }
    box.hidden = false;
    if (store.kind === 'vault' && store.pending) { V.setupCard(box, '', show); return true; }
    if (store.kind === 'cartella' && store.pending) {
      box.appendChild(el('p', null, 'Le mappe stanno nella cartella «' + store.dir.name + '». Il browser chiede di riconfermare l\'accesso.'));
      var rb = el('button', null, 'Riconferma l\'accesso');
      rb.onclick = async function () { try { await store.dir.requestPermission({ mode: 'readwrite' }); } catch (e) { /* negato */ } show(); };
      box.appendChild(rb);
      return true;
    }
    box.appendChild(el('h2', null, 'Dove tenere le mappe'));
    box.appendChild(el('p', 'meta', 'Ogni mappa è un file .canvas, un formato aperto che anche Obsidian sa leggere. Scegli dove salvarle: si può cambiare in seguito dal menu «Vista».'));
    var acts = el('div', 'actions');
    if (S.canPick) {
      var b1 = el('button', null, 'Nel vault di Obsidian');
      b1.title = 'Nella cartella Socius/mappe del vault: le mappe stanno accanto a riflessioni e pezzi';
      b1.onclick = async function () { if (V.name || await V.choose()) { setWhere('vault'); show(); } };
      var b2 = el('button', 'ghost', 'In una cartella qualsiasi');
      b2.onclick = async function () {
        try { var h = await window.showDirectoryPicker({ mode: 'readwrite' }); await S.kvSet('mappe-cartella', h); setWhere('cartella'); show(); }
        catch (e) { if (e && e.name !== 'AbortError') msg('ko', 'Cartella non scelta: ' + S.errText(e)); }
      };
      acts.appendChild(b1); acts.appendChild(b2);
    }
    var b3 = el('button', 'ghost', 'Nel browser');
    b3.title = 'Senza cartelle: le mappe restano nell\'archivio di questo browser e si portano fuori con «Esporta»';
    b3.onclick = function () { setWhere('browser'); show(); };
    acts.appendChild(b3);
    box.appendChild(acts);
    return true;
  }

  // ------------------------------------------------------------------ file
  async function refreshList(keep) {
    try { files = await storeList(); } catch (e) { files = []; }
    files.sort(function (a, b) { return b.mtime - a.mtime; });
    var sel = $('m-file');
    sel.textContent = '';
    if (!files.length) sel.appendChild(new Option('— nessuna mappa —', ''));
    files.forEach(function (f) { sel.appendChild(new Option(f.name.replace(/\.canvas$/i, ''), f.name)); });
    if (keep) sel.value = keep;
  }

  function openMap(file, map) {
    cur = { file: file, map: map, undo: [], redo: [], sel: map.root.id, zoom: 1, px: 40, py: 40, focus: null, find: '', filterTag: null };
    fitted = false; editing = null; linking = null; sizeCache = {}; liveCache = {};
    try { localStorage.setItem('socius.mappa', file); } catch (e) { /* non conservata */ }
    $('m-file').value = file;
    closeFind(true);
    render();
    requestAnimationFrame(function () { fit(); $('m-stage').focus(); });
  }

  async function openFile(name) {
    var f = files.filter(function (x) { return x.name === name; })[0];
    if (!f) return;
    try { openMap(name, M.fromCanvas(JSON.parse(f.text), name.replace(/\.canvas$/i, ''))); msg('', ''); }
    catch (e) { msg('ko', 'La mappa «' + name + '» non è leggibile: ' + S.errText(e)); }
  }

  async function createMap(title, kind, ready) {
    var base = V.safeName(String(title).replace(/…/g, '')) || 'Mappa', name = base + '.canvas', k = 2;
    while (await storeExists(name)) { name = base + ' ' + k + '.canvas'; k++; }
    var map = ready || M.newMap(title, kind);
    cur = { file: name, map: map, undo: [], redo: [], sel: map.root.id, zoom: 1, px: 40, py: 40, focus: null, find: '', filterTag: null };
    sizeCache = {};
    await save();
    await refreshList(name);
    openMap(name, map);
    return name;
  }

  async function save() {
    if (!cur) return;
    var c = cur;
    try {
      var full = M.layout(c.map, measure, { all: true });
      await storeWrite(c.file, JSON.stringify(M.toCanvas(c.map, full.pos), null, '\t'));
    } catch (e) { msg('ko', 'Mappa non salvata: ' + S.errText(e)); }
  }
  function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(save, 700); }

  // ------------------------------------------------------------------ modifiche, annulla e ripeti
  function snapshot() { return { map: M.clone(cur.map), sel: cur.sel }; }
  function change(fn) {
    if (!cur) return;
    cur.undo.push(snapshot());
    if (cur.undo.length > 120) cur.undo.shift();
    cur.redo = [];
    var r = fn(cur.map);
    render();
    scheduleSave();
    return r;
  }
  function undo() { if (!cur || !cur.undo.length) return; cur.redo.push(snapshot()); var s = cur.undo.pop(); cur.map = s.map; cur.sel = s.sel; render(); scheduleSave(); }
  function redo() { if (!cur || !cur.redo.length) return; cur.undo.push(snapshot()); var s = cur.redo.pop(); cur.map = s.map; cur.sel = s.sel; render(); scheduleSave(); }
  function node(id) { var f = M.find(cur.map, id); return f ? f.node : null; }
  function edit(id, fn) { return change(function (m) { var f = M.find(m, id); if (f) fn(f.node, f, m); }); }

  // ------------------------------------------------------------------ che cosa si vede
  function scope() { var f = cur.focus ? M.find(cur.map, cur.focus) : null; if (!f) cur.focus = null; return f ? f.node : cur.map.root; }
  function visibleNodes() {
    var out = [];
    (function rec(n, parent, depth) {
      out.push({ node: n, parent: parent, depth: depth });
      if (!n.collapsed || depth === 0) n.children.forEach(function (c) { rec(c, n, depth + 1); });
    })(scope(), null, 0);
    return out;
  }
  /* Il colore di un nodo: il suo, altrimenti quello dell'antenato più vicino, altrimenti quello del ramo secondo il tema. */
  function colorMap() {
    var out = {}, theme = cur.map.theme || 'carta';
    (function rec(n, inherited, depth, index) {
      var c = n.color != null ? n.color : inherited;
      if (c == null && depth === 1 && theme !== 'carta') c = index % NCOL;
      if (c != null && depth > 0) out[n.id] = c;
      n.children.forEach(function (k, i) { rec(k, depth === 0 ? null : c, depth + 1, i); });
    })(cur.map.root, null, 0, 0);
    return out;
  }
  function supportsOf(n) { return (n.ref ? 1 : 0) + n.children.filter(function (c) { return c.ref && !c.proposed; }).length; }
  function tagOf(id) { return (cur.map.tags || []).filter(function (t) { return t.id === id; })[0] || null; }

  // ------------------------------------------------------------------ disegno di un nodo
  function nodeEl(n, depth, color) {
    var isRoot = n.id === cur.map.root.id;
    var theme = cur.map.theme || 'carta';
    var cls = 'mnode' + (isRoot ? ' root' : depth === 0 ? ' froot' : '') + (n.role ? ' role-' + n.role : '') + (n.proposed ? ' proposed' : '') + (n.ref ? ' has-ref' : '') +
      (n.shape ? ' shape-' + n.shape : '') + (color != null ? ' tinted' + (theme === 'pieno' || n.shape === 'rombo' || n.shape === 'esagono' || n.shape === 'nota' ? ' filled' : '') : '');
    var d = el('div', cls);
    d.dataset.id = n.id;
    if (color != null) d.style.setProperty('--c', 'var(--b' + color + ')');
    if (n.image && n.image.data) {
      var img = document.createElement('img'); img.className = 'mimg'; img.src = n.image.data; img.alt = '';
      img.width = Math.min(220, n.image.w || 220); img.height = Math.round((n.image.h || 140) * (img.width / (n.image.w || 220)));
      img.draggable = false;
      d.appendChild(img);
    }
    var row = el('div', 'mrow');
    if (n.sticker) row.appendChild(el('span', 'msticker', n.sticker));
    var main = el('div', 'mmain');
    if (n.role && (n.role !== 'tesi' || (isRoot && cur.map.kind === 'argomento'))) main.appendChild(el('div', 'mrole', M.ROLE[n.role]));
    var line = el('div', 'mline');
    if (n.task) {
      var tk = el('button', 'mtask' + (n.task === 'done' ? ' done' : ''), n.task === 'done' ? '✓' : '');
      tk.title = n.task === 'done' ? 'Fatto: premi per riaprire' : 'Da fare: premi quando è fatto';
      tk.onclick = function (ev) { ev.stopPropagation(); edit(n.id, function (x) { x.task = x.task === 'done' ? 'todo' : 'done'; }); };
      line.appendChild(tk);
    }
    (n.marks || []).forEach(function (k) { var mk = MARKS[k]; if (!mk) return; var b = el('span', 'mmark c-' + mk.c, mk.g); b.title = mk.t; line.appendChild(b); });
    line.appendChild(el('div', 'mtext' + (n.task === 'done' ? ' done' : ''), n.text));
    main.appendChild(line);
    if (n.tags && n.tags.length) {
      var tg = el('div', 'mtags');
      n.tags.forEach(function (id) { var t = tagOf(id); if (!t) return; var c = el('span', 'mtag', t.name); c.style.setProperty('--c', 'var(--b' + (t.color % NCOL) + ')'); tg.appendChild(c); });
      if (tg.children.length) main.appendChild(tg);
    }
    var sup = supportsOf(n);
    if (n.ref || n.note || (sup && !n.ref)) {
      var meta = el('div', 'mmeta');
      if (n.ref) { var r = el('button', 'mref', M.refLabel(n.ref)); r.title = 'Apri la fonte nel margine'; r.onclick = function (ev) { ev.stopPropagation(); openRef(n); }; meta.appendChild(r); }
      if (n.note) { var nt = el('span', 'mnote', 'nota'); nt.title = n.note; meta.appendChild(nt); }
      if (sup && !n.ref) { var sc = el('span', 'msup', sup === 1 ? '1 appoggio' : sup + ' appoggi'); sc.title = 'Rami di questo nodo ancorati a una fonte'; meta.appendChild(sc); }
      main.appendChild(meta);
    }
    row.appendChild(main);
    d.appendChild(row);
    if (n.proposed) {
      var pr = el('div', 'mprop');
      var ok = el('button', 'small', 'Accetta'), no = el('button', 'ghost small', 'Scarta');
      ok.onclick = function (ev) { ev.stopPropagation(); edit(n.id, function (x) { delete x.proposed; }); };
      no.onclick = function (ev) { ev.stopPropagation(); change(function (m) { var nx = M.remove(m, n.id); cur.sel = nx ? nx.id : m.root.id; }); };
      pr.appendChild(ok); pr.appendChild(no); d.appendChild(pr);
    }
    return d;
  }

  var meter = null, sizeCache = {};
  /* Misura di un nodo anche quando non è sullo schermo (serve per salvare i rami chiusi). */
  function measure(n) {
    var key = JSON.stringify([n.text, n.role, n.note ? 1 : 0, n.ref ? M.refLabel(n.ref) : '', n.proposed ? 1 : 0, n.id === cur.map.root.id, n.shape, n.sticker, n.task, n.marks, n.tags, n.image ? n.image.w + 'x' + n.image.h : '', supportsOf(n), (cur.map.tags || []).map(function (t) { return t.name; })]);
    if (sizeCache[key]) return sizeCache[key];
    if (!meter) { meter = el('div', 'mmeter'); $('m-nodes').parentNode.appendChild(meter); }
    var d = nodeEl(n, n.id === cur.map.root.id ? 0 : 1, null);
    meter.appendChild(d);
    var m = { w: d.offsetWidth, h: d.offsetHeight };
    meter.removeChild(d);
    sizeCache[key] = m;
    return m;
  }

  /* La linea che unisce un nodo al nodo da cui nasce, secondo la disposizione. Restituisce { d, mx, my }. */
  function edgeGeom(a, b) {
    var x1, y1, x2, y2, d;
    // un nodo spostato a mano si aggancia dal lato verso cui si trova davvero
    if (b.moved) {
      var side = b.x >= a.x + a.w - 6 ? 'r' : b.x + b.w <= a.x + 6 ? 'l' : b.y >= a.y + a.h ? 'd' : b.y + b.h <= a.y ? 'u' : 'r';
      if (side === 'u') { x1 = a.x + a.w / 2; y1 = a.y; x2 = b.x + b.w / 2; y2 = b.y + b.h; var mu = (y1 + y2) / 2; return { d: 'M' + x1 + ' ' + y1 + ' C' + x1 + ' ' + mu + ' ' + x2 + ' ' + mu + ' ' + x2 + ' ' + y2, mx: (x1 + x2) / 2, my: mu }; }
      b = { x: b.x, y: b.y, w: b.w, h: b.h, dir: side };
    }
    if (b.dir === 'l') { x1 = a.x; y1 = a.y + a.h / 2; x2 = b.x + b.w; y2 = b.y + b.h / 2; var m1 = (x1 + x2) / 2; d = 'M' + x1 + ' ' + y1 + ' C' + m1 + ' ' + y1 + ' ' + m1 + ' ' + y2 + ' ' + x2 + ' ' + y2; }
    else if (b.dir === 'd') { x1 = a.x + a.w / 2; y1 = a.y + a.h; x2 = b.x + b.w / 2; y2 = b.y; var m2 = (y1 + y2) / 2; d = 'M' + x1 + ' ' + y1 + ' C' + x1 + ' ' + m2 + ' ' + x2 + ' ' + m2 + ' ' + x2 + ' ' + y2; }
    else if (b.dir === 'time') { x1 = a.x + a.w; y1 = a.y + a.h / 2; x2 = b.x; y2 = b.y + b.h / 2; d = 'M' + x1 + ' ' + y1 + ' L' + x2 + ' ' + y2; }
    else if (b.dir === 'list') { x1 = a.x + 10; y1 = a.y + a.h; x2 = b.x; y2 = b.y + b.h / 2; d = 'M' + x1 + ' ' + y1 + ' V' + (y2 - 6) + ' Q' + x1 + ' ' + y2 + ' ' + (x1 + 6) + ' ' + y2 + ' H' + x2; return { d: d, mx: x1, my: (y1 + y2) / 2 }; }
    else { x1 = a.x + a.w; y1 = a.y + a.h / 2; x2 = b.x; y2 = b.y + b.h / 2; var m3 = (x1 + x2) / 2; d = 'M' + x1 + ' ' + y1 + ' C' + m3 + ' ' + y1 + ' ' + m3 + ' ' + y2 + ' ' + x2 + ' ' + y2; }
    return { d: d, mx: (x1 + x2) / 2, my: (y1 + y2) / 2 };
  }
  function crossGeom(a, b) {
    var ax = a.x + a.w / 2, ay = a.y + a.h / 2, bx = b.x + b.w / 2, by = b.y + b.h / 2;
    var x1, y1, x2, y2;
    if (Math.abs(by - ay) > Math.abs(bx - ax) * 0.6) { x1 = ax; x2 = bx; y1 = by > ay ? a.y + a.h : a.y; y2 = by > ay ? b.y : b.y + b.h; }
    else { y1 = ay; y2 = by; x1 = bx > ax ? a.x + a.w : a.x; x2 = bx > ax ? b.x : b.x + b.w; }
    var bend = Math.max(36, Math.hypot(x2 - x1, y2 - y1) / 4);
    var nx = -(y2 - y1), ny = x2 - x1, len = Math.hypot(nx, ny) || 1;
    var cx = (x1 + x2) / 2 + nx / len * bend, cy = (y1 + y2) / 2 + ny / len * bend;
    return { d: 'M' + x1 + ' ' + y1 + ' Q' + cx + ' ' + cy + ' ' + x2 + ' ' + y2, mx: (x1 + 2 * cx + x2) / 4, my: (y1 + 2 * cy + y2) / 4 };
  }

  // ------------------------------------------------------------------ disegno della mappa
  function render() {
    var empty = !cur;
    $('m-body').hidden = empty;
    $('m-tools').hidden = empty;
    $('m-empty').hidden = !empty;
    if (empty) return;
    var map = cur.map;
    if (!M.find(map, cur.sel)) cur.sel = map.root.id;
    var vis = visibleNodes();
    if (!vis.some(function (v) { return v.node.id === cur.sel; })) cur.sel = vis[0].node.id;
    var colors = colorMap();
    var box = $('m-nodes');
    box.textContent = '';
    var els = {}, sizes = {};
    vis.forEach(function (v) { var d = nodeEl(v.node, v.depth, colors[v.node.id]); d.style.visibility = 'hidden'; box.appendChild(d); els[v.node.id] = d; });
    vis.forEach(function (v) { var d = els[v.node.id]; sizes[v.node.id] = { w: d.offsetWidth, h: d.offsetHeight }; });
    lay = M.layout(map, function (n) { return sizes[n.id] || { w: 120, h: 40 }; }, { root: scope() });
    var hits = matchSet();
    var multi = cur.multi || (cur.multi = {});
    Object.keys(multi).forEach(function (id) { if (!els[id]) delete multi[id]; });
    if (Object.keys(multi).length) multi[cur.sel] = true;
    var group = Object.keys(multi).length > 1;
    vis.forEach(function (v) {
      var d = els[v.node.id], p = lay.pos[v.node.id], n = v.node;
      d.style.left = p.x + 'px'; d.style.top = p.y + 'px'; d.style.visibility = '';
      if (n.id === cur.sel) d.classList.add('sel');
      if (group && multi[n.id]) d.classList.add('msel');
      if (linking) d.classList.add('linkable');
      if (hits && !hits[n.id]) d.classList.add('dim');
      if (hits && hits[n.id] && cur.find) d.classList.add('hit');
      if (prefs.nosup && v.depth > 0 && !n.proposed && n.role !== 'appoggio' && !supportsOf(n)) d.classList.add('nosup');
      if (n.children.length && v.depth > 0) {
        var hidden = 0;
        if (n.collapsed) (function rec(x) { x.children.forEach(function (c) { hidden++; rec(c); }); })(n);
        var f = el('button', 'mfold f-' + p.dir, n.collapsed ? '+' + hidden : '−');
        f.title = n.collapsed ? 'Apri il ramo' : 'Chiudi il ramo';
        f.onclick = function (ev) { ev.stopPropagation(); cur.sel = n.id; edit(n.id, function (x) { x.collapsed = !x.collapsed; }); };
        d.appendChild(f);
      }
    });

    var svg = $('m-edges'), over = $('m-over');
    svg.textContent = ''; over.textContent = '';
    var bounds = lay.box ? { x1: lay.box.x1, y1: lay.box.y1, x2: lay.box.x2, y2: lay.box.y2 } : { x1: 0, y1: 0, x2: lay.width, y2: lay.height };
    function grow(x1, y1, x2, y2) { bounds.x1 = Math.min(bounds.x1, x1); bounds.y1 = Math.min(bounds.y1, y1); bounds.x2 = Math.max(bounds.x2, x2); bounds.y2 = Math.max(bounds.y2, y2); }
    function path(d, cls, color) { var p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('class', cls); if (color != null) p.style.setProperty('--c', 'var(--b' + color + ')'); svg.appendChild(p); return p; }
    function label(x, y, text, cls) { var t = document.createElementNS(NS, 'text'); t.setAttribute('x', x); t.setAttribute('y', y); t.setAttribute('class', cls); t.setAttribute('text-anchor', 'middle'); t.textContent = text; svg.appendChild(t); return t; }

    // riquadri attorno ai rami
    vis.forEach(function (v) {
      var n = v.node;
      if (!n.boundary || v.depth === 0) return;
      var b = M.bbox(n, lay.pos, true);
      if (!b) return;
      var r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', b.x1 - 10); r.setAttribute('y', b.y1 - 10); r.setAttribute('width', b.x2 - b.x1 + 20); r.setAttribute('height', b.y2 - b.y1 + 20); r.setAttribute('rx', 10);
      r.setAttribute('class', 'mbound' + (colors[n.id] != null ? ' tinted' : ''));
      if (colors[n.id] != null) r.style.setProperty('--c', 'var(--b' + colors[n.id] + ')');
      svg.appendChild(r);
      if (n.boundary.label) { var bt = label(b.x1 - 2, b.y1 - 15, n.boundary.label, 'mbound-label'); bt.setAttribute('text-anchor', 'start'); }
      grow(b.x1 - 12, b.y1 - 30, b.x2 + 12, b.y2 + 12);
    });
    // rami
    vis.forEach(function (v) {
      if (!v.parent) return;
      var n = v.node, b = lay.pos[n.id], a = lay.pos[b.from] || lay.pos[v.parent.id];
      var g = edgeGeom(a, b);
      path(g.d, 'medge' + (n.role ? ' role-' + n.role : '') + (n.proposed ? ' proposed' : '') + (colors[n.id] != null ? ' tinted' : '') + (hits && !hits[n.id] ? ' dim' : ''), colors[n.id]);
      var hit = path(g.d, 'mhit'); hit.dataset.edge = n.id;
      hit.appendChild(document.createElementNS(NS, 'title')).textContent = n.link ? 'Premi per cambiare il nome del legame' : 'Premi per dare un nome a questo legame';
      if (n.link) label(g.mx, g.my - 5, n.link, 'mlabel');
    });
    (map.cross || []).forEach(function (x) {
      var a = lay.pos[x.from], b = lay.pos[x.to];
      if (!a || !b) return;
      var g = crossGeom(a, b);
      var pth = path(g.d, 'mcross'); pth.setAttribute('marker-end', 'url(#m-arrow)');
      var hit = path(g.d, 'mhit'); hit.dataset.cross = x.id;
      hit.appendChild(document.createElementNS(NS, 'title')).textContent = 'Premi per dare un nome al legame; tasto destro per toglierlo';
      if (x.label) label(g.mx, g.my - 4, x.label, 'mlabel cross');
    });
    var defs = document.createElementNS(NS, 'defs');
    defs.innerHTML = '<marker id="m-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" class="marrow"/></marker>';
    svg.appendChild(defs);
    // riepiloghi: una graffa sul lato esterno dei rami, con il testo accanto
    vis.forEach(function (v) {
      var n = v.node;
      if (!n.summary || n.collapsed && v.depth > 0 || !n.children.length) return;
      var b = M.bbox(n, lay.pos, false);
      if (!b) return;
      var dir = (lay.pos[n.children[0].id] || {}).dir || 'r';
      var box2 = el('div', 'msum', n.summary);
      box2.dataset.sum = n.id; box2.title = 'Riepilogo del ramo: doppio clic per cambiarlo';
      over.appendChild(box2);
      var w = box2.offsetWidth, h = box2.offsetHeight, my = (b.y1 + b.y2) / 2, mxx = (b.x1 + b.x2) / 2;
      if (dir === 'd' || dir === 'list') {
        var y = b.y2 + 10;
        path('M' + b.x1 + ' ' + y + ' q0 9 9 9 H' + (mxx - 9) + ' q9 0 9 9 q0 -9 9 -9 H' + (b.x2 - 9) + ' q9 0 9 -9', 'msum-line');
        box2.style.left = (mxx - w / 2) + 'px'; box2.style.top = (y + 22) + 'px';
        grow(mxx - w / 2, b.y1, mxx + w / 2, y + 22 + h);
      } else if (dir === 'l') {
        var xl = b.x1 - 10;
        path('M' + xl + ' ' + b.y1 + ' q-9 0 -9 9 V' + (my - 9) + ' q0 9 -9 9 q9 0 9 9 V' + (b.y2 - 9) + ' q0 9 9 9', 'msum-line');
        box2.style.left = (xl - 24 - w) + 'px'; box2.style.top = (my - h / 2) + 'px';
        grow(xl - 24 - w, my - h / 2, b.x2, my + h / 2);
      } else {
        var xr = b.x2 + 10;
        path('M' + xr + ' ' + b.y1 + ' q9 0 9 9 V' + (my - 9) + ' q0 9 9 9 q-9 0 -9 9 V' + (b.y2 - 9) + ' q0 9 -9 9', 'msum-line');
        box2.style.left = (xr + 24) + 'px'; box2.style.top = (my - h / 2) + 'px';
        grow(b.x1, my - h / 2, xr + 24 + w, my + h / 2);
      }
    });
    lay.bounds = bounds;
    syncFloat();
    drawHandles();
    applyView();
    renderOutline();
    renderSide();
    renderCrumb();
    renderCoach();
    $('m-count').textContent = S.plural(M.count(map), 'nodo', 'nodi') + ' · ' + store.label;
    $('m-kind').value = map.kind;
    $('m-layout').value = map.layout || 'destra';
  }

  /* I «+» del nodo scelto e la maniglia per collegarlo a un altro. */
  function drawHandles() {
    var over = $('m-over');
    Array.prototype.forEach.call(over.querySelectorAll('.mhandle'), function (h) { h.remove(); });
    if (!cur || editing || presenting || linking || many()) return;
    var p = lay.pos[cur.sel];
    if (!p) return;
    var n = node(cur.sel), isTop = cur.sel === scope().id;
    var mode = lay.layout;
    function handle(cls, text, title, x, y, fn) {
      var b = el('button', 'mhandle ' + cls, text); b.type = 'button'; b.title = title;
      b.style.left = x + 'px'; b.style.top = y + 'px';
      if (fn) b.onclick = function (ev) { ev.stopPropagation(); fn(); };
      over.appendChild(b);
      return b;
    }
    var cy = p.y + p.h / 2 - 11, cx = p.x + p.w / 2 - 11;
    var gap = n.children.length && !isTop ? 26 : 10;
    // figlio: dalla parte in cui crescono i rami
    var kidDir = isTop ? (mode === 'basso' ? 'd' : 'r') : (p.dir === 'time' ? 'list' : p.dir);
    if (kidDir === 'd' || kidDir === 'list') handle('child', '+', 'Nuovo ramo figlio (Tab)', kidDir === 'list' ? p.x + 4 : cx, p.y + p.h + (kidDir === 'list' ? 6 : gap), newChild);
    else if (kidDir === 'l') handle('child', '+', 'Nuovo ramo figlio (Tab)', p.x - 22 - gap, cy, newChild);
    else handle('child', '+', 'Nuovo ramo figlio (Tab)', p.x + p.w + gap, cy, newChild);
    // fratello
    if (!isTop) {
      if (p.dir === 'd' || p.dir === 'time') handle('sib', '+', 'Nuovo ramo fratello (Invio)', p.x + p.w + 8, cy, newSibling);
      else handle('sib', '+', 'Nuovo ramo fratello (Invio)', cx + (kidDir === 'list' ? 30 : 0), p.y + p.h + 7, newSibling);
    }
    // collegamento: si trascina fino a un altro nodo
    var lk = handle('link', '', 'Trascina fino a un altro nodo per collegarli', p.x + p.w - 8, p.y - 15, null);
    lk.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 12c2-6 6-8 10-8"/><path d="M9 3.5h4.5V8"/></svg>';
    lk.addEventListener('pointerdown', startLinkDrag);
  }

  function startLinkDrag(ev) {
    ev.preventDefault(); ev.stopPropagation();
    var from = cur.sel, p = lay.pos[from];
    var svg = $('m-edges'), st = $('m-stage').getBoundingClientRect();
    var line = document.createElementNS(NS, 'path'); line.setAttribute('class', 'mcross rubber'); svg.appendChild(line);
    var target = null;
    function world(e) { return { x: (e.clientX - st.left - cur.px) / cur.zoom, y: (e.clientY - st.top - cur.py) / cur.zoom }; }
    function move(e) {
      var w = world(e);
      line.setAttribute('d', 'M' + (p.x + p.w / 2) + ' ' + (p.y + p.h / 2) + ' L' + w.x + ' ' + w.y);
      var under = document.elementFromPoint(e.clientX, e.clientY);
      var t = under && under.closest ? under.closest('.mnode') : null;
      if (target && target !== t) target.classList.remove('drop');
      target = t && t.dataset.id !== from ? t : null;
      if (target) target.classList.add('drop');
    }
    function up() {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      line.remove();
      if (!target) return;
      var to = target.dataset.id, id = 'x' + M.uid();
      change(function (m) { m.cross.push({ id: id, from: from, to: to, label: '' }); });
      editCross(id);
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  }

  // ------------------------------------------------------------------ vista: spostamento e ingrandimento
  function applyView() {
    $('m-world').style.transform = 'translate(' + cur.px + 'px,' + cur.py + 'px) scale(' + cur.zoom + ')';
    placeFloat();
    drawMini();
  }
  function fitTo(b, maxZoom) {
    var st = $('m-stage'), w = st.clientWidth, h = st.clientHeight;
    if (!w || !h) return false;
    var bw = Math.max(1, b.x2 - b.x1), bh = Math.max(1, b.y2 - b.y1);
    var z = Math.min(maxZoom || 1.15, Math.min((w - 90) / bw, (h - 110) / bh));
    cur.zoom = Math.max(0.2, z);
    cur.px = (w - bw * cur.zoom) / 2 - b.x1 * cur.zoom;
    cur.py = (h - bh * cur.zoom) / 2 - b.y1 * cur.zoom + 8;
    applyView();
    return true;
  }
  function fit() { if (!cur || !lay) return; if (fitTo(lay.bounds || { x1: 0, y1: 0, x2: lay.width, y2: lay.height })) fitted = true; }
  function zoomAt(f, cx, cy) {
    var st = $('m-stage').getBoundingClientRect();
    if (cx == null) { cx = st.width / 2; cy = st.height / 2; } else { cx -= st.left; cy -= st.top; }
    var z = Math.max(0.2, Math.min(2.5, cur.zoom * f));
    cur.px = cx - (cx - cur.px) * (z / cur.zoom);
    cur.py = cy - (cy - cur.py) * (z / cur.zoom);
    cur.zoom = z;
    applyView();
  }
  function reveal(id) {
    var p = lay && lay.pos[id];
    if (!p) return;
    var st = $('m-stage'), w = st.clientWidth, h = st.clientHeight, z = cur.zoom, pad = 46;
    var x1 = p.x * z + cur.px, y1 = p.y * z + cur.py, x2 = x1 + p.w * z, y2 = y1 + p.h * z;
    if (x1 < pad) cur.px += pad - x1; else if (x2 > w - pad) cur.px -= x2 - (w - pad);
    if (y1 < pad + 34) cur.py += pad + 34 - y1; else if (y2 > h - pad) cur.py -= y2 - (h - pad);
    applyView();
  }
  function select(id, focusStage) {
    if (!cur || !M.find(cur.map, id)) return;
    if (!lay || !lay.pos[id]) { openTo(id); return; }
    cur.sel = id;
    cur.multi = {};
    markSel();
    reveal(id);
    renderSide();
    if (focusStage) $('m-stage').focus();
  }
  // ------------------------------------------------------------------ scelta di più nodi
  function picked() {
    var ids = Object.keys(cur.multi || {}).filter(function (id) { return lay && lay.pos[id]; });
    if (ids.indexOf(cur.sel) === -1) ids = [cur.sel];
    return ids;
  }
  function many() { return !!cur && picked().length > 1; }
  /* Tra i nodi scelti, quelli che non stanno già dentro un altro nodo scelto: spostando o togliendo un ramo, i suoi nodi lo seguono. */
  function tops(ids) { return ids.filter(function (id) { return !ids.some(function (o) { return o !== id && M.isInside(cur.map, id, o); }); }); }
  function markSel() {
    var g = many(), multi = cur.multi || {};
    Array.prototype.forEach.call($('m-nodes').children, function (d) { d.classList.toggle('sel', d.dataset.id === cur.sel); d.classList.toggle('msel', g && !!multi[d.dataset.id]); });
    Array.prototype.forEach.call($('m-outline').querySelectorAll('.orow'), function (d) { d.classList.toggle('sel', d.dataset.id === cur.sel); });
    syncFloat();
    drawHandles();
  }
  function togglePick(id) {
    var multi = cur.multi || (cur.multi = {});
    if (!Object.keys(multi).length) multi[cur.sel] = true;
    if (multi[id]) {
      delete multi[id];
      var rest = Object.keys(multi);
      if (!rest.length) { multi[id] = true; }
      else if (cur.sel === id) cur.sel = rest[rest.length - 1];
    } else { multi[id] = true; cur.sel = id; }
    if (Object.keys(multi).length < 2) cur.multi = {};
    markSel(); renderSide();
    if (many()) msg('', picked().length + ' nodi scelti: trascinali insieme, oppure usa la barretta in alto per forma, colore, etichette e segni. Esc per lasciarli.');
  }
  function pickAll(ids) {
    cur.multi = {};
    if (ids.length > 1) ids.forEach(function (id) { cur.multi[id] = true; });
    if (ids.length && ids.indexOf(cur.sel) === -1) cur.sel = ids[0];
    markSel(); renderSide();
  }
  /* Una modifica che vale per il nodo indicato oppure, se fa parte di una scelta di più nodi, per tutti. */
  function editSel(id, fn) {
    var ids = many() && cur.multi[id] ? picked() : [id];
    return change(function (m) { ids.forEach(function (x) { var f = M.find(m, x); if (f) fn(f.node, f, m); }); });
  }
  function removePicked() {
    var ids = tops(picked()).filter(function (id) { return id !== cur.map.root.id; });
    if (!ids.length) return;
    change(function (m) { var nx = null; ids.forEach(function (id) { nx = M.remove(m, id) || nx; }); cur.multi = {}; cur.sel = nx && M.find(m, nx.id) ? nx.id : m.root.id; });
  }
  /* Sposta a mano: lo scarto si somma a quello che il nodo aveva già. */
  function nudge(ids, dx, dy) {
    change(function (m) { ids.forEach(function (id) { var f = M.find(m, id); if (!f || !f.parent) return; var o = f.node.off || { x: 0, y: 0 }; var x = Math.round((o.x || 0) + dx), y = Math.round((o.y || 0) + dy); if (x || y) f.node.off = { x: x, y: y }; else delete f.node.off; }); });
  }
  function align(how) {
    var ids = tops(picked()).filter(function (id) { return id !== scope().id; });
    if (ids.length < 2) return;
    var ps = ids.map(function (id) { return lay.pos[id]; });
    var t = how === 'left' ? Math.min.apply(null, ps.map(function (p) { return p.x; })) : how === 'top' ? Math.min.apply(null, ps.map(function (p) { return p.y; })) : how === 'center' ? ps.reduce(function (a, p) { return a + p.x + p.w / 2; }, 0) / ps.length : ps.reduce(function (a, p) { return a + p.y + p.h / 2; }, 0) / ps.length;
    change(function (m) {
      ids.forEach(function (id, i) {
        var f = M.find(m, id), p = ps[i], o = f.node.off || { x: 0, y: 0 };
        var dx = how === 'left' ? t - p.x : how === 'center' ? t - (p.x + p.w / 2) : 0, dy = how === 'top' ? t - p.y : how === 'middle' ? t - (p.y + p.h / 2) : 0;
        f.node.off = { x: Math.round((o.x || 0) + dx), y: Math.round((o.y || 0) + dy) };
      });
    });
  }
  function hasFree() { var any = false; M.walk(cur.map, function (n) { if (n.off) any = true; }); return any; }
  function tidy(ids) {
    change(function (m) {
      if (ids) ids.forEach(function (id) { var f = M.find(m, id); if (f) (function rec(n) { delete n.off; n.children.forEach(rec); })(f.node); });
      else M.walk(m, function (n) { delete n.off; });
    });
    msg('ok', ids ? 'Rimesso al posto che gli dà la disposizione.' : 'Mappa rimessa in ordine: ogni nodo è tornato al posto che gli dà la disposizione.');
  }
  function multiMenu() {
    var n = picked().length;
    return [
      { label: 'Allinea a sinistra', run: function () { align('left'); } },
      { label: 'Allinea al centro', run: function () { align('center'); } },
      { label: 'Allinea in alto', run: function () { align('top'); } },
      { label: 'Allinea a metà altezza', run: function () { align('middle'); } },
      { label: 'Rimetti al loro posto', run: function () { tidy(picked()); } },
      null,
      { label: 'Segna come da fare', run: function () { editSel(cur.sel, function (x) { x.task = 'todo'; }); } },
      { label: 'Chiudi i rami', run: function () { editSel(cur.sel, function (x) { if (x.children.length) x.collapsed = true; }); } },
      { label: 'Apri i rami', run: function () { editSel(cur.sel, function (x) { delete x.collapsed; }); } },
      null,
      { label: 'Lascia la scelta', key: 'Esc', run: function () { pickAll([]); } },
      { label: 'Elimina i ' + n + ' nodi', key: 'Canc', danger: true, run: removePicked }
    ];
  }

  /* Porta in vista un nodo nascosto da un ramo chiuso o dalla messa a fuoco. */
  function openTo(id) {
    var f = M.find(cur.map, id);
    if (!f) return;
    if (cur.focus && !M.isInside(cur.map, id, cur.focus)) cur.focus = null;
    var p = f.parent;
    while (p) { p.collapsed = false; var up = M.find(cur.map, p.id); p = up ? up.parent : null; }
    cur.sel = id;
    render(); reveal(id);
  }

  // ------------------------------------------------------------------ barretta del nodo scelto
  /* La barretta del nodo scelto sta ferma in alto, al centro della mappa: così non copre i nodi vicini. */
  function placeFloat() {
    var fl = $('m-float');
    fl.hidden = !cur || !lay || !!editing || presenting || !!linking || !lay.pos[cur.sel] || !$('m-find').hidden;
  }
  var floatMode = null;
  function syncFloat() { var mode = many() ? 'm' + picked().length : 'one'; if (mode !== floatMode) buildFloat(); }
  function buildFloat() {
    var fl = $('m-float');
    fl.textContent = '';
    var group = !!cur && many();
    floatMode = group ? 'm' + picked().length : 'one';
    if (group) fl.appendChild(el('span', 'mfloat-n', picked().length + ' nodi'));
    (group ? [
     ['Stile', 'Forma e colore, per tutti i nodi scelti', function (b) { popStyle(b); }],
     ['Etichette', 'Etichette per tutti i nodi scelti', function (b) { popTags(b); }],
     ['Segni', 'Segni, compito e sticker per tutti i nodi scelti', function (b) { popMarks(b); }],
     ['Allinea', 'Allinea i nodi scelti, rimettili al loro posto, chiudi o apri i rami', function (b) { popMenu(b, multiMenu()); }],
     ['Elimina', 'Elimina i nodi scelti con i loro rami (Canc)', function () { removePicked(); }]
    ] : [['Scrivi', 'Cambia il testo del nodo (F2 o doppio clic)', function () { startEdit(cur.sel); }],
     ['Stile', 'Forma e colore', function (b) { popStyle(b); }],
     ['Etichette', 'Etichette colorate, per raggruppare e filtrare', function (b) { popTags(b); }],
     ['Segni', 'Segni, compito, sticker', function (b) { popMarks(b); }],
     ['Nota', 'Un appunto più lungo, che non sta nel nodo', function (b) { popNote(b); }],
     ['Fonte', 'Ancora il nodo a un testo, a un\'opera, a una riflessione', function () { openPicker(); }],
     ['Altro', 'Immagine, riquadro, riepilogo, messa a fuoco, copia, elimina', function (b) { popMenu(b, nodeMenu(cur.sel)); }]
    ]).forEach(function (a) {
      var b = el('button', null, a[0]); b.type = 'button'; b.title = a[1];
      b.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); ev.preventDefault(); });      // il fuoco resta sulla mappa
      b.onclick = function (ev) { ev.stopPropagation(); a[2](b); };
      fl.appendChild(b);
    });
  }

  // ------------------------------------------------------------------ riquadri a comparsa e menu
  var popEl = null;
  function closePop() { if (popEl) { popEl.remove(); popEl = null; } }
  function pop(anchor, build, at) {
    closePop();
    var p = el('div', 'mpop');
    build(p);
    document.body.appendChild(p);
    var r = at || anchor.getBoundingClientRect();
    var w = p.offsetWidth, h = p.offsetHeight;
    var x = at ? at.x : r.left, y = at ? at.y : r.bottom + 6;
    if (x + w > window.innerWidth - 8) x = window.innerWidth - w - 8;
    if (y + h > window.innerHeight - 8) y = Math.max(8, (at ? at.y : r.top) - h - 6);
    p.style.left = Math.max(8, x) + 'px'; p.style.top = y + 'px';
    popEl = p;
    return p;
  }
  document.addEventListener('pointerdown', function (ev) { if (popEl && !popEl.contains(ev.target)) closePop(); }, true);
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && popEl) { ev.stopPropagation(); closePop(); $('m-stage').focus(); } }, true);

  function popMenu(anchor, items, at) {
    pop(anchor, function (p) {
      p.classList.add('menu');
      items.forEach(function (it) {
        if (!it) { p.appendChild(el('hr')); return; }
        var b = el('button', it.danger ? 'danger' : null);
        b.appendChild(el('span', null, it.label));
        if (it.key) b.appendChild(el('kbd', null, it.key));
        b.disabled = !!it.off;
        b.onclick = function () { closePop(); it.run(); };
        p.appendChild(b);
      });
    }, at);
  }

  function askText(anchor, title, value, placeholder, done, at) {
    var p = pop(anchor, function (box) {
      box.classList.add('ask');
      box.appendChild(el('div', 'meta', title));
      var i = el('input'); i.type = 'text'; i.value = value || ''; i.placeholder = placeholder || ''; i.dataset.nomic = '';
      var row = el('div', 'actions');
      var ok = el('button', 'small', 'Va bene'), rm = el('button', 'ghost small', 'Togli');
      ok.onclick = function () { closePop(); done(i.value.trim()); };
      rm.onclick = function () { closePop(); done(null); };
      i.addEventListener('keydown', function (ev) { ev.stopPropagation(); if (ev.key === 'Enter') { ev.preventDefault(); ok.click(); } else if (ev.key === 'Escape') closePop(); });
      row.appendChild(ok); if (value) row.appendChild(rm);
      box.appendChild(i); box.appendChild(row);
    }, at);
    var inp = p.querySelector('input'); inp.focus(); inp.select();
  }

  function popStyle(anchor) {
    var id = cur.sel, n = node(id);
    pop(anchor, function (p) {
      p.appendChild(el('div', 'meta', 'Forma'));
      var g = el('div', 'mpop-grid shapes');
      Object.keys(M.SHAPES).forEach(function (k) {
        var b = el('button', 'shape-pick' + ((n.shape || 'rettangolo') === k ? ' on' : '')); b.title = M.SHAPES[k];
        b.appendChild(el('span', 'shape-demo shape-' + k));
        b.onclick = function () { closePop(); editSel(id, function (x) { if (k === 'rettangolo') delete x.shape; else x.shape = k; }); };
        g.appendChild(b);
      });
      p.appendChild(g);
      p.appendChild(el('div', 'meta', 'Colore del ramo'));
      var c = el('div', 'mpop-grid colors');
      for (var i = 0; i < NCOL; i++) (function (i) {
        var b = el('button', 'color-pick' + (n.color === i ? ' on' : '')); b.style.setProperty('--c', 'var(--b' + i + ')'); b.title = 'Colore ' + (i + 1);
        b.onclick = function () { closePop(); editSel(id, function (x) { x.color = i; }); };
        c.appendChild(b);
      })(i);
      var none = el('button', 'color-pick none' + (n.color == null ? ' on' : ''), '×'); none.title = 'Nessun colore proprio: segue il ramo o il tema';
      none.onclick = function () { closePop(); editSel(id, function (x) { delete x.color; }); };
      c.appendChild(none);
      p.appendChild(c);
      p.appendChild(el('div', 'meta', 'Il colore vale per il nodo e per i rami che ne nascono.'));
    });
  }

  function popTags(anchor) {
    var id = cur.sel;
    pop(anchor, function (p) {
      p.classList.add('tags');
      function build() {
        p.textContent = '';
        var n = node(id), tags = cur.map.tags || [];
        if (!tags.length) p.appendChild(el('div', 'meta', 'Un\'etichetta raggruppa nodi di rami diversi: «da verificare», «capitolo 2», «per la lezione».'));
        tags.forEach(function (t) {
          var row = el('label', 'tag-row');
          var cb = el('input'); cb.type = 'checkbox'; cb.checked = (n.tags || []).indexOf(t.id) !== -1;
          cb.onchange = function () { editSel(id, function (x) { var a = (x.tags || []).filter(function (y) { return y !== t.id; }); if (cb.checked) a.push(t.id); if (a.length) x.tags = a; else delete x.tags; }); };
          var chip = el('span', 'mtag', t.name); chip.style.setProperty('--c', 'var(--b' + (t.color % NCOL) + ')');
          var eye = el('button', 'ghost small' + (cur.filterTag === t.id ? ' on' : ''), cur.filterTag === t.id ? 'In luce' : 'Metti in luce');
          eye.type = 'button'; eye.title = 'Lascia in evidenza solo i nodi con questa etichetta';
          eye.onclick = function (ev) { ev.preventDefault(); cur.filterTag = cur.filterTag === t.id ? null : t.id; render(); build(); };
          var rm = el('button', 'ghost small', '×'); rm.type = 'button'; rm.title = 'Elimina l\'etichetta da tutta la mappa';
          rm.onclick = function (ev) { ev.preventDefault(); change(function (m) { m.tags = (m.tags || []).filter(function (y) { return y.id !== t.id; }); M.walk(m, function (x) { if (x.tags) { x.tags = x.tags.filter(function (y) { return y !== t.id; }); if (!x.tags.length) delete x.tags; } }); if (cur.filterTag === t.id) cur.filterTag = null; }); build(); };
          row.appendChild(cb); row.appendChild(chip); row.appendChild(eye); row.appendChild(rm);
          p.appendChild(row);
        });
        var add = el('div', 'tag-new');
        var i = el('input'); i.type = 'text'; i.placeholder = 'Nuova etichetta'; i.dataset.nomic = '';
        var ok = el('button', 'small', 'Aggiungi');
        function make() {
          var name = i.value.trim(); if (!name) return;
          change(function (m) {
            m.tags = m.tags || [];
            var t = m.tags.filter(function (y) { return y.name.toLowerCase() === name.toLowerCase(); })[0];
            if (!t) { t = { id: 't' + M.uid().slice(0, 6), name: name, color: m.tags.length % NCOL }; m.tags.push(t); }
            (many() && cur.multi[id] ? picked() : [id]).forEach(function (pid) { var x = M.find(m, pid).node; x.tags = (x.tags || []).filter(function (y) { return y !== t.id; }).concat([t.id]); });
          });
          build(); p.querySelector('.tag-new input').focus();
        }
        i.addEventListener('keydown', function (ev) { ev.stopPropagation(); if (ev.key === 'Enter') { ev.preventDefault(); make(); } else if (ev.key === 'Escape') closePop(); });
        ok.onclick = make;
        add.appendChild(i); add.appendChild(ok); p.appendChild(add);
      }
      build();
    });
  }

  function popMarks(anchor) {
    var id = cur.sel;
    pop(anchor, function (p) {
      function build() {
        p.textContent = '';
        var n = node(id);
        p.appendChild(el('div', 'meta', 'Segni'));
        var g = el('div', 'mpop-grid marks');
        Object.keys(MARKS).forEach(function (k) {
          var mk = MARKS[k], on = (n.marks || []).indexOf(k) !== -1;
          var b = el('button', 'mark-pick' + (on ? ' on' : '')); b.title = mk.t;
          b.appendChild(el('span', 'mmark c-' + mk.c, mk.g));
          b.onclick = function () { editSel(id, function (x) { var a = (x.marks || []).filter(function (y) { return y !== k; }); if (!on) a.push(k); if (a.length) x.marks = a; else delete x.marks; }); build(); };
          g.appendChild(b);
        });
        p.appendChild(g);
        p.appendChild(el('div', 'meta', 'Compito'));
        var seg = el('div', 'seg');
        [['', 'Nessuno'], ['todo', 'Da fare'], ['done', 'Fatto']].forEach(function (o) {
          var b = el('button', (n.task || '') === o[0] ? 'on' : '', o[1]);
          b.onclick = function () { editSel(id, function (x) { if (o[0]) x.task = o[0]; else delete x.task; }); build(); };
          seg.appendChild(b);
        });
        p.appendChild(seg);
        p.appendChild(el('div', 'meta', 'Sticker'));
        var s = el('div', 'mpop-grid stickers');
        STICKERS.forEach(function (e) {
          var b = el('button', 'sticker-pick' + (n.sticker === e ? ' on' : ''), e);
          b.onclick = function () { closePop(); editSel(id, function (x) { if (x.sticker === e) delete x.sticker; else x.sticker = e; }); };
          s.appendChild(b);
        });
        p.appendChild(s);
        if (n.sticker) { var rm = el('button', 'ghost small', 'Togli lo sticker'); rm.onclick = function () { closePop(); editSel(id, function (x) { delete x.sticker; }); }; p.appendChild(rm); }
      }
      build();
    });
  }

  function popNote(anchor) {
    var id = cur.sel, n = node(id);
    var p = pop(anchor, function (box) {
      box.classList.add('ask');
      box.appendChild(el('div', 'meta', 'Nota del nodo'));
      var ta = el('textarea'); ta.value = n.note || ''; ta.placeholder = 'Un appunto più lungo, che non sta nel nodo.';
      ta.addEventListener('keydown', function (ev) { ev.stopPropagation(); if (ev.key === 'Escape') closePop(); else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) ok.click(); });
      var row = el('div', 'actions');
      var ok = el('button', 'small', 'Va bene');
      ok.onclick = function () { var v = ta.value.trim(); closePop(); edit(id, function (x) { if (v) x.note = v; else delete x.note; }); };
      row.appendChild(ok); box.appendChild(ta); box.appendChild(row);
    });
    p.querySelector('textarea').focus();
  }

  function pickImage(id) {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = function () {
      var f = inp.files[0]; if (!f) return;
      var url = URL.createObjectURL(f), im = new Image();
      im.onload = function () {
        var max = 440, k = Math.min(1, max / Math.max(im.width, im.height));
        var c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        var data = c.toDataURL('image/jpeg', 0.8);
        edit(id, function (x) { x.image = { data: data, w: Math.round(c.width / 2), h: Math.round(c.height / 2) }; });
        msg('ok', 'Immagine aggiunta al nodo: è salvata dentro il file della mappa, rimpicciolita.');
      };
      im.onerror = function () { URL.revokeObjectURL(url); msg('ko', 'Questo file non è un\'immagine leggibile.'); };
      im.src = url;
    };
    inp.click();
  }

  function nodeMenu(id) {
    var f = M.find(cur.map, id), n = f.node, isRoot = !f.parent;
    var a = function () { return $('m-nodes').querySelector('.mnode[data-id="' + id + '"]') || $('m-stage'); };
    return [
      { label: 'Nuovo ramo figlio', key: 'Tab', run: function () { cur.sel = id; newChild(); } },
      { label: 'Nuovo ramo fratello', key: 'Invio', off: isRoot, run: function () { cur.sel = id; newSibling(); } },
      { label: 'Scrivi nel nodo', key: 'F2', run: function () { startEdit(id); } },
      null,
      { label: n.image ? 'Togli l\'immagine' : 'Immagine…', run: function () { if (n.image) edit(id, function (x) { delete x.image; }); else pickImage(id); } },
      { label: n.boundary ? 'Togli il riquadro' : 'Riquadro attorno al ramo', off: isRoot, run: function () { if (n.boundary) edit(id, function (x) { delete x.boundary; }); else { edit(id, function (x) { x.boundary = { label: '' }; }); askText(a(), 'Titolo del riquadro (facoltativo)', '', 'che cosa tiene insieme', function (v) { if (v) edit(id, function (x) { x.boundary = { label: v }; }); }); } } },
      { label: n.boundary ? 'Titolo del riquadro…' : null, run: function () { askText(a(), 'Titolo del riquadro', n.boundary.label, '', function (v) { edit(id, function (x) { x.boundary = { label: v || '' }; }); }); } },
      { label: n.summary ? 'Cambia il riepilogo…' : 'Riepilogo del ramo…', off: !n.children.length, run: function () { askText(a(), 'Riepilogo: che cosa dicono insieme i rami di questo nodo', n.summary || '', 'in una frase', function (v) { edit(id, function (x) { if (v) x.summary = v; else delete x.summary; }); }); } },
      { label: n.off ? 'Rimetti al suo posto' : null, run: function () { tidy([id]); } },
      { label: 'Collega a un altro nodo', run: function () { linking = id; msg('', 'Premi il nodo da collegare a «' + shortText(n.text, 40) + '». Esc per rinunciare.'); render(); $('m-stage').focus(); } },
      null,
      { label: cur.focus === id ? 'Torna a tutta la mappa' : 'Metti a fuoco questo ramo', off: isRoot && !cur.focus, run: function () { setFocus(cur.focus === id ? null : id); } },
      { label: n.collapsed ? 'Apri il ramo' : 'Chiudi il ramo', key: 'Spazio', off: !n.children.length, run: function () { edit(id, function (x) { x.collapsed = !x.collapsed; }); } },
      null,
      { label: 'Copia il ramo', key: 'Ctrl C', run: function () { copyBranch(id, false); } },
      { label: 'Taglia il ramo', key: 'Ctrl X', off: isRoot, run: function () { copyBranch(id, true); } },
      { label: 'Incolla qui', key: 'Ctrl V', run: function () { cur.sel = id; pasteBranch(); } },
      { label: 'Duplica', key: 'Ctrl D', off: isRoot, run: function () { duplicate(id); } },
      null,
      { label: 'Elimina il ramo', key: 'Canc', off: isRoot, danger: true, run: function () { change(function (m) { var nx = M.remove(m, id); cur.sel = nx ? nx.id : m.root.id; }); } }
    ].filter(function (x) { return x === null || x.label; });
  }
  function stageMenu() {
    var items = [
      { label: 'Nuovo ramo dal centro', run: function () { cur.sel = scope().id; newChild(); } },
      { label: 'Incolla', key: 'Ctrl V', run: pasteBranch },
      null,
      { label: 'Inquadra tutta la mappa', run: fit },
      { label: 'Scegli tutti i nodi', key: 'Ctrl A', run: function () { pickAll(Object.keys(lay.pos)); } },
      { label: 'Rimetti in ordine tutta la mappa', off: !hasFree(), run: function () { tidy(null); } }
    ];
    if (cur.focus) items.push({ label: 'Torna a tutta la mappa', run: function () { setFocus(null); } });
    items.push(null);
    Object.keys(M.LAYOUTS).forEach(function (k) { items.push({ label: 'Disposizione: ' + M.LAYOUTS[k].toLowerCase(), off: (cur.map.layout || 'destra') === k, run: function () { setLayout(k); } }); });
    return items;
  }

  // ------------------------------------------------------------------ copia, taglia, incolla, duplica
  function reid(n) { n.id = M.uid(); n.children.forEach(reid); return n; }
  function copyBranch(id, cut) {
    var f = M.find(cur.map, id); if (!f) return;
    clip = JSON.parse(JSON.stringify(f.node));
    var text = M.toMarkdown({ root: { text: f.node.text, note: f.node.note, children: f.node.children }, tags: cur.map.tags });
    try { navigator.clipboard.writeText(text); } catch (e) { /* resta la copia interna */ }
    if (cut && f.parent) change(function (m) { var nx = M.remove(m, id); cur.sel = nx ? nx.id : m.root.id; });
    msg('ok', cut ? 'Ramo tagliato: incollalo su un altro nodo.' : 'Ramo copiato; negli appunti c\'è anche come scaletta.');
  }
  async function pasteBranch() {
    var id = cur.sel, sys = '';
    try { sys = await navigator.clipboard.readText(); } catch (e) { sys = ''; }
    var mine = clip && (!sys || sys.indexOf(clip.text.replace(/\s+/g, ' ').trim().slice(0, 40)) !== -1);
    if (mine) {
      var copy = reid(JSON.parse(JSON.stringify(clip)));
      change(function (m) { var f = M.find(m, id); f.node.children.push(copy); f.node.collapsed = false; cur.sel = copy.id; });
      reveal(cur.sel); return;
    }
    if (!sys.trim()) { msg('warnt', 'Negli appunti non c\'è testo da incollare.'); return; }
    var got = M.fromOutlineText(sys, '\u0000');
    var items = got.root.text === '\u0000' ? got.root.children : [got.root];
    change(function (m) { var f = M.find(m, id); items.forEach(function (x) { f.node.children.push(x); }); f.node.collapsed = false; });
    msg('ok', S.plural(items.length, 'ramo incollato', 'rami incollati') + ' dalla scaletta negli appunti.');
  }
  function duplicate(id) {
    var f = M.find(cur.map, id); if (!f || !f.parent) return;
    var copy = reid(JSON.parse(JSON.stringify(f.node)));
    change(function (m) { var g = M.find(m, id); g.parent.children.splice(g.index + 1, 0, copy); cur.sel = copy.id; });
  }

  // ------------------------------------------------------------------ nomi dei legami, scritti sulla linea
  function inlineInput(x, y, value, placeholder, done) {
    var over = $('m-over');
    var i = el('input', 'medge-input'); i.type = 'text'; i.value = value || ''; i.placeholder = placeholder; i.dataset.nomic = '';
    i.style.left = x + 'px'; i.style.top = y + 'px';
    over.appendChild(i);
    var fin = false;
    function finish(ok) { if (fin) return; fin = true; var v = i.value.trim(); i.remove(); if (ok) done(v); $('m-stage').focus(); }
    i.addEventListener('keydown', function (ev) { ev.stopPropagation(); if (ev.key === 'Enter') { ev.preventDefault(); finish(true); } else if (ev.key === 'Escape') finish(false); });
    i.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
    i.addEventListener('blur', function () { finish(true); });
    i.focus(); i.select();
  }
  function editLink(id) {
    var n = node(id), b = lay.pos[id]; if (!n || !b) return;
    var f = M.find(cur.map, id), a = lay.pos[b.from] || lay.pos[f.parent.id];
    var g = edgeGeom(a, b);
    inlineInput(g.mx - 70, g.my - 16, n.link, 'presuppone, contraddice…', function (v) { if ((n.link || '') !== v) edit(id, function (x) { if (v) x.link = v; else delete x.link; }); });
  }
  function editCross(id) {
    var c = (cur.map.cross || []).filter(function (y) { return y.id === id; })[0]; if (!c) return;
    var a = lay.pos[c.from], b = lay.pos[c.to]; if (!a || !b) return;
    var g = crossGeom(a, b);
    inlineInput(g.mx - 70, g.my - 16, c.label, 'nome del legame', function (v) { if ((c.label || '') !== v) change(function (m) { m.cross.forEach(function (y) { if (y.id === id) y.label = v; }); }); });
  }

  // ------------------------------------------------------------------ scrittura del testo di un nodo
  function startEdit(id, first, isNew) {
    var d = $('m-nodes').querySelector('.mnode[data-id="' + id + '"]');
    if (!d) return;
    var t = d.querySelector('.mtext');
    var before = t.textContent;
    editing = id;
    d.classList.add('editing');
    placeFloat(); drawHandles();
    t.contentEditable = 'plaintext-only';
    if (t.contentEditable !== 'plaintext-only') t.contentEditable = 'true';
    if (first != null) t.textContent = first;
    t.focus();
    var r = document.createRange();
    r.selectNodeContents(t);
    if (first != null) r.collapse(false);
    var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    var done = false;
    function finish(commit, then) {
      if (done) return;
      done = true; editing = null;
      var text = t.innerText.replace(/\u00A0/g, ' ').trim();
      t.contentEditable = 'false';
      if (!commit) { if (isNew) dropNew(); else render(); $('m-stage').focus(); return; }
      if (!text && isNew) { dropNew(); $('m-stage').focus(); return; }
      if (text === before && !isNew) { render(); } else {
        var f = M.find(cur.map, id);
        if (f) { f.node.text = text || before; scheduleSave(); }
        render();
      }
      $('m-stage').focus();
      if (then) then();
    }
    function dropNew() { var nx = M.remove(cur.map, id); cur.undo.pop(); cur.sel = nx ? nx.id : cur.map.root.id; render(); scheduleSave(); }
    t.addEventListener('keydown', function (ev) {
      ev.stopPropagation();
      if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); finish(true); }
      else if (ev.key === 'Escape') { ev.preventDefault(); finish(false); }
      else if (ev.key === 'Tab') { ev.preventDefault(); finish(true, function () { newChild(); }); }
    });
    t.addEventListener('blur', function () { finish(true); });
  }
  function newChild() {
    var n = change(function (m) { var x = M.addChild(m, cur.sel, ''); cur.sel = x.id; return x; });
    if (n) { reveal(n.id); startEdit(n.id, null, true); }
  }
  function newSibling() {
    if (cur.sel === scope().id) return newChild();
    var n = change(function (m) { var x = M.addSibling(m, cur.sel, ''); cur.sel = x.id; return x; });
    if (n) { reveal(n.id); startEdit(n.id, null, true); }
  }

  // ------------------------------------------------------------------ tastiera sulla mappa
  /* Con le frecce ci si muove nello spazio: verso il nodo più vicino nella direzione premuta. */
  function neighbour(dir) {
    var p = lay.pos[cur.sel]; if (!p) return null;
    var cx = p.x + p.w / 2, cy = p.y + p.h / 2, best = null, bestScore = Infinity;
    Object.keys(lay.pos).forEach(function (id) {
      if (id === cur.sel) return;
      var q = lay.pos[id], dx = q.x + q.w / 2 - cx, dy = q.y + q.h / 2 - cy;
      var along = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
      var across = Math.abs(dir === 'left' || dir === 'right' ? dy : dx);
      if (along <= 4) return;
      var score = along + across * 2.4;
      if (score < bestScore) { bestScore = score; best = id; }
    });
    var n = node(cur.sel);
    if (!best && n.collapsed && n.children.length) { edit(cur.sel, function (x) { x.collapsed = false; }); return null; }
    return best;
  }

  $('m-stage').addEventListener('keydown', function (ev) {
    if (!cur || editing) return;
    if (ev.target !== $('m-stage')) return;
    var k = ev.key, mod = ev.ctrlKey || ev.metaKey, low = k.toLowerCase();
    if (presenting) return;
    if (linking && k === 'Escape') { linking = null; msg('', ''); render(); return; }
    if (k === 'Escape' && many()) { pickAll([]); msg('', ''); return; }
    if (k === 'Escape' && cur.focus) { setFocus(null); return; }
    if (mod && low === 'a') { ev.preventDefault(); pickAll(Object.keys(lay.pos)); msg('', picked().length + ' nodi scelti.'); return; }
    if (mod && k.indexOf('Arrow') === 0) {
      ev.preventDefault();
      var st0 = ev.shiftKey ? 48 : 12, d0 = k.slice(5).toLowerCase();
      var mv = tops(picked()).filter(function (x) { return x !== scope().id; });
      if (mv.length) nudge(mv, d0 === 'left' ? -st0 : d0 === 'right' ? st0 : 0, d0 === 'up' ? -st0 : d0 === 'down' ? st0 : 0);
      return;
    }
    if (mod && low === 'z') { ev.preventDefault(); if (ev.shiftKey) redo(); else undo(); return; }
    if (mod && low === 'y') { ev.preventDefault(); redo(); return; }
    if (mod && low === 'f') { ev.preventDefault(); openFind(); return; }
    if (mod && low === 'c') { ev.preventDefault(); copyBranch(cur.sel, false); return; }
    if (mod && low === 'x') { ev.preventDefault(); copyBranch(cur.sel, true); return; }
    if (mod && low === 'v') { ev.preventDefault(); pasteBranch(); return; }
    if (mod && low === 'd') { ev.preventDefault(); duplicate(cur.sel); return; }
    if (mod && k === 'Enter') { ev.preventDefault(); var n0 = node(cur.sel); if (n0.ref) openRef(n0); return; }
    if (mod) return;
    if (k === 'Tab') { ev.preventDefault(); newChild(); return; }
    if (k === 'Enter') { ev.preventDefault(); newSibling(); return; }
    if (k === 'F2') { ev.preventDefault(); startEdit(cur.sel); return; }
    if (k === 'ContextMenu') { ev.preventDefault(); var d0 = $('m-nodes').querySelector('.mnode.sel'); if (d0) popMenu(d0, nodeMenu(cur.sel)); return; }
    if (k === ' ') { ev.preventDefault(); if (node(cur.sel).children.length && cur.sel !== scope().id) edit(cur.sel, function (x) { x.collapsed = !x.collapsed; }); return; }
    if ((k === 'Delete' || k === 'Backspace') && many()) { ev.preventDefault(); removePicked(); return; }
    if (k === 'Delete' || k === 'Backspace') { ev.preventDefault(); if (cur.sel !== cur.map.root.id) change(function (m) { var nx = M.remove(m, cur.sel); cur.sel = nx ? nx.id : m.root.id; }); return; }
    if (k.indexOf('Arrow') === 0) {
      ev.preventDefault();
      var dir = k.slice(5).toLowerCase();
      if (ev.altKey) {
        var id = cur.sel;
        change(function (m) { if (dir === 'up') M.moveBy(m, id, -1); else if (dir === 'down') M.moveBy(m, id, 1); else if (dir === 'left') M.outdent(m, id); else M.indent(m, id); });
        reveal(id);
      } else { var nb = neighbour(dir); if (nb) select(nb); }
      return;
    }
    if (k.length === 1 && !ev.altKey) { ev.preventDefault(); startEdit(cur.sel, k); }
  });

  // ------------------------------------------------------------------ puntatore: scelta, trascinamento, spostamento della vista
  $('m-stage').addEventListener('pointerdown', function (ev) {
    if (!cur || editing || ev.button !== 0 || presenting) return;
    if (ev.target.closest('button, input, .map-find, .map-crumb, .map-coach, .map-play, .msum, canvas')) return;
    var edge = ev.target.closest && ev.target.closest('.mhit');
    if (edge) { ev.preventDefault(); if (edge.dataset.edge) editLink(edge.dataset.edge); else editCross(edge.dataset.cross); return; }
    var nd = ev.target.closest('.mnode');
    var sx = ev.clientX, sy = ev.clientY, moved = false, target = null;
    var st = $('m-stage');
    if (nd) {
      var id = nd.dataset.id;
      if (linking) {
        ev.preventDefault();
        if (id !== linking) { var from = linking, xid = 'x' + M.uid(); linking = null; msg('', ''); change(function (m) { m.cross.push({ id: xid, from: from, to: id, label: '' }); }); setTimeout(function () { editCross(xid); }, 40); }
        return;
      }
      // Ctrl o Maiusc: il nodo entra nella scelta o ne esce
      if (ev.ctrlKey || ev.metaKey || ev.shiftKey) { ev.preventDefault(); togglePick(id); st.focus(); return; }
      var group = many() && !!cur.multi[id];
      if (group) st.focus(); else select(id, true);
      var ids = tops(group ? picked() : [id]).filter(function (x) { return x !== scope().id; });
      if (!ids.length) return;
      // con il nodo si muovono i suoi rami
      var parts = [];
      ids.forEach(function (x) { (function rec(n) { var d = $('m-nodes').querySelector('.mnode[data-id="' + n.id + '"]'); if (d) parts.push(d); n.children.forEach(rec); })(node(x)); });
      var dx = 0, dy = 0;
      var move = function (e) {
        if (!moved && Math.hypot(e.clientX - sx, e.clientY - sy) < 7) return;
        if (!moved) { $('m-float').hidden = true; Array.prototype.forEach.call($('m-over').querySelectorAll('.mhandle'), function (h) { h.remove(); }); st.classList.add('dragging'); parts.forEach(function (d) { d.classList.add('dragging'); d.style.pointerEvents = 'none'; }); }
        moved = true;
        dx = (e.clientX - sx) / cur.zoom; dy = (e.clientY - sy) / cur.zoom;
        parts.forEach(function (d) { d.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; });
        var under = document.elementFromPoint(e.clientX, e.clientY);
        var t = under && under.closest ? under.closest('.mnode') : null;
        if (target && target !== t) target.classList.remove('drop');
        target = (t && !ids.some(function (x) { return M.isInside(cur.map, t.dataset.id, x); })) ? t : null;
        if (target) target.classList.add('drop');
      };
      var up = function () {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
        st.classList.remove('dragging');
        parts.forEach(function (d) { d.style.pointerEvents = ''; d.style.transform = ''; d.classList.remove('dragging'); });
        if (!moved) { if (group) select(id, true); return; }
        if (target) { var to = target.dataset.id; change(function (m) { ids.forEach(function (x) { var f = M.find(m, x); if (f) delete f.node.off; M.reparent(m, x, to); }); }); }
        else if (prefs.libero !== false) { nudge(ids, dx, dy); reveal(id); }
        else { render(); msg('', 'La disposizione è automatica: lascia il nodo sopra un altro per spostarlo sotto di lui, oppure attiva «Posizione libera» nel menu Vista.'); }
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
      return;
    }
    st.focus();
    // Maiusc sullo sfondo: un rettangolo che sceglie i nodi che tocca
    if (ev.shiftKey) {
      ev.preventDefault();
      var r0 = st.getBoundingClientRect();
      var wx = function (e) { return (e.clientX - r0.left - cur.px) / cur.zoom; }, wy = function (e) { return (e.clientY - r0.top - cur.py) / cur.zoom; };
      var ax = wx(ev), ay = wy(ev), box = el('div', 'mmarquee');
      $('m-over').appendChild(box);
      var rect = null;
      var drag = function (e) {
        var bx = wx(e), by = wy(e);
        rect = { x1: Math.min(ax, bx), y1: Math.min(ay, by), x2: Math.max(ax, bx), y2: Math.max(ay, by) };
        box.style.left = rect.x1 + 'px'; box.style.top = rect.y1 + 'px'; box.style.width = (rect.x2 - rect.x1) + 'px'; box.style.height = (rect.y2 - rect.y1) + 'px';
      };
      var drop = function () {
        window.removeEventListener('pointermove', drag); window.removeEventListener('pointerup', drop);
        box.remove();
        if (!rect) return;
        var got = Object.keys(lay.pos).filter(function (id) { var p = lay.pos[id]; return p.x < rect.x2 && p.x + p.w > rect.x1 && p.y < rect.y2 && p.y + p.h > rect.y1; });
        if (got.length) { pickAll(got); msg('', got.length > 1 ? got.length + ' nodi scelti.' : ''); }
      };
      window.addEventListener('pointermove', drag); window.addEventListener('pointerup', drop);
      return;
    }
    // sfondo: sposta la vista; un clic senza spostamento lascia la scelta di più nodi
    var px = cur.px, py = cur.py, panned = false;
    st.classList.add('panning');
    var pan = function (e) { if (Math.hypot(e.clientX - sx, e.clientY - sy) > 4) panned = true; cur.px = px + e.clientX - sx; cur.py = py + e.clientY - sy; applyView(); };
    var end = function () { st.classList.remove('panning'); window.removeEventListener('pointermove', pan); window.removeEventListener('pointerup', end); if (!panned && many()) { pickAll([]); msg('', ''); } };
    window.addEventListener('pointermove', pan); window.addEventListener('pointerup', end);
  });
  $('m-stage').addEventListener('dblclick', function (ev) {
    if (!cur || editing || presenting || ev.target.closest('button, input')) return;
    var sm = ev.target.closest('.msum');
    if (sm) { var sid = sm.dataset.sum; askText(sm, 'Riepilogo del ramo', node(sid).summary, '', function (v) { edit(sid, function (x) { if (v) x.summary = v; else delete x.summary; }); }); return; }
    var nd = ev.target.closest('.mnode');
    if (nd) startEdit(nd.dataset.id);
    else if (ev.target === $('m-stage') || ev.target === $('m-world') || ev.target.id === 'm-nodes') { cur.sel = scope().id; newChild(); }
  });
  $('m-stage').addEventListener('contextmenu', function (ev) {
    if (!cur || editing || presenting) return;
    ev.preventDefault();
    var at = { x: ev.clientX, y: ev.clientY };
    var hit = ev.target.closest && ev.target.closest('.mhit');
    if (hit && hit.dataset.cross) { var xid = hit.dataset.cross; popMenu(null, [{ label: 'Dai un nome al legame', run: function () { editCross(xid); } }, { label: 'Togli il legame', danger: true, run: function () { change(function (m) { m.cross = m.cross.filter(function (y) { return y.id !== xid; }); }); } }], at); return; }
    if (hit && hit.dataset.edge) { var eid = hit.dataset.edge; popMenu(null, [{ label: 'Dai un nome al legame', run: function () { editLink(eid); } }], at); return; }
    var nd = ev.target.closest('.mnode');
    if (nd && many() && cur.multi[nd.dataset.id]) popMenu(null, multiMenu(), at);
    else if (nd) { select(nd.dataset.id, true); popMenu(null, nodeMenu(nd.dataset.id), at); }
    else popMenu(null, stageMenu(), at);
  });
  $('m-stage').addEventListener('wheel', function (ev) {
    if (!cur) return;
    ev.preventDefault();
    if (ev.ctrlKey || ev.metaKey) zoomAt(Math.exp(-ev.deltaY * 0.0022), ev.clientX, ev.clientY);
    else { cur.px -= ev.deltaX; cur.py -= ev.deltaY; applyView(); }
  }, { passive: false });

  // ------------------------------------------------------------------ messa a fuoco, disposizione, tema
  function setFocus(id) { cur.focus = id && id !== cur.map.root.id ? id : null; if (cur.focus) cur.sel = cur.focus; fitted = false; render(); fit(); $('m-stage').focus(); }
  function setLayout(k) { change(function (m) { if (k === 'destra') delete m.layout; else m.layout = k; }); fit(); }
  function renderCrumb() {
    var c = $('m-crumb');
    c.textContent = '';
    c.hidden = !cur.focus;
    if (!cur.focus) return;
    var all = el('button', 'ghost small', '← Tutta la mappa'); all.onclick = function () { setFocus(null); };
    c.appendChild(all);
    var chain = [], f = M.find(cur.map, cur.focus);
    while (f && f.parent) { chain.unshift(f.node); f = M.find(cur.map, f.parent.id); }
    chain.forEach(function (n, i) {
      c.appendChild(el('span', 'meta', '›'));
      var b = el('button', 'ghost small' + (i === chain.length - 1 ? ' on' : ''), shortText(n.text, 26)); b.onclick = function () { setFocus(n.id); };
      c.appendChild(b);
    });
  }
  var coachForced = false;
  function renderCoach() {
    var c = $('m-coach');
    var show1 = !presenting && (coachForced || (prefs.coach && M.count(cur.map) <= 3));
    c.hidden = !show1;
    if (!show1 || c.children.length) return;
    c.appendChild(el('strong', null, 'Per cominciare'));
    [['Premi il «+» accanto al nodo scelto', 'oppure Tab: nasce un ramo figlio; Invio ne fa uno accanto.'],
     ['Scrivi e premi Invio', 'doppio clic su un nodo per cambiarne il testo.'],
     ['La barretta in alto', 'vale per il nodo scelto: forma, colore, etichette, segni, sticker, nota e fonte.'],
     ['Tasto destro', 'su un nodo o sullo sfondo: tutti gli altri comandi.']
    ].forEach(function (r) { var d = el('div'); d.appendChild(el('b', null, r[0] + ': ')); d.appendChild(document.createTextNode(r[1])); c.appendChild(d); });
    var x = el('button', 'ghost small', 'Ho capito'); x.onclick = function () { prefs.coach = false; coachForced = false; savePrefs(); c.hidden = true; $('m-stage').focus(); };
    c.appendChild(x);
  }

  // ------------------------------------------------------------------ cerca nella mappa, etichetta in luce
  function matchSet() {
    var q = Core.normalize(cur.find || '').trim(), tag = cur.filterTag;
    if (!q && !tag) return null;
    var out = {}, words = q.split(/\s+/).filter(Boolean);
    M.walk(cur.map, function (n) {
      var okTag = !tag || (n.tags || []).indexOf(tag) !== -1;
      var hay = words.length ? Core.normalize(n.text + ' ' + (n.note || '') + ' ' + (n.summary || '') + ' ' + (n.ref ? M.refLabel(n.ref) : '')) : '';
      if (okTag && words.every(function (w) { return hay.indexOf(w) !== -1; })) out[n.id] = 1;
    });
    return out;
  }
  function openFind() { $('m-find').hidden = false; placeFloat(); $('m-find-q').value = cur.find || ''; $('m-find-q').focus(); $('m-find-q').select(); }
  function closeFind(silent) { $('m-find').hidden = true; placeFloat(); if (cur && cur.find) { cur.find = ''; if (!silent) render(); } if (!silent) $('m-stage').focus(); }
  function findStep(dirn) {
    var hits = matchSet(); if (!hits) return;
    var order = []; M.walk(cur.map, function (n) { if (hits[n.id]) order.push(n.id); });
    $('m-find-n').textContent = order.length ? '' : 'nessuno';
    if (!order.length) return;
    var i = order.indexOf(cur.sel);
    var next = order[(i + dirn + order.length) % order.length];
    if (i === -1) next = order[0];
    select(next);
    $('m-find-n').textContent = (order.indexOf(next) + 1) + ' di ' + order.length;
  }
  $('m-find-q').addEventListener('input', function () { cur.find = this.value; render(); var h = matchSet(); var n = h ? Object.keys(h).length : 0; $('m-find-n').textContent = this.value.trim() ? (n ? n + (n === 1 ? ' nodo' : ' nodi') : 'nessuno') : ''; });
  $('m-find-q').addEventListener('keydown', function (ev) { ev.stopPropagation(); if (ev.key === 'Enter') { ev.preventDefault(); findStep(ev.shiftKey ? -1 : 1); } else if (ev.key === 'Escape') closeFind(); });
  $('m-find-x').onclick = function () { closeFind(); };

  // ------------------------------------------------------------------ mappa in miniatura
  function drawMini() {
    var c = $('m-mini');
    if (!cur || !lay || !prefs.mini || presenting) { c.hidden = true; return; }
    var st = $('m-stage'), b = lay.bounds || { x1: 0, y1: 0, x2: lay.width, y2: lay.height };
    var bw = b.x2 - b.x1, bh = b.y2 - b.y1;
    var inside = bw * cur.zoom + 60 < st.clientWidth && bh * cur.zoom + 60 < st.clientHeight && cur.px + b.x1 * cur.zoom > -20 && cur.py + b.y1 * cur.zoom > -20;
    c.hidden = inside;
    if (inside) return;
    var W = c.width, H = c.height, k = Math.min((W - 12) / bw, (H - 12) / bh);
    var ox = (W - bw * k) / 2 - b.x1 * k, oy = (H - bh * k) / 2 - b.y1 * k;
    var g = c.getContext('2d'), css = getComputedStyle(document.documentElement);
    g.clearRect(0, 0, W, H);
    g.fillStyle = css.getPropertyValue('--ink-2').trim() || '#666';
    Object.keys(lay.pos).forEach(function (id) { var p = lay.pos[id]; g.globalAlpha = id === cur.sel ? 1 : 0.5; g.fillRect(ox + p.x * k, oy + p.y * k, Math.max(2, p.w * k), Math.max(2, p.h * k)); });
    g.globalAlpha = 1;
    g.strokeStyle = css.getPropertyValue('--rubric').trim() || '#b00'; g.lineWidth = 1.5;
    g.strokeRect(ox + (-cur.px / cur.zoom) * k, oy + (-cur.py / cur.zoom) * k, st.clientWidth / cur.zoom * k, st.clientHeight / cur.zoom * k);
    c._k = k; c._ox = ox; c._oy = oy;
  }
  $('m-mini').addEventListener('pointerdown', function (ev) {
    var c = this, st = $('m-stage');
    function go(e) {
      var r = c.getBoundingClientRect();
      var wx = ((e.clientX - r.left) * (c.width / r.width) - c._ox) / c._k, wy = ((e.clientY - r.top) * (c.height / r.height) - c._oy) / c._k;
      cur.px = st.clientWidth / 2 - wx * cur.zoom; cur.py = st.clientHeight / 2 - wy * cur.zoom;
      applyView();
    }
    ev.stopPropagation(); go(ev);
    function up() { window.removeEventListener('pointermove', go); window.removeEventListener('pointerup', up); }
    window.addEventListener('pointermove', go); window.addEventListener('pointerup', up);
  });

  // ------------------------------------------------------------------ scaletta gemella
  function renderOutline() {
    var box = $('m-outline');
    if (box.hidden) return;
    var active = document.activeElement && document.activeElement.classList.contains('otext') ? document.activeElement.parentNode.dataset.id : null;
    box.textContent = '';
    var colors = colorMap();
    visibleNodes().forEach(function (v) {
      var n = v.node;
      var row = el('div', 'orow' + (n.id === cur.sel ? ' sel' : '') + (v.depth === 0 ? ' root' : '') + (n.proposed ? ' proposed' : ''));
      row.dataset.id = n.id;
      row.style.paddingLeft = (6 + v.depth * 18) + 'px';
      var dot = el('span', 'odot' + (n.role ? ' role-' + n.role : ''), n.children.length && v.depth > 0 ? (n.collapsed ? '▸' : '▾') : '•');
      if (colors[n.id] != null) dot.style.color = 'var(--b' + colors[n.id] + ')';
      row.appendChild(dot);
      if (n.task) row.appendChild(el('span', 'otask', n.task === 'done' ? '☑' : '☐'));
      if (n.sticker) row.appendChild(el('span', 'ostick', n.sticker));
      var t = el('div', 'otext' + (n.task === 'done' ? ' done' : ''), n.text);
      t.contentEditable = 'plaintext-only';
      if (t.contentEditable !== 'plaintext-only') t.contentEditable = 'true';
      t.spellcheck = false;
      row.appendChild(t);
      box.appendChild(row);
    });
    if (active) focusRow(active, true);
  }
  function focusRow(id, end) {
    var t = $('m-outline').querySelector('.orow[data-id="' + id + '"] .otext');
    if (!t) return;
    t.focus();
    var r = document.createRange(); r.selectNodeContents(t); r.collapse(!end);
    var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  var outlineSnap = false;
  $('m-outline').addEventListener('focusin', function (ev) { var row = ev.target.closest('.orow'); if (row) { outlineSnap = false; if (cur.sel !== row.dataset.id) { cur.sel = row.dataset.id; Array.prototype.forEach.call($('m-nodes').children, function (d) { d.classList.toggle('sel', d.dataset.id === cur.sel); }); Array.prototype.forEach.call($('m-outline').children, function (d) { d.classList.toggle('sel', d.dataset.id === cur.sel); }); drawHandles(); reveal(cur.sel); renderSide(); } } });
  $('m-outline').addEventListener('input', function (ev) {
    var row = ev.target.closest('.orow'); if (!row) return;
    var f = M.find(cur.map, row.dataset.id); if (!f) return;
    if (!outlineSnap) { cur.undo.push(snapshot()); cur.redo = []; outlineSnap = true; }
    f.node.text = ev.target.innerText.replace(/\n/g, ' ').replace(/\u00A0/g, ' ');
    clearTimeout(renderOutline._t);
    renderOutline._t = setTimeout(function () { var keep = $('m-outline').hidden; $('m-outline').hidden = true; render(); $('m-outline').hidden = keep; }, 250);
    scheduleSave();
  });
  $('m-outline').addEventListener('keydown', function (ev) {
    var row = ev.target.closest('.orow'); if (!row || !cur) return;
    var id = row.dataset.id, k = ev.key, mod = ev.ctrlKey || ev.metaKey;
    function structural(fn, focusId) { ev.preventDefault(); clearTimeout(renderOutline._t); var r = change(fn); focusRow(focusId || (r && r.id) || id, true); }
    if (mod && k.toLowerCase() === 'z') { ev.preventDefault(); if (ev.shiftKey) redo(); else undo(); focusRow(cur.sel, true); return; }
    if (k === 'Enter') { structural(function (m) { var x = id === scope().id ? M.addChild(m, id, '') : M.addSibling(m, id, ''); cur.sel = x.id; return x; }); return; }
    if (k === 'Tab') { structural(function (m) { if (ev.shiftKey) M.outdent(m, id); else M.indent(m, id); }, id); return; }
    if (ev.altKey && (k === 'ArrowUp' || k === 'ArrowDown')) { structural(function (m) { M.moveBy(m, id, k === 'ArrowUp' ? -1 : 1); }, id); return; }
    if (k === 'ArrowUp' || k === 'ArrowDown') {
      var rows = Array.prototype.slice.call($('m-outline').children), i = rows.indexOf(row), to = rows[i + (k === 'ArrowDown' ? 1 : -1)];
      if (to) { ev.preventDefault(); focusRow(to.dataset.id, true); }
      return;
    }
    if (k === 'Backspace' && !ev.target.innerText.trim() && id !== cur.map.root.id) {
      var rows2 = Array.prototype.slice.call($('m-outline').children), prev = rows2[rows2.indexOf(row) - 1];
      structural(function (m) { M.remove(m, id); cur.sel = prev ? prev.dataset.id : m.root.id; }, prev ? prev.dataset.id : cur.map.root.id);
    }
  });
  $('m-outline').addEventListener('click', function (ev) {
    if (!ev.target.classList.contains('odot')) return;
    var id = ev.target.parentNode.dataset.id;
    if (node(id).children.length) edit(id, function (x) { x.collapsed = !x.collapsed; });
  });

  // ------------------------------------------------------------------ fonti
  function openRef(n) {
    var r = n.ref;
    if (!r) return;
    if (r.type === 'doc') {
      var d = S.state.byKey.get(r.key);
      if (!d) { msg('warnt', 'La fonte «' + M.refLabel(r) + '» non è più tra i testi indicizzati.'); return; }
      var ok = r.pos != null && r.len && r.pos + r.len <= d.text.length;
      S.openReader(d, [], ok ? r.pos : 0, ok ? [{ pos: r.pos, len: r.len }] : []);
    } else S.showView(r.type === 'zib' ? 'zibaldone' : r.type === 'pezzo' ? 'officina' : 'schedario');
  }
  function addSource(parentId, text, ref, extra) {
    var props = Object.assign({ ref: ref }, extra || {});
    if (cur.map.kind === 'argomento' && !props.role) props.role = 'appoggio';
    return change(function (m) { var x = M.addChild(m, parentId, text, props); return x; });
  }

  var pickItems = [], pickSel = 0;
  async function openPicker() {
    if (!cur) return;
    var items = [];
    ownDocs().forEach(function (d) { var src = S.sourceById(d.sourceId); items.push({ label: d.name, hint: (src ? src.label : 'Testo'), ref: { type: 'doc', key: d.key, label: d.name }, t: d.mtime || 0 }); });
    if (zot === undefined) { try { zot = (await S.kvGet('zotero')) || null; } catch (e) { zot = null; } }
    if (zot) Object.keys(zot.works).forEach(function (k) { var w = zot.works[k]; if (w.type === 'attachment') return; var lab = (w.creators ? w.creators + ', ' : '') + w.title + (w.year ? ' (' + w.year + ')' : ''); items.push({ label: lab, hint: 'Zotero', ref: { type: 'work', key: k, label: lab }, t: 0 }); });
    if (V.ready) {
      try { (await V.listNotes(await V.dir('zibaldone', true))).forEach(function (n) { var m = /^\d{4}-\d{2}-\d{2} \d{4} (.*)\.md$/i.exec(n.name); items.push({ label: m ? m[1] : n.name, hint: 'Riflessione', ref: { type: 'zib', key: n.name, label: m ? m[1] : n.name }, t: n.mtime }); }); } catch (e) { /* nessuna riflessione */ }
      try { (await V.listNotes(await V.dir('pezzi', true))).forEach(function (n) { var t = V.front(n.text).get('titolo') || n.name.replace(/\.md$/i, ''); items.push({ label: t, hint: 'Pezzo', ref: { type: 'pezzo', key: n.name, label: t }, t: n.mtime }); }); } catch (e) { /* nessun pezzo */ }
    }
    items.forEach(function (i) { i.norm = Core.normalize(i.label); });
    var dlg = $('m-pick'), q = $('m-pick-q'), list = $('m-pick-list');
    function build() {
      var words = Core.normalize(q.value.trim()).split(/\s+/).filter(Boolean);
      pickItems = items.filter(function (i) { return words.every(function (w) { return i.norm.indexOf(w) !== -1; }); }).sort(function (a, b) { return b.t - a.t; }).slice(0, 40);
      pickSel = 0;
      list.textContent = '';
      if (!pickItems.length) list.appendChild(el('div', 'pal-foot', items.length ? 'Nessuna fonte con questo nome.' : 'Nessuna fonte ancora: aggiungi le cartelle dei tuoi testi in «Fonti».'));
      pickItems.forEach(function (it, i) {
        var b = el('button', 'pal-item' + (i === 0 ? ' sel' : ''));
        b.appendChild(el('span', 'pal-name', it.label)); b.appendChild(el('span', 'meta', it.hint));
        b.onclick = function () { choose(i); };
        list.appendChild(b);
      });
    }
    function choose(i) { var it = pickItems[i]; if (!it) return; dlg.close(); var n = addSource(cur.sel, it.label, it.ref); if (n) select(n.id, true); }
    q.value = ''; q.oninput = build;
    q.onkeydown = function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); choose(pickSel); }
      else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); if (!pickItems.length) return; pickSel = (pickSel + (ev.key === 'ArrowDown' ? 1 : -1) + pickItems.length) % pickItems.length; Array.prototype.forEach.call(list.children, function (c, j) { c.classList.toggle('sel', j === pickSel); }); if (list.children[pickSel]) list.children[pickSel].scrollIntoView({ block: 'nearest' }); }
    };
    build();
    dlg.showModal(); q.focus();
  }

  // ------------------------------------------------------------------ riquadro del nodo scelto
  function pathText(id) {
    var out = [], f = M.find(cur.map, id);
    while (f) { out.unshift(f.node.text + (f.node.note ? ' ' + f.node.note : '')); f = f.parent ? M.find(cur.map, f.parent.id) : null; }
    return out;
  }

  var liveTimer = null, liveCache = {};
  function renderSide() {
    var s = $('m-side');
    if (s.hidden || !cur) return;
    var f = M.find(cur.map, cur.sel);
    s.textContent = '';
    if (!f) return;
    var n = f.node, isRoot = !f.parent;
    s.appendChild(el('div', 'side-title', shortText(n.text || 'Nodo senza testo', 90)));

    if (cur.map.kind === 'argomento' && !isRoot) {
      s.appendChild(el('div', 'meta', 'Ruolo'));
      var seg = el('div', 'seg');
      ['ragione', 'obiezione', 'replica', 'appoggio'].forEach(function (r) {
        var b = el('button', n.role === r ? 'on' : '', M.ROLE[r]);
        b.onclick = function () { edit(n.id, function (x) { x.role = r; }); };
        seg.appendChild(b);
      });
      s.appendChild(seg);
    }
    if (!isRoot) {
      var l1 = el('label', 'meta', 'Come si lega al nodo da cui nasce');
      var i1 = el('input'); i1.type = 'text'; i1.placeholder = 'presuppone, contraddice, è un caso di…'; i1.value = n.link || '';
      i1.onchange = function () { edit(n.id, function (x) { if (i1.value.trim()) x.link = i1.value.trim(); else delete x.link; }); };
      l1.appendChild(i1); s.appendChild(l1);
    }

    var l2 = el('label', 'meta', 'Nota');
    var ta = el('textarea'); ta.value = n.note || ''; ta.placeholder = 'Un appunto più lungo, che non sta nel nodo.';
    ta.onchange = function () { edit(n.id, function (x) { if (ta.value.trim()) x.note = ta.value.trim(); else delete x.note; }); };
    l2.appendChild(ta); s.appendChild(l2);

    if (n.ref) {
      s.appendChild(el('div', 'meta', 'Fonte'));
      var rl = el('div', 'side-ref', M.refLabel(n.ref));
      s.appendChild(rl);
      var ra = el('div', 'actions');
      var o = el('button', 'small', 'Apri'); o.onclick = function () { openRef(n); };
      var x = el('button', 'ghost small', 'Stacca'); x.onclick = function () { edit(n.id, function (y) { delete y.ref; }); };
      ra.appendChild(o); ra.appendChild(x); s.appendChild(ra);
    }

    var crosses = (cur.map.cross || []).filter(function (c) { return c.from === n.id || c.to === n.id; });
    if (crosses.length) {
      s.appendChild(el('div', 'meta', 'Collegamenti con altri rami'));
      crosses.forEach(function (c) {
        var other = M.find(cur.map, c.from === n.id ? c.to : c.from);
        var row = el('div', 'side-cross');
        var inp = el('input'); inp.type = 'text'; inp.value = c.label || ''; inp.placeholder = 'nome del legame';
        inp.onchange = function () { change(function (m) { m.cross.forEach(function (y) { if (y.id === c.id) y.label = inp.value.trim(); }); }); };
        var go = el('button', 'ghost small', shortText(other ? other.node.text : '?', 26)); go.title = 'Vai al nodo'; go.onclick = function () { if (other) select(other.node.id, true); };
        var rm = el('button', 'ghost small', 'Togli'); rm.onclick = function () { change(function (m) { m.cross = m.cross.filter(function (y) { return y.id !== c.id; }); }); };
        row.appendChild(inp); row.appendChild(go); row.appendChild(rm); s.appendChild(row);
      });
    }

    s.appendChild(el('h2', 'sect', 'Il socio'));
    var a2 = el('div', 'actions');
    var sup = el('button', 'ghost small', 'Cerca appoggi'); sup.title = 'Cerca nei tuoi testi i passi che parlano di questo nodo'; sup.onclick = function () { supports(n.id); };
    var ai = el('button', 'ghost small', 'Proponi rami'); ai.title = 'Chiede al modello alcuni rami: restano tratteggiati finché non li accetti'; ai.onclick = function () { propose(n.id); };
    var ob = el('button', 'ghost small', 'Metti alla prova'); ob.title = 'Chiede al modello le obiezioni più forti a questo nodo, a partire dai tuoi testi'; ob.onclick = function () { challenge(n.id); };
    a2.appendChild(sup); a2.appendChild(ai); a2.appendChild(ob); s.appendChild(a2);
    var box = el('div'); box.id = 'm-help-box'; s.appendChild(box);
    // margine vivo: i passi dei tuoi testi che parlano del nodo scelto compaiono da soli
    clearTimeout(liveTimer);
    if (prefs.live && n.text.trim().split(/\s+/).length >= 2 && !n.proposed && ownDocs().length) {
      var key = n.id + '\u0001' + n.text;
      if (liveCache[key]) showPassages(box, n.id, liveCache[key]);
      else { box.appendChild(el('div', 'meta', 'Margine vivo: cerco nei tuoi testi…')); liveTimer = setTimeout(function () { supports(n.id, true); }, 520); }
    }
  }

  // ------------------------------------------------------------------ il socio: appoggi, proposte, obiezioni
  async function findPassages(id) {
    var docs = ownDocs();
    var path = pathText(id);
    var query = path[path.length - 1] + ' ' + path[path.length - 1] + ' ' + path.slice(0, -1).join(' ');
    var found = [];
    try { found = Core.passages(query, docs, { max: 6, perDoc: 2 }); } catch (e) { found = []; }
    var Senso = window.SociusSenso;
    if (Senso && Senso.usable) found = await Senso.merge(found, path.slice().reverse().join('. '), { docs: docs, max: 5, perDoc: 1, total: 9 });
    return found;
  }
  function showPassages(box, id, found) {
    box.textContent = '';
    if (!found.length) { box.appendChild(el('div', 'meta', 'Nessun passo dei tuoi testi ha abbastanza in comune con questo ramo.')); return; }
    var bySense = found.some(function (p) { return p.senso; });
    box.appendChild(el('div', 'meta', bySense ? 'Dai tuoi testi, per termini in comune e, dove indicato, per significato.' : 'Dai tuoi testi, per termini in comune.'));
    found.forEach(function (p) {
      var card = el('div', 'side-pass');
      card.appendChild(el('div', 'side-pass-name', p.doc.name + (p.senso ? ' · per significato' : '')));
      card.appendChild(el('div', 'side-pass-text', shortText(p.text, 220)));
      var a = el('div', 'actions');
      var at = el('button', 'small', 'Attacca');
      at.onclick = function () { var n = addSource(id, '«' + shortText(p.text, 150) + '»', { type: 'doc', key: p.doc.key, label: p.doc.name, pos: p.pos, len: p.len }); if (n) msg('ok', 'Appoggio attaccato.'); };
      var op = el('button', 'ghost small', 'Apri'); op.onclick = function () { S.openReader(p.doc, [], p.pos, [{ pos: p.pos, len: p.len }]); };
      a.appendChild(at); a.appendChild(op); card.appendChild(a);
      box.appendChild(card);
    });
  }
  async function supports(id, auto) {
    var box = $('m-help-box');
    if (!box) return;
    if (!ownDocs().length) { box.textContent = ''; box.appendChild(el('div', 'meta', 'Nessun testo indicizzato tra cui cercare.')); return; }
    var n = node(id); if (!n) return;
    var key = id + '\u0001' + n.text;
    var found = await findPassages(id);
    liveCache[key] = found;
    box = $('m-help-box');
    if (!box || (auto && cur.sel !== id)) return;
    showPassages(box, id, found);
  }

  function modelReady(box) {
    if (!Model) return null;
    var cfg = Model.load();
    if (!cfg[cfg.provider].model) { box.textContent = ''; box.appendChild(el('div', 'meta ko', 'Nessun modello scelto: apri «Impostazioni».')); return null; }
    return cfg;
  }
  async function propose(id) {
    var box = $('m-help-box');
    if (!box) return;
    clearTimeout(liveTimer);
    var cfg = modelReady(box); if (!cfg) return;
    var f = M.find(cur.map, id);
    var path = pathText(id);
    var kind = cur.map.kind;
    var want = kind === 'argomento' ? (M.defaultRole(kind, f.node.role) === 'ragione' ? 'ragioni a sostegno' : M.defaultRole(kind, f.node.role) === 'obiezione' ? 'obiezioni' : 'repliche') : 'rami';
    var system = 'Aiuti uno studioso a sviluppare una mappa ' + (kind === 'argomento' ? 'argomentativa' : kind === 'concetti' ? 'concettuale' : 'di idee') + '. Proponi da tre a cinque ' + want + ' per il nodo indicato. ' +
      'Ogni proposta è una frase breve, al massimo dodici parole, su una riga propria, senza numeri, trattini o virgolette. Non ripetere i rami già presenti. Non aggiungere commenti. Scrivi in italiano.';
    var user = 'Percorso dalla radice al nodo:\n' + path.map(function (t, i) { return new Array(i + 1).join('  ') + '- ' + shortText(t, 200); }).join('\n') +
      (f.node.children.length ? '\n\nRami già presenti sotto il nodo:\n' + f.node.children.map(function (c) { return '- ' + shortText(c.text, 120); }).join('\n') : '');
    box.textContent = '';
    box.appendChild(el('div', 'meta', (Model.isCloud(cfg) ? 'Al modello cloud va solo il percorso di questo ramo. ' : '') + 'Il modello sta pensando…'));
    try {
      var answer = await Model.chat(cfg, { system: system, messages: [{ role: 'user', content: user }], maxTokens: 400 });
      var lines = answer.split('\n').map(function (l) { return l.replace(/^[\s\-–•*\d.)]+/, '').replace(/^["«]|["»]$/g, '').trim(); }).filter(function (l) { return l.length > 2; }).slice(0, 5);
      if (!lines.length) throw new Error('nessuna proposta leggibile');
      change(function (m) { lines.forEach(function (l) { M.addChild(m, id, l, { proposed: true }); }); });
      var b2 = $('m-help-box'); if (b2) { b2.textContent = ''; b2.appendChild(el('div', 'meta', S.plural(lines.length, 'ramo proposto', 'rami proposti') + ', tratteggiati: accetta o scarta ciascuno.')); }
    } catch (e) {
      box.textContent = '';
      box.appendChild(el('div', 'meta ko', 'Non riuscito: ' + Model.explain(e, cfg.provider)));
    }
  }

  /* Mette alla prova un nodo: obiezioni del modello, fondate sui passi dei tuoi testi, come rami tratteggiati. */
  async function challenge(id) {
    var box = $('m-help-box');
    if (!box) return;
    clearTimeout(liveTimer);
    var cfg = modelReady(box); if (!cfg) return;
    var path = pathText(id);
    box.textContent = '';
    box.appendChild(el('div', 'meta', 'Cerco nei tuoi testi i passi da cui muovere le obiezioni…'));
    var used = (await findPassages(id)).slice(0, 6);
    var system = 'Sei il contraddittore di uno studioso. Formula da due a quattro obiezioni, le più forti, all\'affermazione indicata. ' +
      'Dove un passo dei suoi testi sostiene l\'obiezione, citalo con il numero tra parentesi quadre. Una obiezione per riga, in questa forma: obiezione in una frase | [numero del passo, se c\'è]. ' +
      'Niente introduzioni, niente conclusioni. Scrivi in italiano.';
    var user = 'Affermazione da mettere alla prova:\n' + shortText(path[path.length - 1], 400) + (path.length > 1 ? '\n\nContesto, dalla radice della mappa:\n' + path.slice(0, -1).map(function (t) { return '- ' + shortText(t, 160); }).join('\n') : '') +
      (used.length ? '\n\nPassi dei suoi testi:\n' + used.map(function (p, i) { return '[' + (i + 1) + '] ' + p.doc.name + ': ' + shortText(p.text, 500); }).join('\n') : '\n\nNessun passo dei suoi testi è disponibile: formula le obiezioni senza citazioni.');
    box.textContent = '';
    box.appendChild(el('div', 'meta', (Model.isCloud(cfg) ? 'Al modello cloud vanno il ramo e ' + S.plural(used.length, 'passo', 'passi') + ' dei tuoi testi. ' : '') + 'Il modello sta pensando…'));
    try {
      var answer = await Model.chat(cfg, { system: system, messages: [{ role: 'user', content: user }], maxTokens: 600 });
      var rows = answer.split('\n').map(function (l) { return l.replace(/^[\s\-–•*\d.)]+/, '').trim(); }).filter(function (l) { return l.length > 8; }).slice(0, 4);
      if (!rows.length) throw new Error('nessuna obiezione leggibile');
      change(function (m) {
        rows.forEach(function (l) {
          var refs = []; l.replace(/\[(\d+)\]/g, function (_, d) { refs.push(Number(d)); return ''; });
          var text = l.split('|')[0].replace(/\s*\[\d+\]/g, '').trim();
          var props = { proposed: true };
          if (m.kind === 'argomento') props.role = 'obiezione'; else props.marks = ['dubbio'];
          var x = M.addChild(m, id, text, props);
          refs.forEach(function (d) { var p = used[d - 1]; if (p) M.addChild(m, x.id, '«' + shortText(p.text, 150) + '»', { proposed: true, role: m.kind === 'argomento' ? 'appoggio' : null, ref: { type: 'doc', key: p.doc.key, label: p.doc.name, pos: p.pos, len: p.len } }); });
        });
      });
      var b2 = $('m-help-box'); if (b2) { b2.textContent = ''; b2.appendChild(el('div', 'meta', S.plural(rows.length, 'obiezione proposta', 'obiezioni proposte') + ', tratteggiate: accetta quelle che meritano una replica.')); }
    } catch (e) {
      box.textContent = '';
      box.appendChild(el('div', 'meta ko', 'Non riuscito: ' + Model.explain(e, cfg.provider)));
    }
  }

  // ------------------------------------------------------------------ mappe nate altrove
  async function ready() { await storeInit(); return !!store.kind && !store.pending; }

  /* Dal Contraddittore: la tesi alla radice, un ramo per obiezione, i passi citati come appoggi. */
  async function fromContraddittore(last) {
    if (!last || !(await ready())) { S.showView('mappe'); return; }
    var map = M.newMap(shortText(last.thesis, 400), 'argomento');
    var blocks = [], curB = null, tail = [];
    last.answer.split('\n').forEach(function (line) {
      var h = /^\s*(\d+)[.)]\s+(.*)$/.exec(line);
      if (h) { curB = { title: h[2].trim(), body: [] }; blocks.push(curB); return; }
      if (/^\s*(Non coperto dai passi|Senza appoggio nelle fonti)/i.test(line)) { curB = null; tail.push(line.trim()); return; }
      if (curB && line.trim()) curB.body.push(line.trim()); else if (!curB && line.trim() && blocks.length) tail.push(line.trim());
    });
    blocks.forEach(function (b) {
      var body = b.body.join(' ');
      var n = M.addChild(map, map.root.id, b.title.replace(/\s*\[\d+\]/g, ''), { role: 'obiezione', note: body.replace(/\s*\[(\d+)\]/g, '').trim() });
      var seen = {};
      (b.title + ' ' + body).replace(/\[(\d+)\]/g, function (_, d) {
        var p = last.used[Number(d) - 1];
        if (p && !seen[d]) { seen[d] = 1; M.addChild(map, n.id, '«' + shortText(p.text, 150) + '»', { role: 'appoggio', ref: { type: 'doc', key: p.doc.key, label: p.doc.name, pos: p.pos, len: p.len } }); }
        return '';
      });
    });
    if (tail.length) map.root.note = tail.join(' ');
    S.showView('mappe');
    await createMap(shortText(last.thesis, 60), 'argomento', map);
    msg('ok', 'Mappa creata dalle obiezioni del Contraddittore: aggiungi le tue repliche.');
  }

  /* Dal grafo: un nodo con i suoi vicini diventa l'inizio di una mappa di concetti. */
  async function fromGraph(p) {
    if (!p || !p.node || !(await ready())) { S.showView('mappe'); return; }
    function refOf(x) { return x.id.indexOf('doc:') === 0 ? { type: 'doc', key: x.id.slice(4), label: x.label } : null; }
    var map = M.newMap(p.node.label, 'concetti');
    var r0 = refOf(p.node); if (r0) map.root.ref = r0;
    (p.near || []).slice(0, 30).forEach(function (x) { M.addChild(map, map.root.id, x.label, { ref: refOf(x), link: x.link || null }); });
    S.showView('mappe');
    await createMap(shortText(p.node.label, 60), 'concetti', map);
    msg('ok', 'Mappa creata dal grafo: i legami trovati sono un punto di partenza, da riordinare a mano.');
  }

  // ------------------------------------------------------------------ comandi della sezione
  $('m-file').onchange = function () { clearTimeout(saveTimer); save().then(function () { openFile($('m-file').value); }); };
  $('m-new').onclick = function () {
    var dlg = $('m-dlg');
    $('m-title').value = '';
    dlg.returnValue = '';
    dlg.onclose = async function () {
      if (dlg.returnValue !== 'ok') return;
      var title = $('m-title').value.trim();
      if (!title) return;
      var kind = (document.querySelector('input[name=m-newkind]:checked') || {}).value || 'idee';
      clearTimeout(saveTimer); await save();
      try { await createMap(title, kind); msg('', ''); } catch (e) { msg('ko', 'Mappa non creata: ' + S.errText(e)); }
    };
    dlg.showModal(); $('m-title').focus();
  };
  $('m-kind').onchange = function () { var k = this.value; change(function (m) { m.kind = k; if (k === 'argomento' && !m.root.role) m.root.role = 'tesi'; }); };
  $('m-layout').onchange = function () { setLayout(this.value); $('m-stage').focus(); };
  $('m-toggle-out').onclick = function () { var o = $('m-outline'); o.hidden = !o.hidden; this.classList.toggle('on', !o.hidden); try { localStorage.setItem('socius.mappa.scaletta', o.hidden ? '0' : '1'); } catch (e) { /* non conservata */ } if (cur) { render(); } };
  $('m-toggle-side').onclick = function () { var o = $('m-side'); o.hidden = !o.hidden; this.classList.toggle('on', !o.hidden); if (cur) renderSide(); };
  $('m-src').onclick = openPicker;
  $('m-in').onclick = function () { if (cur) zoomAt(1.2); };
  $('m-outz').onclick = function () { if (cur) zoomAt(1 / 1.2); };
  $('m-fit').onclick = fit;
  $('m-undo').onclick = undo;
  $('m-redo').onclick = redo;
  $('m-search').onclick = function () { if (cur) openFind(); };
  $('m-keys').onclick = function () { $('m-keys-box').hidden = !$('m-keys-box').hidden; };
  $('m-view').onclick = function () {
    var b = this;
    var items = Object.keys(THEMES).map(function (k) { return { label: ((cur.map.theme || 'carta') === k ? '● ' : '○ ') + THEMES[k], run: function () { change(function (m) { if (k === 'carta') delete m.theme; else m.theme = k; }); } }; });
    items.push(null);
    items.push({ label: (prefs.mini ? '☑ ' : '☐ ') + 'Mappa in miniatura', run: function () { prefs.mini = !prefs.mini; savePrefs(); drawMini(); } });
    items.push({ label: (prefs.live ? '☑ ' : '☐ ') + 'Margine vivo: passi dei tuoi testi per il nodo scelto', run: function () { prefs.live = !prefs.live; savePrefs(); renderSide(); } });
    items.push({ label: (prefs.libero !== false ? '☑ ' : '☐ ') + 'Posizione libera: un nodo trascinato resta dove lo lasci', run: function () { prefs.libero = prefs.libero === false; savePrefs(); msg('', prefs.libero ? 'Posizione libera: trascina un nodo dove vuoi; lasciato sopra un altro nodo, ne diventa un ramo.' : 'Disposizione automatica: trascinare un nodo serve solo a spostarlo sotto un altro. Le posizioni già date restano finché non rimetti in ordine la mappa.'); } });
    items.push({ label: 'Rimetti in ordine tutta la mappa', off: !hasFree(), run: function () { tidy(null); } });
    items.push({ label: (prefs.nosup ? '☑ ' : '☐ ') + 'Segnala i nodi senza appoggio', run: function () { prefs.nosup = !prefs.nosup; savePrefs(); render(); } });
    items.push(null);
    items.push({ label: document.fullscreenElement ? 'Esci dallo schermo intero' : 'Schermo intero', run: function () { if (document.fullscreenElement) document.exitFullscreen(); else if ($('view-mappe').requestFullscreen) $('view-mappe').requestFullscreen().catch(function () { /* non concesso */ }); } });
    items.push({ label: cur.focus ? 'Torna a tutta la mappa' : 'Metti a fuoco il ramo scelto', off: !cur.focus && cur.sel === cur.map.root.id, run: function () { setFocus(cur.focus ? null : cur.sel); } });
    items.push({ label: 'Rivedi i primi passi', run: function () { coachForced = true; renderCoach(); } });
    items.push(null);
    items.push({ label: 'Le mappe stanno ' + store.label + '. Cambia posto…', run: function () {
      clearTimeout(saveTimer);
      save().then(function () { store = { kind: '', dir: null, pending: false, label: '' }; cur = null; first = true; $('m-main').hidden = true; setupCard(); });
    } });
    popMenu(b, items);
  };

  // dal testo aperto nel margine o in una scheda libera: «Alla mappa»
  if (S.readerActions) S.readerActions.push({
    label: 'Alla mappa', title: 'Aggiunge alla mappa aperta il brano scelto, o il testo intero se non hai scelto nulla',
    run: function (doc, range) { return addQuote(doc, range, ''); }
  });

  /* Aggiunge al nodo scelto un brano: di un documento (con il rinvio al punto esatto) oppure un testo qualsiasi. */
  function addQuote(doc, range, plain) {
    if (!cur) return 'Apri prima una mappa';
    var props = {}, text = plain ? '«' + shortText(plain, 150) + '»' : '';
    if (doc) {
      var ref = { type: 'doc', key: doc.key, label: doc.name };
      text = doc.name;
      if (range && range.len > 0) { ref.pos = range.pos; ref.len = range.len; text = '«' + shortText(range.text, 150) + '»'; }
      props.ref = ref;
      if (cur.map.kind === 'argomento') props.role = 'appoggio';
    }
    if (!text) return 'Niente da aggiungere';
    cur.undo.push(snapshot()); cur.redo = [];
    var n = M.addChild(cur.map, cur.sel, text, props);
    scheduleSave();
    if (!$('view-mappe').hidden) render();
    return n ? 'Aggiunto alla mappa' : 'Non riuscito';
  }

  var first = true;
  async function show() {
    await storeInit();
    var blocked = setupCard();
    $('m-main').hidden = blocked;
    if (blocked) return;
    if (first || !cur) {
      first = false;
      await refreshList(cur && cur.file);
      if (!cur && files.length) {
        var lastFile = null;
        try { lastFile = localStorage.getItem('socius.mappa'); } catch (e) { lastFile = null; }
        await openFile(files.some(function (f) { return f.name === lastFile; }) ? lastFile : files[0].name);
      }
    }
    render();
    if (cur && !fitted) requestAnimationFrame(fit);
  }
  try { if (localStorage.getItem('socius.mappa.scaletta') === '0') { $('m-outline').hidden = true; $('m-toggle-out').classList.remove('on'); } } catch (e) { /* predefinito */ }
  buildFloat();
  S.onShow.mappe = show;
  window.addEventListener('resize', function () { if (cur && !$('view-mappe').hidden && !fitted) fit(); });
  // quando il margine si apre o si chiude la mappa cambia larghezza: il nodo scelto deve restare in vista
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(function () { if (cur && lay && !editing && !presenting && !$('view-mappe').hidden) reveal(cur.sel); }).observe($('m-stage'));
  window.addEventListener('beforeunload', function () { if (cur) { clearTimeout(saveTimer); save(); } });

  window.SociusMappeUI = {
    list: async function () { if (!store.kind) await storeInit(); if (!store.kind || store.pending) return []; return storeList(); },
    addQuote: addQuote, fromContraddittore: fromContraddittore, fromGraph: fromGraph, get current() { return cur; }, select: select, change: change, startEdit: startEdit, fit: fit,
    // per mappe-piu.js
    _: {
      get lay() { return lay; }, get store() { return store; }, get presenting() { return presenting; }, set presenting(v) { presenting = v; },
      render: render, createMap: createMap, ready: ready, msg: msg, measure: measure, visibleNodes: visibleNodes, colorMap: colorMap, edgeGeom: edgeGeom, crossGeom: crossGeom,
      fitTo: fitTo, applyView: applyView, save: save, scope: scope, shortText: shortText, MARKS: MARKS, NCOL: NCOL, tagOf: tagOf, supportsOf: supportsOf, show: show, ownDocs: ownDocs, edit: edit, node: node, openTo: openTo
    }
  };
})();
