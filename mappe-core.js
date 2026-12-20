/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — nucleo delle mappe: l'albero, le operazioni, la disposizione, la lettura e scrittura
   nel formato JSON Canvas, la scaletta e il documento Word. Non tocca la pagina: gira anche in Node. */
(function (root) {
  'use strict';

  var ROLE = { tesi: 'Tesi', ragione: 'Ragione', obiezione: 'Obiezione', replica: 'Replica', appoggio: 'Appoggio' };
  var ROLE_COLOR = { tesi: '6', ragione: '4', obiezione: '1', replica: '5', appoggio: '3' };   // colori predefiniti di JSON Canvas
  var COLOR_ROLE = { '6': 'tesi', '4': 'ragione', '1': 'obiezione', '5': 'replica', '3': 'appoggio' };
  /* Ciò che un nodo può portare oltre al testo: viaggia nel campo «socius» del file. */
  var KEYS = ['role', 'note', 'ref', 'collapsed', 'proposed', 'link', 'color', 'shape', 'tags', 'marks', 'task', 'sticker', 'image', 'boundary', 'summary', 'off'];
  var LAYOUTS = { destra: 'A destra', lati: 'Sui due lati', basso: 'Ad albero, verso il basso', tempo: 'Linea del tempo' };
  var SHAPES = { rettangolo: 'Rettangolo', arrotondato: 'Arrotondato', pillola: 'Pillola', ellisse: 'Ellisse', rombo: 'Rombo', esagono: 'Esagono', linea: 'Solo una linea', nota: 'Foglietto' };

  function uid() {
    var s = '';
    for (var i = 0; i < 16; i++) s += Math.floor(Math.random() * 16).toString(16);
    return s;
  }
  function node(text, props) {
    var n = { id: uid(), text: text || '', children: [] };
    if (props) Object.keys(props).forEach(function (k) { if (props[k] != null) n[k] = props[k]; });
    return n;
  }
  function newMap(title, kind) {
    var r = node(title || 'Nuova mappa');
    if (kind === 'argomento') r.role = 'tesi';
    return { kind: kind || 'idee', root: r, cross: [] };
  }

  // ------------------------------------------------------------------ albero
  function find(map, id) {
    var out = null;
    (function rec(n, parent, index, depth) {
      if (out) return;
      if (n.id === id) { out = { node: n, parent: parent, index: index, depth: depth }; return; }
      for (var i = 0; i < n.children.length; i++) rec(n.children[i], n, i, depth + 1);
    })(map.root, null, 0, 0);
    return out;
  }
  function walk(map, fn) {
    (function rec(n, parent, depth) {
      fn(n, parent, depth);
      n.children.forEach(function (c) { rec(c, n, depth + 1); });
    })(map.root, null, 0);
  }
  function count(map) { var c = 0; walk(map, function () { c++; }); return c; }
  function isInside(map, id, ancestorId) {
    var a = find(map, ancestorId);
    if (!a) return false;
    var hit = false;
    (function rec(n) { if (n.id === id) hit = true; n.children.forEach(rec); })(a.node);
    return hit;
  }
  /* Nodi visibili, nell'ordine in cui si leggono: i rami chiusi nascondono i discendenti. */
  function visible(map) {
    var out = [];
    (function rec(n, parent, depth) {
      out.push({ node: n, parent: parent, depth: depth });
      if (!n.collapsed) n.children.forEach(function (c) { rec(c, n, depth + 1); });
    })(map.root, null, 0);
    return out;
  }

  /* Nelle mappe argomentative il ruolo di un ramo nuovo segue da quello del genitore. */
  function defaultRole(kind, parentRole) {
    if (kind !== 'argomento') return null;
    if (parentRole === 'tesi') return 'ragione';
    if (parentRole === 'ragione') return 'obiezione';
    if (parentRole === 'obiezione') return 'replica';
    if (parentRole === 'replica') return 'obiezione';
    if (parentRole === 'appoggio') return 'appoggio';
    return 'ragione';
  }

  function addChild(map, parentId, text, props) {
    var f = find(map, parentId);
    if (!f) return null;
    var n = node(text, props);
    if (!n.role) { var r = defaultRole(map.kind, f.node.role); if (r) n.role = r; }
    f.node.children.push(n);
    f.node.collapsed = false;
    return n;
  }
  function addSibling(map, id, text, props) {
    var f = find(map, id);
    if (!f) return null;
    if (!f.parent) return addChild(map, id, text, props);
    var n = node(text, props);
    if (!n.role && map.kind === 'argomento') n.role = f.node.role || defaultRole(map.kind, f.parent.role);
    f.parent.children.splice(f.index + 1, 0, n);
    return n;
  }
  /* Toglie un nodo con tutto il suo ramo. Restituisce il nodo da scegliere dopo. */
  function remove(map, id) {
    var f = find(map, id);
    if (!f || !f.parent) return null;
    var gone = {};
    (function rec(n) { gone[n.id] = 1; n.children.forEach(rec); })(f.node);
    f.parent.children.splice(f.index, 1);
    map.cross = (map.cross || []).filter(function (c) { return !gone[c.from] && !gone[c.to]; });
    return f.parent.children[f.index] || f.parent.children[f.index - 1] || f.parent;
  }
  function moveBy(map, id, delta) {
    var f = find(map, id);
    if (!f || !f.parent) return false;
    var to = f.index + delta;
    if (to < 0 || to >= f.parent.children.length) return false;
    f.parent.children.splice(f.index, 1);
    f.parent.children.splice(to, 0, f.node);
    return true;
  }
  /* Rientra: il nodo diventa ultimo figlio del fratello che lo precede. */
  function indent(map, id) {
    var f = find(map, id);
    if (!f || !f.parent || f.index === 0) return false;
    var prev = f.parent.children[f.index - 1];
    f.parent.children.splice(f.index, 1);
    prev.children.push(f.node);
    prev.collapsed = false;
    return true;
  }
  /* Esce di un livello: il nodo diventa fratello successivo del proprio genitore. */
  function outdent(map, id) {
    var f = find(map, id);
    if (!f || !f.parent) return false;
    var p = find(map, f.parent.id);
    if (!p.parent) return false;
    f.parent.children.splice(f.index, 1);
    p.parent.children.splice(p.index + 1, 0, f.node);
    return true;
  }
  function reparent(map, id, newParentId) {
    if (id === newParentId || isInside(map, newParentId, id)) return false;
    var f = find(map, id), t = find(map, newParentId);
    if (!f || !f.parent || !t) return false;
    f.parent.children.splice(f.index, 1);
    t.node.children.push(f.node);
    t.node.collapsed = false;
    return true;
  }
  function clone(map) { return JSON.parse(JSON.stringify(map)); }

  // ------------------------------------------------------------------ disposizione
  /* Quattro disposizioni dello stesso albero. `measure(node)` restituisce { w, h }.
     opts: layout (altrimenti quella della mappa), root (per mostrare un solo ramo), all (ignora i rami chiusi).
     Restituisce { pos: { id: { x, y, w, h, dir, from } }, width, height }.
     dir dice da che parte arriva il ramo: 'r' da sinistra, 'l' da destra, 'd' dall'alto, 'time' lungo la linea, 'list' in elenco. */
  function layout(map, measure, opts) {
    opts = opts || {};
    var mode = opts.layout || map.layout || 'destra';
    var top = opts.root || map.root;
    var gapX = opts.gapX || 64, gapY = opts.gapY || 14, PAD = 12;
    var pos = {}, size = {}, tmp = {};
    function kids(n) { return (opts.all || !n.collapsed || n === top) ? n.children : []; }
    function sz(n) { return size[n.id] || (size[n.id] = measure(n)); }
    function pad(n) { return n.boundary && n !== top ? PAD : 0; }

    // albero orizzontale: l'ingombro si misura in verticale
    function hSpan(n, list) {
      var m = sz(n), total = 0;
      (list || kids(n)).forEach(function (c, i) { total += hSpan(c) + (i ? gapY : 0); });
      tmp[n.id] = { kids: total, span: Math.max(m.h, total) + 2 * pad(n) };
      return tmp[n.id].span;
    }
    function hPlace(n, edge, topY, dir, from) {
      var m = sz(n), t = tmp[n.id], inner = t.span - 2 * pad(n);
      var x = dir > 0 ? edge : edge - m.w;
      pos[n.id] = { x: x, y: topY + pad(n) + (inner - m.h) / 2, w: m.w, h: m.h, dir: dir > 0 ? 'r' : 'l', from: from };
      var y = topY + pad(n) + (inner - t.kids) / 2;
      var next = dir > 0 ? x + m.w + gapX : x - gapX;
      kids(n).forEach(function (c) { hPlace(c, next, y, dir, n.id); y += tmp[c.id].span + gapY; });
    }
    function block(list) { var t = 0; list.forEach(function (c, i) { t += hSpan(c) + (i ? gapY : 0); }); return t; }

    // albero verticale: l'ingombro si misura in orizzontale
    function vSpan(n) {
      var m = sz(n), total = 0;
      kids(n).forEach(function (c, i) { total += vSpan(c) + (i ? 22 : 0); });
      tmp[n.id] = { kids: total, span: Math.max(m.w, total) + 2 * pad(n) };
      return tmp[n.id].span;
    }
    function vPlace(n, left, y, from) {
      var m = sz(n), t = tmp[n.id], inner = t.span - 2 * pad(n);
      pos[n.id] = { x: left + pad(n) + (inner - m.w) / 2, y: y, w: m.w, h: m.h, dir: 'd', from: from };
      var x = left + pad(n) + (inner - t.kids) / 2, rowH = 0;
      kids(n).forEach(function (c) { rowH = Math.max(rowH, sz(c).h); });
      kids(n).forEach(function (c) { vPlace(c, x, y + m.h + 46, n.id); x += tmp[c.id].span + 22; });
    }

    // elenco rientrato sotto una tappa della linea del tempo
    function listPlace(n, x, y, from) {
      var m = sz(n);
      pos[n.id] = { x: x, y: y, w: m.w, h: m.h, dir: 'list', from: from };
      var bottom = y + m.h, right = x + m.w;
      kids(n).forEach(function (c) { var r = listPlace(c, x + 22, bottom + 9, n.id); bottom = r.bottom; right = Math.max(right, r.right); });
      return { bottom: bottom, right: right };
    }

    if (mode === 'basso') { vSpan(top); vPlace(top, 0, 0, null); }
    else if (mode === 'tempo') {
      var rm = sz(top), ch = kids(top), rowH = rm.h;
      ch.forEach(function (c) { rowH = Math.max(rowH, sz(c).h); });
      pos[top.id] = { x: 0, y: (rowH - rm.h) / 2, w: rm.w, h: rm.h, dir: 'r', from: null };
      var x = rm.w + 56, prev = top.id;
      ch.forEach(function (c) {
        var m = sz(c);
        pos[c.id] = { x: x, y: (rowH - m.h) / 2, w: m.w, h: m.h, dir: 'time', from: prev };
        var right = x + m.w, bottom = rowH + 4;
        kids(c).forEach(function (g) { var r = listPlace(g, x + 14, bottom + 10, c.id); bottom = r.bottom; right = Math.max(right, r.right); });
        prev = c.id;
        x = right + 48;
      });
    }
    else if (mode === 'lati') {
      var all = kids(top), half = Math.ceil(all.length / 2);
      var R = all.slice(0, half), L = all.slice(half);
      var hr = block(R), hl = block(L), m0 = sz(top);
      var H = Math.max(m0.h, hr, hl);
      pos[top.id] = { x: 0, y: (H - m0.h) / 2, w: m0.w, h: m0.h, dir: 'r', from: null };
      var y = (H - hr) / 2;
      R.forEach(function (c) { hPlace(c, m0.w + gapX, y, 1, top.id); y += tmp[c.id].span + gapY; });
      y = (H - hl) / 2;
      L.forEach(function (c) { hPlace(c, -gapX, y, -1, top.id); y += tmp[c.id].span + gapY; });
    }
    else { hSpan(top); hPlace(top, 0, 0, 1, null); }

    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    Object.keys(pos).forEach(function (id) { var p = pos[id]; minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x + p.w); maxY = Math.max(maxY, p.y + p.h); });
    Object.keys(pos).forEach(function (id) { pos[id].x -= minX; pos[id].y -= minY; });
    // posizioni libere: lo scarto di un nodo rispetto al posto che gli darebbe la disposizione, portato anche dai suoi rami
    var free = false;
    if (!opts.auto) (function shift(n, dx, dy, isTop) {
      var p = pos[n.id]; if (!p) return;
      if (!isTop && n.off && (n.off.x || n.off.y)) { dx += n.off.x || 0; dy += n.off.y || 0; p.moved = true; free = true; }
      p.x += dx; p.y += dy;
      n.children.forEach(function (c) { shift(c, dx, dy, false); });
    })(top, 0, 0, true);
    var box = { x1: 0, y1: 0, x2: maxX - minX, y2: maxY - minY };
    if (free) Object.keys(pos).forEach(function (id) { var p = pos[id]; box.x1 = Math.min(box.x1, p.x); box.y1 = Math.min(box.y1, p.y); box.x2 = Math.max(box.x2, p.x + p.w); box.y2 = Math.max(box.y2, p.y + p.h); });
    return { pos: pos, width: maxX - minX, height: maxY - minY, layout: mode, box: box, free: free };
  }

  /* Il rettangolo che contiene un nodo e tutti i suoi discendenti disposti. */
  function bbox(n, pos, withSelf) {
    var b = null;
    (function rec(x, self) {
      var p = pos[x.id];
      if (p && self) b = b ? { x1: Math.min(b.x1, p.x), y1: Math.min(b.y1, p.y), x2: Math.max(b.x2, p.x + p.w), y2: Math.max(b.y2, p.y + p.h) } : { x1: p.x, y1: p.y, x2: p.x + p.w, y2: p.y + p.h };
      if (p) x.children.forEach(function (c) { rec(c, true); });
    })(n, withSelf !== false);
    return b;
  }

  // ------------------------------------------------------------------ fonti
  function refLabel(ref) {
    if (!ref) return '';
    return ref.label || ref.name || '';
  }
  function refUrl(ref) {
    var q = [];
    if (ref.pos != null) q.push('pos=' + ref.pos);
    if (ref.len != null) q.push('len=' + ref.len);
    return 'socius://' + ref.type + '/' + encodeURIComponent(ref.key || '') + (q.length ? '?' + q.join('&') : '');
  }
  function parseRefUrl(url, label) {
    var m = /^socius:\/\/([a-z]+)\/([^?]*)(?:\?(.*))?$/.exec(url);
    if (!m) return null;
    var ref = { type: m[1], key: decodeURIComponent(m[2]), label: label };
    (m[3] || '').split('&').forEach(function (kv) { var p = kv.split('='); if (p[0] === 'pos' || p[0] === 'len') ref[p[0]] = Number(p[1]); });
    return ref;
  }

  // ------------------------------------------------------------------ JSON Canvas
  /* La mappa è salvata come file .canvas, il formato aperto delle lavagne di Obsidian.
     La struttura dell'albero viaggia in due modi: nel campo «socius» di ogni nodo (preciso) e negli archi
     (leggibile da chiunque). Fonte e nota stanno anche nel testo del nodo, così sopravvivono
     se un altro programma scarta i campi che non conosce. */
  function toCanvas(map, pos) {
    var nodes = [], edges = [];
    walk(map, function (n, parent) {
      var p = pos[n.id] || { x: 0, y: 0, w: 220, h: 60 };
      var text = n.text;
      if (n.note) text += '\n\n' + n.note;
      if (n.ref) text += '\n\n[Fonte: ' + refLabel(n.ref).replace(/[\[\]]/g, '') + '](' + refUrl(n.ref) + ')';
      var c = { id: n.id, type: 'text', text: text, x: Math.round(p.x), y: Math.round(p.y), width: Math.round(p.w), height: Math.round(p.h) };
      if (n.role && ROLE_COLOR[n.role]) c.color = ROLE_COLOR[n.role];
      var meta = { parent: parent ? parent.id : null, order: parent ? parent.children.indexOf(n) : 0, text: n.text };
      KEYS.forEach(function (k) { if (n[k] && !(Array.isArray(n[k]) && !n[k].length)) meta[k] = n[k]; });
      c.socius = meta;
      nodes.push(c);
      if (parent) {
        var dir = (pos[n.id] && pos[n.id].dir) || 'r';
        var sides = dir === 'l' ? ['left', 'right'] : dir === 'd' ? ['bottom', 'top'] : dir === 'list' ? ['bottom', 'left'] : ['right', 'left'];
        var e = { id: 'e' + n.id, fromNode: parent.id, fromSide: sides[0], toNode: n.id, toSide: sides[1] };
        if (n.link) e.label = n.link;
        edges.push(e);
      }
    });
    (map.cross || []).forEach(function (x) {
      var e = { id: x.id || ('x' + uid()), fromNode: x.from, toNode: x.to, toEnd: 'arrow', socius: { cross: true } };
      if (x.label) e.label = x.label;
      edges.push(e);
    });
    var top = { v: 2, kind: map.kind };
    if (map.layout && map.layout !== 'destra') top.layout = map.layout;
    if (map.theme) top.theme = map.theme;
    if (map.tags && map.tags.length) top.tags = map.tags;
    if (map.origin && map.origin.name) top.origin = map.origin;
    return { nodes: nodes, edges: edges, socius: top };
  }

  function splitText(text) {
    var out = { text: text || '', note: '', ref: null };
    var m = /\n\n\[Fonte: ([^\]]*)\]\((socius:\/\/[^)\s]+)\)\s*$/.exec(out.text);
    if (m) { out.ref = parseRefUrl(m[2], m[1]); out.text = out.text.slice(0, m.index); }
    var i = out.text.indexOf('\n\n');
    if (i !== -1) { out.note = out.text.slice(i + 2).trim(); out.text = out.text.slice(0, i); }
    return out;
  }

  function fromCanvas(obj, fallbackTitle) {
    var raw = (obj && obj.nodes) || [], edges = (obj && obj.edges) || [];
    var kind = (obj && obj.socius && obj.socius.kind) || 'idee';
    if (!raw.length) return newMap(fallbackTitle, kind);
    var byId = {}, meta = {};
    raw.forEach(function (c) {
      if (c.type && c.type !== 'text' && c.type !== 'file' && c.type !== 'link') return;
      var m = c.socius || null;
      var n = { id: String(c.id), text: '', children: [] };
      if (m && typeof m.text === 'string') {
        n.text = m.text;
        KEYS.forEach(function (k) { if (m[k]) n[k] = m[k]; });
      } else {
        var s = splitText(c.type === 'file' ? String(c.file || '') : c.type === 'link' ? String(c.url || '') : String(c.text || ''));
        n.text = s.text; if (s.note) n.note = s.note; if (s.ref) n.ref = s.ref;
        if (c.color && COLOR_ROLE[c.color] && kind === 'argomento') n.role = COLOR_ROLE[c.color];
      }
      byId[n.id] = n;
      meta[n.id] = { parent: m ? m.parent : undefined, order: m ? m.order : undefined, y: c.y || 0, x: c.x || 0 };
    });
    var cross = [], parentOf = {};
    // vero se, risalendo dai genitori di `from`, si incontra `to`: quell'arco chiuderebbe un ciclo
    function climbs(from, to) { for (var x = from, i = 0; x && i < 10000; x = parentOf[x], i++) if (x === to) return true; return false; }
    var haveMeta = Object.keys(meta).every(function (id) { return meta[id].parent !== undefined; });
    edges.forEach(function (e) {
      var a = String(e.fromNode), b = String(e.toNode);
      if (!byId[a] || !byId[b] || a === b) return;
      var isCross = (e.socius && e.socius.cross) || (haveMeta ? meta[b].parent !== a : (parentOf[b] !== undefined || climbs(a, b)));
      if (isCross) cross.push({ id: String(e.id || ('x' + uid())), from: a, to: b, label: e.label || '' });
      else { parentOf[b] = a; if (e.label && !byId[b].link) byId[b].link = e.label; }
    });
    if (haveMeta) Object.keys(meta).forEach(function (id) { parentOf[id] = meta[id].parent; });
    // la radice: il nodo senza genitore (il più a sinistra, se più d'uno)
    var roots = Object.keys(byId).filter(function (id) { return !parentOf[id] || !byId[parentOf[id]]; });
    if (!roots.length) {   // solo cicli: si prende il nodo più a sinistra e lo si libera dal genitore
      roots = Object.keys(byId).sort(function (a, b) { return meta[a].x - meta[b].x || meta[a].y - meta[b].y; }).slice(0, 1);
      parentOf[roots[0]] = null;
    }
    roots.sort(function (a, b) { return meta[a].x - meta[b].x || meta[a].y - meta[b].y; });
    var rootNode = byId[roots[0]];
    Object.keys(byId).forEach(function (id) {
      if (id === rootNode.id) return;
      var p = byId[parentOf[id]];
      // un ciclo, o un nodo rimasto solo, viene appeso alla radice
      if (!p || roots.indexOf(id) > 0) p = rootNode;
      p.children.push(byId[id]);
    });
    (function sort(n, seen) {
      if (seen[n.id]) { n.children = []; return; }
      seen[n.id] = 1;
      n.children.sort(function (a, b) {
        var oa = meta[a.id].order, ob = meta[b.id].order;
        if (oa !== undefined && ob !== undefined && oa !== ob) return oa - ob;
        return meta[a.id].y - meta[b.id].y;
      });
      n.children.forEach(function (c) { sort(c, seen); });
    })(rootNode, {});
    var map = { kind: kind, root: rootNode, cross: cross };
    var top = (obj && obj.socius) || {};
    if (top.layout && LAYOUTS[top.layout]) map.layout = top.layout;
    if (top.theme) map.theme = String(top.theme);
    if (Array.isArray(top.tags)) map.tags = top.tags.filter(function (t) { return t && t.id && t.name; });
    if (top.origin && top.origin.name) map.origin = { type: String(top.origin.type || 'file'), key: top.origin.key || null, name: String(top.origin.name) };
    // ciò che non è raggiungibile dalla radice (per un ciclo) non va perduto
    var reach = {};
    walk(map, function (n) { reach[n.id] = 1; });
    Object.keys(byId).forEach(function (id) { if (!reach[id]) { byId[id].children = byId[id].children.filter(function (c) { return !reach[c.id]; }); rootNode.children.push(byId[id]); walk({ root: byId[id] }, function (n) { reach[n.id] = 1; }); } });
    if (kind === 'argomento' && !rootNode.role) rootNode.role = 'tesi';
    return map;
  }

  // ------------------------------------------------------------------ scaletta
  function toOutline(map) {
    var lines = ['# ' + map.root.text.replace(/\n/g, ' '), ''];
    if (map.root.note) lines.push(map.root.note, '');
    (function rec(n, depth) {
      n.children.forEach(function (c) {
        if (c.proposed) return;
        var pad = new Array(depth + 1).join('  ');
        var head = (c.role && c.role !== 'tesi' ? ROLE[c.role] + ': ' : '') + (c.link ? '(' + c.link + ') ' : '') + c.text.replace(/\n/g, ' ');
        if (c.ref) head += ' — fonte: ' + refLabel(c.ref);
        lines.push(pad + '- ' + head);
        if (c.note) c.note.split('\n').forEach(function (l) { lines.push(pad + '  ' + l); });
        rec(c, depth + 1);
      });
    })(map.root, 0);
    return lines.join('\n') + '\n';
  }

  // ------------------------------------------------------------------ Word
  var CRC = null;
  function crc32(bytes) {
    if (!CRC) { CRC = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); CRC[n] = c >>> 0; } }
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) crc = CRC[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  /* Archivio ZIP senza compressione: basta per un documento di solo testo. files: [{ name, text }] */
  function zip(files) {
    var enc = new TextEncoder();
    var parts = [], central = [], offset = 0;
    function u16(v) { return [v & 255, (v >>> 8) & 255]; }
    function u32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
    files.forEach(function (f) {
      var name = enc.encode(f.name), data = f.bytes || enc.encode(f.text), crc = crc32(data);
      var head = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0));
      parts.push(new Uint8Array(head), name, data);
      central.push({ name: name, crc: crc, size: data.length, offset: offset });
      offset += head.length + name.length + data.length;
    });
    var cdStart = offset, cdSize = 0;
    central.forEach(function (c) {
      var h = [].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(c.crc), u32(c.size), u32(c.size), u16(c.name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(c.offset));
      parts.push(new Uint8Array(h), c.name);
      cdSize += h.length + c.name.length;
    });
    parts.push(new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(central.length), u16(central.length), u32(cdSize), u32(cdStart), u16(0))));
    var total = parts.reduce(function (a, p) { return a + p.length; }, 0);
    var out = new Uint8Array(total), at = 0;
    parts.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }
  function xml(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  /* La mappa come scaletta in Word: Garamond, A4, giustificato; i primi tre livelli sono titoli. */
  function docx(map) {
    function p(text, style, opts) {
      opts = opts || {};
      var ppr = (style ? '<w:pStyle w:val="' + style + '"/>' : '') + (opts.indent ? '<w:ind w:left="' + opts.indent + '"/>' : '');
      var rpr = opts.italic ? '<w:rPr><w:i/></w:rPr>' : '';
      var runs = String(text).split('\n').map(function (line, i) { return (i ? '<w:r><w:br/></w:r>' : '') + '<w:r>' + rpr + '<w:t xml:space="preserve">' + xml(line) + '</w:t></w:r>'; }).join('');
      return '<w:p>' + (ppr ? '<w:pPr>' + ppr + '</w:pPr>' : '') + runs + '</w:p>';
    }
    var body = [p(map.root.text, 'Title')];
    if (map.root.note) body.push(p(map.root.note));
    (function rec(n, depth) {
      n.children.forEach(function (c) {
        if (c.proposed) return;
        var head = (c.role && c.role !== 'tesi' ? ROLE[c.role] + ' — ' : '') + c.text;
        if (depth <= 3) body.push(p(head, 'Heading' + depth));
        else body.push(p('– ' + head, null, { indent: 360 * (depth - 3) }));
        if (c.link) body.push(p('Legame: ' + c.link, null, { italic: true }));
        if (c.note) body.push(p(c.note));
        if (c.ref) body.push(p('Fonte: ' + refLabel(c.ref), null, { italic: true }));
        rec(c, depth + 1);
      });
    })(map.root, 1);
    var W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    var font = '<w:rFonts w:ascii="Garamond" w:hAnsi="Garamond" w:cs="Garamond"/>';
    function heading(id, name, size, level) {
      return '<w:style w:type="paragraph" w:styleId="' + id + '"><w:name w:val="' + name + '"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
        '<w:pPr><w:keepNext/><w:spacing w:before="' + (level === 0 ? 0 : 280) + '" w:after="120"/><w:jc w:val="left"/>' + (level ? '<w:outlineLvl w:val="' + (level - 1) + '"/>' : '') + '</w:pPr>' +
        '<w:rPr>' + font + (level === 3 ? '<w:i/>' : '<w:b/>') + '<w:sz w:val="' + size + '"/><w:szCs w:val="' + size + '"/></w:rPr></w:style>';
    }
    var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ' + W + '>' +
      '<w:docDefaults><w:rPrDefault><w:rPr>' + font + '<w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="it-IT"/></w:rPr></w:rPrDefault>' +
      '<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="360" w:lineRule="auto"/><w:jc w:val="both"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
      heading('Title', 'Title', 40, 0) + heading('Heading1', 'heading 1', 32, 1) + heading('Heading2', 'heading 2', 28, 2) + heading('Heading3', 'heading 3', 26, 3) + '</w:styles>';
    var document = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + W + '><w:body>' + body.join('') +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>';
    return zip([
      { name: '[Content_Types].xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>' },
      { name: '_rels/.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
      { name: 'word/_rels/document.xml.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { name: 'word/document.xml', text: document },
      { name: 'word/styles.xml', text: styles }
    ]);
  }

  var api = { ROLE: ROLE, uid: uid, node: node, newMap: newMap, find: find, walk: walk, count: count, isInside: isInside, visible: visible, defaultRole: defaultRole,
    addChild: addChild, addSibling: addSibling, remove: remove, moveBy: moveBy, indent: indent, outdent: outdent, reparent: reparent, clone: clone,
    layout: layout, bbox: bbox, KEYS: KEYS, LAYOUTS: LAYOUTS, SHAPES: SHAPES, xml: xml, crc32: crc32, toCanvas: toCanvas, fromCanvas: fromCanvas, toOutline: toOutline, docx: docx, zip: zip, refLabel: refLabel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SociusMappe = api;
})(typeof self !== 'undefined' ? self : this);
