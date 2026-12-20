/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — Mappe: mappe di idee, di concetti e di argomenti, scritte da tastiera, con la scaletta gemella,
   i nodi ancorati alle fonti e i suggerimenti a margine. Ogni mappa è un file .canvas in Socius/mappe nel vault. */
(function () {
  'use strict';

  var S = window.Socius, Core = window.SociusCore, M = window.SociusMappe, V = window.SociusVault, Model = window.SociusModel;
  if (!S || !M || !V || !document.getElementById('view-mappe')) return;
  var $ = function (id) { return document.getElementById(id); };
  var el = S.el;

  var KIND = { idee: 'Idee', concetti: 'Concetti', argomento: 'Argomento' };
  var cur = null;          // { file, map, undo, redo, sel, zoom, px, py }
  var files = [];
  var saveTimer = null, editing = null, linking = null, lay = null, fitted = false, zot = undefined;

  function msg(cls, text) { var m = $('m-msg'); m.className = 'progress ' + (cls || ''); m.textContent = text || ''; }
  function ownDocs() { return S.state.docs.filter(function (d) { return d.path.indexOf('Socius/') !== 0; }); }
  function shortText(t, n) { t = String(t).replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '') + '…' : t; }

  // ------------------------------------------------------------------ file
  async function dir() { return V.dir('mappe', true); }
  async function refreshList(keep) {
    try { files = await V.listFiles(await dir(), /\.canvas$/i); } catch (e) { files = []; }
    files.sort(function (a, b) { return b.mtime - a.mtime; });
    var sel = $('m-file');
    sel.textContent = '';
    if (!files.length) sel.appendChild(new Option('— nessuna mappa —', ''));
    files.forEach(function (f) { sel.appendChild(new Option(f.name.replace(/\.canvas$/i, ''), f.name)); });
    if (keep) sel.value = keep;
  }

  function openMap(file, map) {
    cur = { file: file, map: map, undo: [], redo: [], sel: map.root.id, zoom: 1, px: 40, py: 40 };
    fitted = false; editing = null; linking = null;
    try { localStorage.setItem('socius.mappa', file); } catch (e) { /* non conservata */ }
    $('m-file').value = file;
    $('m-kind').value = map.kind;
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
    var d = await dir();
    var base = V.safeName(title.replace(/…/g, '')), name = base + '.canvas', k = 2;
    while (await V.exists(d, name)) { name = base + ' ' + k + '.canvas'; k++; }
    var map = ready || M.newMap(title, kind);
    cur = { file: name, map: map, undo: [], redo: [], sel: map.root.id, zoom: 1, px: 40, py: 40 };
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
      await V.writeNote(await dir(), c.file, JSON.stringify(M.toCanvas(c.map, full.pos), null, '\t'));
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

  // ------------------------------------------------------------------ disegno della mappa
  function nodeEl(n, depth) {
    var d = el('div', 'mnode' + (depth === 0 ? ' root' : '') + (n.role ? ' role-' + n.role : '') + (n.proposed ? ' proposed' : '') + (n.ref ? ' has-ref' : ''));
    d.dataset.id = n.id;
    if (n.role && n.role !== 'tesi' || (n.role === 'tesi' && depth === 0 && cur.map.kind === 'argomento')) d.appendChild(el('div', 'mrole', M.ROLE[n.role]));
    d.appendChild(el('div', 'mtext', n.text));
    if (n.ref || n.note) {
      var meta = el('div', 'mmeta');
      if (n.ref) { var r = el('button', 'mref', M.refLabel(n.ref)); r.title = 'Apri la fonte nel margine'; r.onclick = function (ev) { ev.stopPropagation(); openRef(n); }; meta.appendChild(r); }
      if (n.note) { var nt = el('span', 'mnote', 'nota'); nt.title = n.note; meta.appendChild(nt); }
      d.appendChild(meta);
    }
    if (n.proposed) {
      var pr = el('div', 'mprop');
      var ok = el('button', 'small', 'Accetta'), no = el('button', 'ghost small', 'Scarta');
      ok.onclick = function (ev) { ev.stopPropagation(); change(function (m) { delete M.find(m, n.id).node.proposed; }); };
      no.onclick = function (ev) { ev.stopPropagation(); change(function (m) { var nx = M.remove(m, n.id); cur.sel = nx ? nx.id : m.root.id; }); };
      pr.appendChild(ok); pr.appendChild(no); d.appendChild(pr);
    }
    if (n.children.length) {
      var hidden = 0;
      if (n.collapsed) (function rec(x) { x.children.forEach(function (c) { hidden++; rec(c); }); })(n);
      var f = el('button', 'mfold', n.collapsed ? '+' + hidden : '−');
      f.title = n.collapsed ? 'Apri il ramo' : 'Chiudi il ramo';
      f.onclick = function (ev) { ev.stopPropagation(); cur.sel = n.id; change(function (m) { var x = M.find(m, n.id).node; x.collapsed = !x.collapsed; }); };
      d.appendChild(f);
    }
    return d;
  }

  var meter = null, sizeCache = {};
  /* Misura di un nodo anche quando non è sullo schermo (serve per salvare i rami chiusi). */
  function measure(n) {
    var key = [n.text, n.role || '', n.note ? 1 : 0, n.ref ? M.refLabel(n.ref) : '', n.proposed ? 1 : 0, n.id === cur.map.root.id ? 'r' : ''].join('\u0001');
    if (sizeCache[key]) return sizeCache[key];
    if (!meter) { meter = el('div', 'mmeter'); $('m-nodes').parentNode.appendChild(meter); }
    var d = nodeEl(n, n.id === cur.map.root.id ? 0 : 1);
    meter.appendChild(d);
    var m = { w: d.offsetWidth, h: d.offsetHeight };
    meter.removeChild(d);
    sizeCache[key] = m;
    return m;
  }

  function render() {
    var empty = !cur;
    $('m-body').hidden = empty;
    $('m-tools').hidden = empty;
    if (empty) return;
    var map = cur.map;
    if (!M.find(map, cur.sel)) cur.sel = map.root.id;
    var vis = M.visible(map);
    var box = $('m-nodes');
    box.textContent = '';
    var els = {}, sizes = {};
    vis.forEach(function (v) { var d = nodeEl(v.node, v.depth); d.style.visibility = 'hidden'; box.appendChild(d); els[v.node.id] = d; });
    vis.forEach(function (v) { var d = els[v.node.id]; sizes[v.node.id] = { w: d.offsetWidth, h: d.offsetHeight }; });
    lay = M.layout(map, function (n) { return sizes[n.id] || { w: 120, h: 40 }; });
    vis.forEach(function (v) {
      var d = els[v.node.id], p = lay.pos[v.node.id];
      d.style.left = p.x + 'px'; d.style.top = p.y + 'px'; d.style.visibility = '';
      if (v.node.id === cur.sel) d.classList.add('sel');
      if (linking) d.classList.add('linkable');
    });

    // rami
    var svg = $('m-edges');
    var NS = 'http://www.w3.org/2000/svg';
    svg.textContent = '';
    svg.setAttribute('width', lay.width + 400); svg.setAttribute('height', lay.height + 200);
    function path(d, cls) { var p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('class', cls); svg.appendChild(p); return p; }
    function label(x, y, text, cls) { var t = document.createElementNS(NS, 'text'); t.setAttribute('x', x); t.setAttribute('y', y); t.setAttribute('class', cls); t.setAttribute('text-anchor', 'middle'); t.textContent = text; svg.appendChild(t); }
    vis.forEach(function (v) {
      if (!v.parent) return;
      var a = lay.pos[v.parent.id], b = lay.pos[v.node.id];
      var x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2, mx = (x1 + x2) / 2;
      path('M' + x1 + ' ' + y1 + ' C' + mx + ' ' + y1 + ' ' + mx + ' ' + y2 + ' ' + x2 + ' ' + y2, 'medge' + (v.node.role ? ' role-' + v.node.role : '') + (v.node.proposed ? ' proposed' : ''));
      if (v.node.link) label(mx, (y1 + y2) / 2 - 5, v.node.link, 'mlabel');
    });
    (map.cross || []).forEach(function (x) {
      var a = lay.pos[x.from], b = lay.pos[x.to];
      if (!a || !b) return;
      var x1 = a.x + a.w / 2, y1 = a.y + (b.y > a.y ? a.h : 0), x2 = b.x + b.w / 2, y2 = b.y + (b.y > a.y ? 0 : b.h);
      var bend = Math.max(40, Math.abs(x2 - x1) / 3);
      path('M' + x1 + ' ' + y1 + ' C' + (x1 + bend) + ' ' + (y1 + (y2 - y1) / 2) + ' ' + (x2 + bend) + ' ' + (y1 + (y2 - y1) / 2) + ' ' + x2 + ' ' + y2, 'mcross');
      if (x.label) label((x1 + x2) / 2 + bend * 0.75, (y1 + y2) / 2, x.label, 'mlabel cross');
    });
    applyView();
    renderOutline();
    renderSide();
    $('m-count').textContent = S.plural(M.count(map), 'nodo', 'nodi') + ', ' + KIND[map.kind].toLowerCase();
    $('m-kind').value = map.kind;
  }

  // ------------------------------------------------------------------ vista: spostamento e ingrandimento
  function applyView() { $('m-world').style.transform = 'translate(' + cur.px + 'px,' + cur.py + 'px) scale(' + cur.zoom + ')'; }
  function fit() {
    if (!cur || !lay) return;
    var st = $('m-stage'), w = st.clientWidth, h = st.clientHeight;
    if (!w || !h) return;
    var z = Math.min(1.15, Math.min((w - 80) / Math.max(1, lay.width), (h - 80) / Math.max(1, lay.height)));
    cur.zoom = Math.max(0.25, z);
    cur.px = Math.max(30, (w - lay.width * cur.zoom) / 2);
    cur.py = (h - lay.height * cur.zoom) / 2;
    fitted = true;
    applyView();
  }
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
    var st = $('m-stage'), w = st.clientWidth, h = st.clientHeight, z = cur.zoom, pad = 30;
    var x1 = p.x * z + cur.px, y1 = p.y * z + cur.py, x2 = x1 + p.w * z, y2 = y1 + p.h * z;
    if (x1 < pad) cur.px += pad - x1; else if (x2 > w - pad) cur.px -= x2 - (w - pad);
    if (y1 < pad) cur.py += pad - y1; else if (y2 > h - pad) cur.py -= y2 - (h - pad);
    applyView();
  }
  function select(id, focusStage) {
    if (!cur || !M.find(cur.map, id)) return;
    cur.sel = id;
    Array.prototype.forEach.call($('m-nodes').children, function (d) { d.classList.toggle('sel', d.dataset.id === id); });
    Array.prototype.forEach.call($('m-outline').querySelectorAll('.orow'), function (d) { d.classList.toggle('sel', d.dataset.id === id); });
    reveal(id);
    renderSide();
    if (focusStage) $('m-stage').focus();
  }

  // ------------------------------------------------------------------ scrittura del testo di un nodo
  function startEdit(id, first, isNew) {
    var d = $('m-nodes').querySelector('.mnode[data-id="' + id + '"]');
    if (!d) return;
    var t = d.querySelector('.mtext');
    var before = t.textContent;
    editing = id;
    d.classList.add('editing');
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
    var n = change(function (m) { var x = M.addSibling(m, cur.sel, ''); cur.sel = x.id; return x; });
    if (n) { reveal(n.id); startEdit(n.id, null, true); }
  }

  // ------------------------------------------------------------------ tastiera sulla mappa
  function neighbour(dir) {
    var f = M.find(cur.map, cur.sel);
    if (!f) return null;
    if (dir === 'left') return f.parent;
    if (dir === 'right') { if (f.node.collapsed && f.node.children.length) { change(function (m) { M.find(m, f.node.id).node.collapsed = false; }); } return M.find(cur.map, cur.sel).node.children[0] || null; }
    // su e giù: il nodo visibile più vicino in verticale alla stessa profondità, altrimenti il fratello
    var vis = M.visible(cur.map).filter(function (v) { return v.depth === f.depth; });
    var i = vis.map(function (v) { return v.node.id; }).indexOf(cur.sel);
    return (vis[i + (dir === 'down' ? 1 : -1)] || {}).node || null;
  }

  $('m-stage').addEventListener('keydown', function (ev) {
    if (!cur || editing) return;
    var k = ev.key, mod = ev.ctrlKey || ev.metaKey;
    if (linking && k === 'Escape') { linking = null; msg('', ''); render(); return; }
    if (mod && k.toLowerCase() === 'z') { ev.preventDefault(); if (ev.shiftKey) redo(); else undo(); return; }
    if (mod && k.toLowerCase() === 'y') { ev.preventDefault(); redo(); return; }
    if (mod && k === 'Enter') { ev.preventDefault(); var n0 = M.find(cur.map, cur.sel).node; if (n0.ref) openRef(n0); return; }
    if (mod) return;
    if (k === 'Tab') { ev.preventDefault(); newChild(); return; }
    if (k === 'Enter') { ev.preventDefault(); newSibling(); return; }
    if (k === 'F2') { ev.preventDefault(); startEdit(cur.sel); return; }
    if (k === ' ') { ev.preventDefault(); var f0 = M.find(cur.map, cur.sel); if (f0.node.children.length) change(function (m) { var x = M.find(m, cur.sel).node; x.collapsed = !x.collapsed; }); return; }
    if (k === 'Delete' || k === 'Backspace') { ev.preventDefault(); if (cur.sel !== cur.map.root.id) change(function (m) { var nx = M.remove(m, cur.sel); cur.sel = nx ? nx.id : m.root.id; }); return; }
    if (k.indexOf('Arrow') === 0) {
      ev.preventDefault();
      var dir = k.slice(5).toLowerCase();
      if (ev.altKey) {
        var id = cur.sel;
        change(function (m) { if (dir === 'up') M.moveBy(m, id, -1); else if (dir === 'down') M.moveBy(m, id, 1); else if (dir === 'left') M.outdent(m, id); else M.indent(m, id); });
        reveal(id);
      } else { var nb = neighbour(dir); if (nb) select(nb.id); }
      return;
    }
    if (k.length === 1 && !ev.altKey) { ev.preventDefault(); startEdit(cur.sel, k); }
  });

  // ------------------------------------------------------------------ puntatore: scelta, trascinamento, spostamento della vista
  $('m-stage').addEventListener('pointerdown', function (ev) {
    if (!cur || editing || ev.button !== 0) return;
    if (ev.target.closest('button')) return;
    var nd = ev.target.closest('.mnode');
    var sx = ev.clientX, sy = ev.clientY, moved = false, target = null;
    var st = $('m-stage');
    if (nd) {
      var id = nd.dataset.id;
      if (linking) {
        if (id !== linking) { var from = linking; linking = null; change(function (m) { m.cross.push({ id: 'x' + M.uid(), from: from, to: id, label: '' }); }); msg('ok', 'Legame aggiunto: puoi dargli un nome nel riquadro a destra.'); }
        return;
      }
      select(id, true);
      if (id === cur.map.root.id) return;
      var move = function (e) {
        if (!moved && Math.hypot(e.clientX - sx, e.clientY - sy) < 7) return;
        moved = true; nd.classList.add('dragging');
        nd.style.transform = 'translate(' + (e.clientX - sx) / cur.zoom + 'px,' + (e.clientY - sy) / cur.zoom + 'px)';
        nd.style.pointerEvents = 'none';
        var under = document.elementFromPoint(e.clientX, e.clientY);
        var t = under && under.closest ? under.closest('.mnode') : null;
        if (target && target !== t) target.classList.remove('drop');
        target = (t && t !== nd && !M.isInside(cur.map, t.dataset.id, id)) ? t : null;
        if (target) target.classList.add('drop');
      };
      var up = function () {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
        nd.style.pointerEvents = ''; nd.style.transform = ''; nd.classList.remove('dragging');
        if (moved && target) { var to = target.dataset.id; change(function (m) { M.reparent(m, id, to); }); }
        else if (moved) render();
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
      return;
    }
    // sfondo: sposta la vista
    st.focus();
    var px = cur.px, py = cur.py;
    st.classList.add('panning');
    var pan = function (e) { cur.px = px + e.clientX - sx; cur.py = py + e.clientY - sy; applyView(); };
    var end = function () { st.classList.remove('panning'); window.removeEventListener('pointermove', pan); window.removeEventListener('pointerup', end); };
    window.addEventListener('pointermove', pan); window.addEventListener('pointerup', end);
  });
  $('m-stage').addEventListener('dblclick', function (ev) { var nd = ev.target.closest('.mnode'); if (nd && !editing && !ev.target.closest('button')) startEdit(nd.dataset.id); });
  $('m-stage').addEventListener('wheel', function (ev) {
    if (!cur) return;
    ev.preventDefault();
    if (ev.ctrlKey || ev.metaKey) zoomAt(Math.exp(-ev.deltaY * 0.0022), ev.clientX, ev.clientY);
    else { cur.px -= ev.deltaX; cur.py -= ev.deltaY; applyView(); }
  }, { passive: false });

  // ------------------------------------------------------------------ scaletta gemella
  function renderOutline() {
    var box = $('m-outline');
    if (box.hidden) return;
    var active = document.activeElement && document.activeElement.classList.contains('otext') ? document.activeElement.parentNode.dataset.id : null;
    box.textContent = '';
    M.visible(cur.map).forEach(function (v) {
      var n = v.node;
      var row = el('div', 'orow' + (n.id === cur.sel ? ' sel' : '') + (v.depth === 0 ? ' root' : '') + (n.proposed ? ' proposed' : ''));
      row.dataset.id = n.id;
      row.style.paddingLeft = (6 + v.depth * 18) + 'px';
      row.appendChild(el('span', 'odot' + (n.role ? ' role-' + n.role : ''), n.children.length ? (n.collapsed ? '▸' : '▾') : '•'));
      var t = el('div', 'otext', n.text);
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
  $('m-outline').addEventListener('focusin', function (ev) { var row = ev.target.closest('.orow'); if (row) { outlineSnap = false; if (cur.sel !== row.dataset.id) { cur.sel = row.dataset.id; Array.prototype.forEach.call($('m-nodes').children, function (d) { d.classList.toggle('sel', d.dataset.id === cur.sel); }); Array.prototype.forEach.call($('m-outline').children, function (d) { d.classList.toggle('sel', d.dataset.id === cur.sel); }); reveal(cur.sel); renderSide(); } } });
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
    if (k === 'Enter') { structural(function (m) { var x = M.addSibling(m, id, ''); cur.sel = x.id; return x; }); return; }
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
    if (M.find(cur.map, id).node.children.length) change(function (m) { var x = M.find(m, id).node; x.collapsed = !x.collapsed; });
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
    try { (await V.listNotes(await V.dir('zibaldone', true))).forEach(function (n) { var m = /^\d{4}-\d{2}-\d{2} \d{4} (.*)\.md$/i.exec(n.name); items.push({ label: m ? m[1] : n.name, hint: 'Riflessione', ref: { type: 'zib', key: n.name, label: m ? m[1] : n.name }, t: n.mtime }); }); } catch (e) { /* nessuna riflessione */ }
    try { (await V.listNotes(await V.dir('pezzi', true))).forEach(function (n) { var t = V.front(n.text).get('titolo') || n.name.replace(/\.md$/i, ''); items.push({ label: t, hint: 'Pezzo', ref: { type: 'pezzo', key: n.name, label: t }, t: n.mtime }); }); } catch (e) { /* nessun pezzo */ }
    items.forEach(function (i) { i.norm = Core.normalize(i.label); });
    var dlg = $('m-pick'), q = $('m-pick-q'), list = $('m-pick-list');
    function build() {
      var words = Core.normalize(q.value.trim()).split(/\s+/).filter(Boolean);
      pickItems = items.filter(function (i) { return words.every(function (w) { return i.norm.indexOf(w) !== -1; }); }).sort(function (a, b) { return b.t - a.t; }).slice(0, 40);
      pickSel = 0;
      list.textContent = '';
      if (!pickItems.length) list.appendChild(el('div', 'pal-foot', 'Nessuna fonte con questo nome.'));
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
        b.onclick = function () { change(function (m) { M.find(m, n.id).node.role = r; }); };
        seg.appendChild(b);
      });
      s.appendChild(seg);
    }
    if (!isRoot && (cur.map.kind === 'concetti' || n.link)) {
      var l1 = el('label', 'meta', 'Come si lega al nodo da cui nasce');
      var i1 = el('input'); i1.type = 'text'; i1.placeholder = 'presuppone, contraddice, è un caso di…'; i1.value = n.link || '';
      i1.onchange = function () { change(function (m) { var x = M.find(m, n.id).node; if (i1.value.trim()) x.link = i1.value.trim(); else delete x.link; }); };
      l1.appendChild(i1); s.appendChild(l1);
    }

    var l2 = el('label', 'meta', 'Nota');
    var ta = el('textarea'); ta.value = n.note || ''; ta.placeholder = 'Un appunto più lungo, che non sta nel nodo.';
    ta.onchange = function () { change(function (m) { var x = M.find(m, n.id).node; if (ta.value.trim()) x.note = ta.value.trim(); else delete x.note; }); };
    l2.appendChild(ta); s.appendChild(l2);

    if (n.ref) {
      s.appendChild(el('div', 'meta', 'Fonte'));
      var rl = el('div', 'side-ref', M.refLabel(n.ref));
      s.appendChild(rl);
      var ra = el('div', 'actions');
      var o = el('button', 'small', 'Apri'); o.onclick = function () { openRef(n); };
      var x = el('button', 'ghost small', 'Stacca'); x.onclick = function () { change(function (m) { delete M.find(m, n.id).node.ref; }); };
      ra.appendChild(o); ra.appendChild(x); s.appendChild(ra);
    }

    var crosses = (cur.map.cross || []).filter(function (c) { return c.from === n.id || c.to === n.id; });
    if (crosses.length) {
      s.appendChild(el('div', 'meta', 'Legami con altri rami'));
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
    var acts = el('div', 'actions');
    var lk = el('button', 'ghost small', 'Lega a un altro ramo');
    lk.onclick = function () { linking = n.id; msg('', 'Premi il nodo da legare a «' + shortText(n.text, 40) + '». Esc per rinunciare.'); render(); $('m-stage').focus(); };
    acts.appendChild(lk);
    s.appendChild(acts);

    s.appendChild(el('h2', 'sect', 'Il socio'));
    var a2 = el('div', 'actions');
    var sup = el('button', 'ghost small', 'Cerca appoggi nei tuoi testi'); sup.onclick = function () { supports(n.id); };
    var ai = el('button', 'ghost small', 'Proponi rami'); ai.title = 'Chiede al modello alcuni rami: restano tratteggiati finché non li accetti'; ai.onclick = function () { propose(n.id); };
    a2.appendChild(sup); a2.appendChild(ai); s.appendChild(a2);
    var box = el('div'); box.id = 'm-help-box'; s.appendChild(box);
  }

  // ------------------------------------------------------------------ il socio: appoggi e proposte
  async function supports(id) {
    var box = $('m-help-box');
    if (!box) return;
    box.textContent = '';
    var docs = ownDocs();
    if (!docs.length) { box.appendChild(el('div', 'meta', 'Nessun testo indicizzato tra cui cercare.')); return; }
    var path = pathText(id);
    var query = path[path.length - 1] + ' ' + path[path.length - 1] + ' ' + path.slice(0, -1).join(' ');
    var found = [];
    try { found = Core.passages(query, docs, { max: 6, perDoc: 2 }); } catch (e) { found = []; }
    var Senso = window.SociusSenso, bySense = false;
    if (Senso && Senso.usable) { found = await Senso.merge(found, path.slice().reverse().join('. '), { docs: docs, max: 5, perDoc: 1, total: 9 }); bySense = found.some(function (p) { return p.senso; }); box = $('m-help-box'); if (!box) return; box.textContent = ''; }
    if (!found.length) { box.appendChild(el('div', 'meta', 'Nessun passo dei tuoi testi ha abbastanza termini in comune con questo ramo.')); return; }
    box.appendChild(el('div', 'meta', bySense ? 'Scelti per termini in comune e, dove indicato, per significato.' : 'Scelti per termini in comune, non per significato.'));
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

  async function propose(id) {
    var box = $('m-help-box');
    if (!box || !Model) return;
    var cfg = Model.load();
    if (!cfg[cfg.provider].model) { box.textContent = ''; box.appendChild(el('div', 'meta ko', 'Nessun modello scelto: apri la sezione «Modello».')); return; }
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
      var b2 = $('m-help-box'); if (b2) b2.appendChild(el('div', 'meta', S.plural(lines.length, 'ramo proposto', 'rami proposti') + ', tratteggiati: accetta o scarta ciascuno.'));
    } catch (e) {
      box.textContent = '';
      box.appendChild(el('div', 'meta ko', 'Non riuscito: ' + Model.explain(e, cfg.provider)));
    }
  }

  // ------------------------------------------------------------------ uscite: scaletta, Word, Officina
  async function exportAs(what) {
    if (!cur) return;
    var title = cur.file.replace(/\.canvas$/i, '');
    try {
      if (what === 'copia') { await navigator.clipboard.writeText(M.toOutline(cur.map)); msg('ok', 'Scaletta copiata negli appunti.'); }
      else if (what === 'word') {
        var blob = new Blob([M.docx(cur.map)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = title + ' - scaletta.docx';
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        msg('ok', 'Scaletta scaricata come documento Word.');
      } else if (what === 'pezzo') {
        if (!window.SociusOfficina || !window.SociusOfficina.create) throw new Error('Officina non disponibile');
        var name = await window.SociusOfficina.create(cur.map.root.text, 'Nato dalla mappa [[' + cur.file + ']].\n\n' + M.toOutline(cur.map));
        msg('ok', 'Creato il pezzo Socius/pezzi/' + name + ', con la scaletta nel corpo della nota.');
      }
    } catch (e) { msg('ko', 'Non riuscito: ' + S.errText(e)); }
  }

  // ------------------------------------------------------------------ mappe nate altrove
  async function ready() { await V.load(); return V.ready; }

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
  $('m-toggle-out').onclick = function () { var o = $('m-outline'); o.hidden = !o.hidden; this.classList.toggle('on', !o.hidden); try { localStorage.setItem('socius.mappa.scaletta', o.hidden ? '0' : '1'); } catch (e) { /* non conservata */ } if (cur) { render(); } };
  $('m-toggle-side').onclick = function () { var o = $('m-side'); o.hidden = !o.hidden; this.classList.toggle('on', !o.hidden); if (cur) renderSide(); };
  $('m-src').onclick = openPicker;
  $('m-in').onclick = function () { if (cur) zoomAt(1.2); };
  $('m-outz').onclick = function () { if (cur) zoomAt(1 / 1.2); };
  $('m-fit').onclick = fit;
  $('m-undo').onclick = undo;
  $('m-export').onchange = function () { var v = this.value; this.value = ''; if (v) exportAs(v); };
  $('m-keys').onclick = function () { $('m-keys-box').hidden = !$('m-keys-box').hidden; };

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
    await V.load();
    var blocked = V.setupCard($('m-setup'), 'Per usare le Mappe indica il vault di Obsidian. Ogni mappa è un file nella cartella Socius/mappe, apribile anche da Obsidian. Socius scrive soltanto dentro Socius.', show);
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
  S.onShow.mappe = show;
  window.addEventListener('resize', function () { if (cur && !$('view-mappe').hidden && !fitted) fit(); });
  // quando il margine si apre o si chiude la mappa cambia larghezza: il nodo scelto deve restare in vista
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(function () { if (cur && lay && !editing && !$('view-mappe').hidden) reveal(cur.sel); }).observe($('m-stage'));
  window.addEventListener('beforeunload', function () { if (cur) { clearTimeout(saveTimer); save(); } });

  window.SociusMappeUI = { addQuote: addQuote, fromContraddittore: fromContraddittore, fromGraph: fromGraph, get current() { return cur; }, select: select, change: change, startEdit: startEdit, fit: fit };
})();
