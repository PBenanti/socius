/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — Mappe, il resto: importare da altri programmi, esportare (immagine, SVG, PDF, Markdown, OPML, Word),
   presentare ramo per ramo, ricavare una mappa da un testo, dettare una mappa. */
(function () {
  'use strict';

  var S = window.Socius, Core = window.SociusCore, M = window.SociusMappe, UI = window.SociusMappeUI, V = window.SociusVault, Model = window.SociusModel;
  if (!S || !M || !UI || !UI._) return;
  var U = UI._;
  var $ = function (id) { return document.getElementById(id); };
  var el = S.el;
  function cur() { return UI.current; }

  function download(bytes, name, type) {
    var blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type: type });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  function title() { return cur().file.replace(/\.canvas$/i, ''); }

  // ------------------------------------------------------------------ archivi ZIP (per i file .xmind)
  async function unzip(buf) {
    var b = new Uint8Array(buf), dv = new DataView(buf), out = {};
    var eocd = -1;
    for (var i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('non è un archivio leggibile');
    var count = dv.getUint16(eocd + 10, true), at = dv.getUint32(eocd + 16, true);
    var dec = new TextDecoder();
    for (var k = 0; k < count; k++) {
      if (dv.getUint32(at, true) !== 0x02014b50) break;
      var method = dv.getUint16(at + 10, true), csize = dv.getUint32(at + 20, true);
      var nl = dv.getUint16(at + 28, true), xl = dv.getUint16(at + 30, true), cl = dv.getUint16(at + 32, true), off = dv.getUint32(at + 42, true);
      var name = dec.decode(b.subarray(at + 46, at + 46 + nl));
      var lnl = dv.getUint16(off + 26, true), lxl = dv.getUint16(off + 28, true);
      var data = b.subarray(off + 30 + lnl + lxl, off + 30 + lnl + lxl + csize);
      if (method === 0) out[name] = data;
      else if (method === 8) {
        if (typeof DecompressionStream !== 'function') throw new Error('questo browser non sa aprire archivi compressi');
        out[name] = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      }
      at += 46 + nl + xl + cl;
    }
    return out;
  }

  // ------------------------------------------------------------------ importare
  async function importFile(file) {
    var name = file.name, base = name.replace(/\.[^.]+$/, ''), ext = (name.split('.').pop() || '').toLowerCase();
    var map;
    if (ext === 'xmind') {
      var files = await unzip(await file.arrayBuffer());
      var dec = new TextDecoder();
      if (files['content.json']) map = M.fromXmindJson(JSON.parse(dec.decode(files['content.json'])), base);
      else if (files['content.xml']) map = M.fromXmindXml(dec.decode(files['content.xml']), base);
      else throw new Error('nel file Xmind non trovo il contenuto');
    } else {
      var text = await file.text();
      if (ext === 'mm') map = M.fromFreeMind(text, base);
      else if (ext === 'opml' || (ext === 'xml' && /<opml/i.test(text))) map = M.fromOPML(text, base);
      else if (ext === 'canvas' || ext === 'json') map = M.fromCanvas(JSON.parse(text), base);
      else map = M.fromOutlineText(text, base);
    }
    return { map: map, title: base };
  }
  function pickImport() {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xmind,.mm,.opml,.md,.markdown,.txt,.canvas,.json,.xml';
    inp.onchange = async function () {
      var f = inp.files[0]; if (!f) return;
      try {
        var got = await importFile(f);
        await U.save();
        await U.createMap(U.shortText(got.map.root.text, 60) || got.title, got.map.kind, got.map);
        afterCreate();
        U.msg('ok', 'Importata «' + f.name + '»: ' + S.plural(M.count(got.map), 'nodo', 'nodi') + '. È una copia: il file d\'origine non viene toccato.');
      } catch (e) { U.msg('ko', 'Importazione non riuscita: ' + S.errText(e)); }
    };
    inp.click();
  }
  function afterCreate() { /* la mappa nuova è già aperta */ }

  // ------------------------------------------------------------------ la mappa come disegno: dallo schermo a una lista di segni
  /* Legge nodi, rami, riquadri e riepiloghi così come sono disegnati e li restituisce in coordinate della mappa:
     lo stesso elenco serve per l'immagine, per l'SVG e per il PDF. */
  function scene() {
    var c = cur(), lay = U.lay, z = c.zoom;
    var world = $('m-world').getBoundingClientRect();
    var b = lay.bounds, pad = 36;
    var ox = pad - b.x1, oy = pad - b.y1;
    var prims = [];
    var sheet = getComputedStyle($('m-stage')).backgroundColor;
    function rel(r) { return { x: (r.left - world.left) / z + ox, y: (r.top - world.top) / z + oy, w: r.width / z, h: r.height / z }; }
    function visible(col) { return col && col !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(col); }
    function radius(cs, r) { var v = cs.borderTopLeftRadius; return /%/.test(v) ? Math.min(r.w, r.h) * parseFloat(v) / 100 : Math.min(parseFloat(v) || 0, r.h / 2, r.w / 2); }
    function fontOf(cs) { return { font: cs.fontStyle + ' ' + cs.fontWeight + ' ' + (parseFloat(cs.fontSize)) + 'px ' + cs.fontFamily, size: parseFloat(cs.fontSize), family: cs.fontFamily, weight: cs.fontWeight, style: cs.fontStyle }; }
    /* Le righe di un testo così come il browser le ha mandate a capo. */
    function lines(node) {
      var out = [], range = document.createRange();
      var walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null);
      var t;
      while ((t = walker.nextNode())) {
        var cs = getComputedStyle(t.parentElement), f = fontOf(cs);
        var re = /\S+\s*/g, m, line = null;
        while ((m = re.exec(t.data)) !== null) {
          range.setStart(t, m.index); range.setEnd(t, m.index + m[0].replace(/\s+$/, '').length);
          var rs = range.getClientRects(); if (!rs.length) continue;
          var r = rs[0];
          if (line && Math.abs(r.top - line.top) < 3) { line.text += m[0]; line.right = r.right; }
          else { if (line) out.push(line); line = { text: m[0], top: r.top, left: r.left, right: r.right, height: r.height, color: cs.color, f: f, strike: /line-through/.test(cs.textDecorationLine) }; }
        }
        if (line) out.push(line);
      }
      return out;
    }
    function textOf(node) {
      lines(node).forEach(function (l) {
        var r = rel({ left: l.left, top: l.top, width: l.right - l.left, height: l.height });
        prims.push({ t: 'text', x: r.x, y: r.y + r.h / 2, s: l.text.replace(/\s+$/, ''), font: l.f, color: l.color, w: r.w, strike: l.strike });
      });
    }
    function chip(e) {
      var cs = getComputedStyle(e), r = rel(e.getBoundingClientRect());
      if (visible(cs.backgroundColor) || parseFloat(cs.borderTopWidth)) prims.push({ t: 'rect', x: r.x, y: r.y, w: r.w, h: r.h, r: radius(cs, r), fill: visible(cs.backgroundColor) ? cs.backgroundColor : null, stroke: parseFloat(cs.borderTopWidth) ? cs.borderTopColor : null, lw: parseFloat(cs.borderTopWidth) || 0 });
      textOf(e);
    }

    // rami, riquadri, graffe
    Array.prototype.forEach.call($('m-edges').children, function (e) {
      var cs = getComputedStyle(e);
      if (e.tagName === 'path' && !e.classList.contains('mhit')) {
        var dash = cs.strokeDasharray && cs.strokeDasharray !== 'none' ? cs.strokeDasharray.split(/[ ,]+/).map(parseFloat) : null;
        prims.push({ t: 'path', d: e.getAttribute('d'), stroke: cs.stroke, lw: parseFloat(cs.strokeWidth) || 1.5, dash: dash, alpha: parseFloat(cs.opacity), dx: ox, dy: oy, arrow: e.classList.contains('mcross') });
      } else if (e.tagName === 'rect') {
        prims.push({ t: 'rect', x: +e.getAttribute('x') + ox, y: +e.getAttribute('y') + oy, w: +e.getAttribute('width'), h: +e.getAttribute('height'), r: 10, fill: visible(cs.fill) ? cs.fill : null, fillAlpha: parseFloat(cs.fillOpacity), stroke: cs.stroke, lw: parseFloat(cs.strokeWidth) || 1, dash: [6, 4] });
      } else if (e.tagName === 'text') {
        var f = fontOf(cs), anchor = e.getAttribute('text-anchor') || 'middle';
        prims.push({ t: 'text', x: +e.getAttribute('x') + ox, y: +e.getAttribute('y') + oy - f.size * 0.32, s: e.textContent, font: f, color: cs.fill, anchor: anchor, halo: sheet });
      }
    });
    Array.prototype.forEach.call($('m-over').querySelectorAll('.msum'), function (e) { chip(e); });

    // nodi
    Array.prototype.forEach.call($('m-nodes').children, function (d) {
      var cs = getComputedStyle(d), r = rel(d.getBoundingClientRect());
      var alpha = parseFloat(cs.opacity);
      var start = prims.length;
      var shape = (/shape-(\w+)/.exec(d.className) || [])[1] || 'rettangolo';
      var bg = visible(cs.backgroundColor) ? cs.backgroundColor : null;
      var before = getComputedStyle(d, '::before');
      if ((shape === 'rombo' || shape === 'esagono') && visible(before.backgroundColor)) bg = before.backgroundColor;
      var lw = parseFloat(cs.borderTopWidth) || 0, stroke = lw ? cs.borderTopColor : null;
      var dashed = cs.borderTopStyle === 'dashed' ? [5, 4] : null;
      if (shape === 'ellisse') prims.push({ t: 'ellipse', x: r.x, y: r.y, w: r.w, h: r.h, fill: bg, stroke: stroke, lw: lw, dash: dashed });
      else if (shape === 'rombo') prims.push({ t: 'poly', pts: [[r.x + r.w / 2, r.y], [r.x + r.w, r.y + r.h / 2], [r.x + r.w / 2, r.y + r.h], [r.x, r.y + r.h / 2]], fill: bg || sheet, stroke: stroke || cs.color, lw: 1 });
      else if (shape === 'esagono') prims.push({ t: 'poly', pts: [[r.x + 16, r.y], [r.x + r.w - 16, r.y], [r.x + r.w, r.y + r.h / 2], [r.x + r.w - 16, r.y + r.h], [r.x + 16, r.y + r.h], [r.x, r.y + r.h / 2]], fill: bg || sheet, stroke: stroke || cs.color, lw: 1 });
      else if (shape === 'linea') prims.push({ t: 'path', d: 'M' + r.x + ' ' + (r.y + r.h) + ' H' + (r.x + r.w), stroke: cs.borderBottomColor, lw: parseFloat(cs.borderBottomWidth) || 2, dx: 0, dy: 0 });
      else {
        prims.push({ t: 'rect', x: r.x, y: r.y, w: r.w, h: r.h, r: radius(cs, r), fill: bg, stroke: stroke, lw: lw, dash: dashed });
        var lwL = parseFloat(cs.borderLeftWidth) || 0;
        if (lwL > lw + 0.5) prims.push({ t: 'rect', x: r.x, y: r.y, w: lwL, h: r.h, r: Math.min(2, radius(cs, r)), fill: cs.borderLeftColor, stroke: null, lw: 0 });
      }
      Array.prototype.forEach.call(d.querySelectorAll('img.mimg'), function (im) { var ir = rel(im.getBoundingClientRect()); prims.push({ t: 'image', x: ir.x, y: ir.y, w: ir.w, h: ir.h, el: im, src: im.src }); });
      Array.prototype.forEach.call(d.querySelectorAll('.msticker, .mrole, .mtext'), textOf);
      Array.prototype.forEach.call(d.querySelectorAll('.mtask, .mmark, .mtag, .mref, .mnote, .msup'), chip);
      if (alpha < 1) for (var i = start; i < prims.length; i++) prims[i].alpha = (prims[i].alpha == null ? 1 : prims[i].alpha) * alpha;
    });
    return { prims: prims, width: Math.ceil(b.x2 - b.x1 + 2 * pad), height: Math.ceil(b.y2 - b.y1 + 2 * pad), bg: sheet };
  }

  function arrowHead(d, dx, dy) {
    var m = /Q\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*$/.exec(d);
    if (!m) return null;
    var cx = +m[1] + dx, cy = +m[2] + dy, x = +m[3] + dx, y = +m[4] + dy;
    var a = Math.atan2(y - cy, x - cx), s = 9;
    return [[x, y], [x - s * Math.cos(a - 0.4), y - s * Math.sin(a - 0.4)], [x - s * Math.cos(a + 0.4), y - s * Math.sin(a + 0.4)]];
  }

  function paint(sc, scale) {
    var c = document.createElement('canvas');
    c.width = Math.round(sc.width * scale); c.height = Math.round(sc.height * scale);
    var g = c.getContext('2d');
    g.scale(scale, scale);
    g.fillStyle = sc.bg; g.fillRect(0, 0, sc.width, sc.height);
    function rr(p) { g.beginPath(); if (g.roundRect) g.roundRect(p.x, p.y, p.w, p.h, p.r || 0); else g.rect(p.x, p.y, p.w, p.h); }
    function finish(p) {
      if (p.fill) { g.save(); if (p.fillAlpha != null && !isNaN(p.fillAlpha)) g.globalAlpha *= p.fillAlpha; g.fillStyle = p.fill; g.fill(); g.restore(); }
      if (p.stroke && p.lw) { g.strokeStyle = p.stroke; g.lineWidth = p.lw; g.setLineDash(p.dash || []); g.stroke(); g.setLineDash([]); }
    }
    sc.prims.forEach(function (p) {
      g.save();
      g.globalAlpha = p.alpha == null || isNaN(p.alpha) ? 1 : p.alpha;
      if (p.t === 'rect') { rr(p); finish(p); }
      else if (p.t === 'ellipse') { g.beginPath(); g.ellipse(p.x + p.w / 2, p.y + p.h / 2, p.w / 2, p.h / 2, 0, 0, Math.PI * 2); finish(p); }
      else if (p.t === 'poly') { g.beginPath(); p.pts.forEach(function (q, i) { if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); finish(p); }
      else if (p.t === 'path') {
        g.translate(p.dx || 0, p.dy || 0);
        g.strokeStyle = p.stroke; g.lineWidth = p.lw; g.setLineDash(p.dash || []); g.lineCap = 'round';
        g.stroke(new Path2D(p.d)); g.setLineDash([]);
        if (p.arrow) { var h = arrowHead(p.d, 0, 0); if (h) { g.beginPath(); h.forEach(function (q, i) { if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); g.fillStyle = p.stroke; g.fill(); } }
      }
      else if (p.t === 'image') { try { g.drawImage(p.el, p.x, p.y, p.w, p.h); } catch (e) { /* immagine non disegnabile */ } }
      else if (p.t === 'text') {
        g.font = p.font.font; g.textBaseline = 'middle'; g.textAlign = p.anchor === 'middle' ? 'center' : p.anchor === 'end' ? 'right' : 'left';
        if (p.halo) { g.strokeStyle = p.halo; g.lineWidth = 4; g.lineJoin = 'round'; g.strokeText(p.s, p.x, p.y); }
        g.fillStyle = p.color; g.fillText(p.s, p.x, p.y);
        if (p.strike && p.w) { g.strokeStyle = p.color; g.lineWidth = 1; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + p.w, p.y); g.stroke(); }
      }
      g.restore();
    });
    return c;
  }

  function toSvg(sc) {
    var x = M.xml, out = [];
    function n(v) { return Math.round(v * 100) / 100; }
    function attrs(p) {
      var a = ' fill="' + (p.fill ? x(p.fill) : 'none') + '"';
      if (p.fill && p.fillAlpha != null && !isNaN(p.fillAlpha)) a += ' fill-opacity="' + p.fillAlpha + '"';
      if (p.stroke && p.lw) { a += ' stroke="' + x(p.stroke) + '" stroke-width="' + p.lw + '"'; if (p.dash) a += ' stroke-dasharray="' + p.dash.join(' ') + '"'; }
      if (p.alpha != null && !isNaN(p.alpha) && p.alpha < 1) a += ' opacity="' + p.alpha + '"';
      return a;
    }
    sc.prims.forEach(function (p) {
      if (p.t === 'rect') out.push('<rect x="' + n(p.x) + '" y="' + n(p.y) + '" width="' + n(p.w) + '" height="' + n(p.h) + '" rx="' + n(p.r || 0) + '"' + attrs(p) + '/>');
      else if (p.t === 'ellipse') out.push('<ellipse cx="' + n(p.x + p.w / 2) + '" cy="' + n(p.y + p.h / 2) + '" rx="' + n(p.w / 2) + '" ry="' + n(p.h / 2) + '"' + attrs(p) + '/>');
      else if (p.t === 'poly') out.push('<polygon points="' + p.pts.map(function (q) { return n(q[0]) + ',' + n(q[1]); }).join(' ') + '"' + attrs(p) + '/>');
      else if (p.t === 'path') {
        var op = p.alpha != null && !isNaN(p.alpha) && p.alpha < 1 ? ' opacity="' + p.alpha + '"' : '';
        out.push('<path transform="translate(' + n(p.dx || 0) + ' ' + n(p.dy || 0) + ')" d="' + x(p.d) + '" fill="none" stroke="' + x(p.stroke) + '" stroke-width="' + p.lw + '" stroke-linecap="round"' + (p.dash ? ' stroke-dasharray="' + p.dash.join(' ') + '"' : '') + op + '/>');
        if (p.arrow) { var h = arrowHead(p.d, p.dx || 0, p.dy || 0); if (h) out.push('<polygon points="' + h.map(function (q) { return n(q[0]) + ',' + n(q[1]); }).join(' ') + '" fill="' + x(p.stroke) + '"/>'); }
      }
      else if (p.t === 'image') out.push('<image x="' + n(p.x) + '" y="' + n(p.y) + '" width="' + n(p.w) + '" height="' + n(p.h) + '" href="' + x(p.src) + '"/>');
      else if (p.t === 'text') {
        var a = ' x="' + n(p.x) + '" y="' + n(p.y) + '" dominant-baseline="central" text-anchor="' + (p.anchor || 'start') + '" font-family="' + x(p.font.family.replace(/"/g, '\'')) + '" font-size="' + p.font.size + '" font-weight="' + p.font.weight + '"' + (p.font.style !== 'normal' ? ' font-style="' + p.font.style + '"' : '') + (p.strike ? ' text-decoration="line-through"' : '') + (p.alpha != null && p.alpha < 1 ? ' opacity="' + p.alpha + '"' : '');
        if (p.halo) out.push('<text' + a + ' fill="none" stroke="' + x(p.halo) + '" stroke-width="4" stroke-linejoin="round">' + x(p.s) + '</text>');
        out.push('<text' + a + ' fill="' + x(p.color) + '">' + x(p.s) + '</text>');
      }
    });
    return '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="' + sc.width + '" height="' + sc.height + '" viewBox="0 0 ' + sc.width + ' ' + sc.height + '">\n<rect width="100%" height="100%" fill="' + x(sc.bg) + '"/>\n' + out.join('\n') + '\n</svg>\n';
  }

  /* Un PDF di una pagina con la mappa come immagine: basta per stampare e allegare. */
  function pdfFromJpeg(jpeg, wpx, hpx, wpt, hpt) {
    var enc = new TextEncoder(), parts = [], offsets = [], at = 0;
    function push(x) { var u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); at += u.length; }
    function obj(nn, body) { offsets[nn] = at; push(nn + ' 0 obj\n' + body + '\nendobj\n'); }
    push('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + wpt.toFixed(2) + ' ' + hpt.toFixed(2) + '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
    offsets[4] = at;
    push('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + wpx + ' /Height ' + hpx + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>\nstream\n');
    push(jpeg); push('\nendstream\nendobj\n');
    var content = 'q ' + wpt.toFixed(2) + ' 0 0 ' + hpt.toFixed(2) + ' 0 0 cm /Im0 Do Q';
    obj(5, '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream');
    var xref = at;
    push('xref\n0 6\n0000000000 65535 f \n' + [1, 2, 3, 4, 5].map(function (i) { return ('0000000000' + offsets[i]).slice(-10) + ' 00000 n \n'; }).join(''));
    push('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    var out = new Uint8Array(at), o = 0;
    parts.forEach(function (p) { out.set(p, o); o += p.length; });
    return out;
  }
  function blobOf(canvas, type, q) { return new Promise(function (res) { canvas.toBlob(res, type, q); }); }

  /* Prima di disegnare la mappa per l'esportazione la si mostra per intero e senza filtri. */
  async function wholeScene() {
    var c = cur(), keep = { zoom: c.zoom, px: c.px, py: c.py, find: c.find, filterTag: c.filterTag };
    c.find = ''; c.filterTag = null; c.zoom = 1;
    // sempre su fondo chiaro, qualunque sia il tema: un disegno esportato finisce su carta o in un documento
    var rootEl = document.documentElement, theme = rootEl.getAttribute('data-theme');
    rootEl.setAttribute('data-theme', 'light');
    U.render();
    if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (e) { /* si procede comunque */ } }
    var sc = scene();
    if (theme) rootEl.setAttribute('data-theme', theme); else rootEl.removeAttribute('data-theme');
    c.zoom = keep.zoom; c.px = keep.px; c.py = keep.py; c.find = keep.find; c.filterTag = keep.filterTag;
    U.render();
    return sc;
  }

  async function exportAs(what) {
    var c = cur(); if (!c) return;
    var t = title();
    try {
      if (what === 'copia') { await navigator.clipboard.writeText(M.toOutline(c.map)); U.msg('ok', 'Scaletta copiata negli appunti.'); }
      else if (what === 'word') { download(M.docx(c.map), t + ' - scaletta.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'); U.msg('ok', 'Scaletta scaricata come documento Word.'); }
      else if (what === 'bozza') { var d = M.docxDraft(c.map); download(d.bytes, t + ' - bozza.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'); U.msg('ok', 'Bozza scaricata: titoli dai rami, citazioni rientrate, ' + S.plural(d.notes, 'fonte in nota', 'fonti in nota') + ' a piè di pagina.'); }
      else if (what === 'md') { download(M.toMarkdown(c.map), t + '.md', 'text/markdown'); U.msg('ok', 'Mappa scaricata come Markdown.'); }
      else if (what === 'opml') { download(M.toOPML(c.map), t + '.opml', 'text/x-opml'); U.msg('ok', 'Mappa scaricata come OPML, leggibile da altri programmi di mappe e scalette.'); }
      else if (what === 'canvas') { download(JSON.stringify(M.toCanvas(c.map, M.layout(c.map, U.measure, { all: true }).pos), null, '\t'), t + '.canvas', 'application/json'); U.msg('ok', 'File della mappa scaricato.'); }
      else if (what === 'svg') { download(toSvg(await wholeScene()), t + '.svg', 'image/svg+xml'); U.msg('ok', 'Mappa scaricata come SVG, ingrandibile senza perdita.'); }
      else if (what === 'png') { var sc = await wholeScene(); var k = Math.min(2, 8000 / Math.max(sc.width, sc.height)); download(await blobOf(paint(sc, k), 'image/png'), t + '.png'); U.msg('ok', 'Mappa scaricata come immagine.'); }
      else if (what === 'pdf') {
        var s2 = await wholeScene(); var k2 = Math.min(2, 6000 / Math.max(s2.width, s2.height)); var cv = paint(s2, k2);
        var jpg = new Uint8Array(await (await blobOf(cv, 'image/jpeg', 0.92)).arrayBuffer());
        download(pdfFromJpeg(jpg, cv.width, cv.height, s2.width * 0.75, s2.height * 0.75), t + '.pdf', 'application/pdf');
        U.msg('ok', 'Mappa scaricata come PDF di una pagina.');
      }
      else if (what === 'pezzo') {
        if (!V.ready || !window.SociusOfficina || !window.SociusOfficina.create) throw new Error('serve il vault di Obsidian collegato');
        var name = await window.SociusOfficina.create(c.map.root.text, 'Nato dalla mappa [[' + c.file + ']].\n\n' + M.toOutline(c.map));
        U.msg('ok', 'Creato il pezzo Socius/pezzi/' + name + ', con la scaletta nel corpo della nota.');
      }
    } catch (e) { U.msg('ko', 'Non riuscito: ' + S.errText(e)); }
  }

  // ------------------------------------------------------------------ presentare
  var play = null;
  function startPlay() {
    var c = cur(); if (!c) return;
    var top = U.scope();
    var steps = [null].concat(top.children.filter(function (n) { return !n.proposed; }).map(function (n) { return n.id; }));
    if (steps.length > 2) steps.push(null);
    play = { steps: steps, i: 0 };
    U.presenting = true;
    $('view-mappe').classList.add('presenting');
    var v = $('view-mappe');
    var go = function () { U.render(); requestAnimationFrame(function () { requestAnimationFrame(function () { showStep(0); }); }); };
    if (v.requestFullscreen) v.requestFullscreen().then(go, go); else go();
  }
  function showStep(i) {
    if (!play) return;
    play.i = Math.max(0, Math.min(play.steps.length - 1, i));
    var id = play.steps[play.i], lay = U.lay, c = cur();
    var nodes = $('m-nodes').children, inside = {};
    if (id) { var f = M.find(c.map, id); inside[U.scope().id] = 1; (function rec(n) { inside[n.id] = 1; n.children.forEach(rec); })(f.node); }
    Array.prototype.forEach.call(nodes, function (d) { d.classList.toggle('dim', !!id && !inside[d.dataset.id]); });
    Array.prototype.forEach.call($('m-edges').querySelectorAll('.medge'), function (p) { p.classList.toggle('dim', !!id); });
    if (id) {
      var b = M.bbox(M.find(c.map, id).node, lay.pos, true), r = lay.pos[U.scope().id];
      U.fitTo({ x1: Math.min(b.x1, r.x) - 10, y1: Math.min(b.y1, r.y) - 10, x2: Math.max(b.x2, r.x + r.w) + 10, y2: Math.max(b.y2, r.y + r.h) + 10 }, 1.7);
    } else U.fitTo(lay.bounds, 1.3);
    var bar = $('m-play');
    bar.hidden = false; bar.textContent = '';
    var prev = el('button', 'ghost small', '‹'); prev.title = 'Indietro (freccia sinistra)'; prev.onclick = function () { showStep(play.i - 1); };
    var next = el('button', 'ghost small', '›'); next.title = 'Avanti (freccia destra o barra spaziatrice)'; next.onclick = function () { showStep(play.i + 1); };
    var out = el('button', 'ghost small', 'Esci'); out.onclick = stopPlay;
    prev.disabled = play.i === 0; next.disabled = play.i === play.steps.length - 1;
    bar.appendChild(prev);
    bar.appendChild(el('span', 'play-pos', (play.i + 1) + ' di ' + play.steps.length));
    bar.appendChild(el('span', 'play-title', id ? U.shortText(M.find(c.map, id).node.text, 70) : U.shortText(U.scope().text, 70)));
    bar.appendChild(next); bar.appendChild(out);
  }
  function stopPlay() {
    if (!play) return;
    play = null; U.presenting = false;
    $('view-mappe').classList.remove('presenting');
    $('m-play').hidden = true;
    if (document.fullscreenElement) document.exitFullscreen().catch(function () { /* già uscito */ });
    U.render(); UI.fit(); $('m-stage').focus();
  }
  document.addEventListener('keydown', function (ev) {
    if (!play) return;
    var k = ev.key;
    if (k === 'ArrowRight' || k === ' ' || k === 'PageDown' || k === 'Enter') { ev.preventDefault(); ev.stopPropagation(); showStep(play.i + 1); }
    else if (k === 'ArrowLeft' || k === 'PageUp' || k === 'Backspace') { ev.preventDefault(); ev.stopPropagation(); showStep(play.i - 1); }
    else if (k === 'Escape') { ev.preventDefault(); ev.stopPropagation(); stopPlay(); }
  }, true);
  document.addEventListener('fullscreenchange', function () { if (play && !document.fullscreenElement && play.wasFull) stopPlay(); else if (play && document.fullscreenElement) play.wasFull = true; });

  // ------------------------------------------------------------------ dal testo alla mappa
  var lastRead = null;     // che cosa si è capito dell'ultimo file letto: colonne, note, titoli
  async function pdfText(file) {
    var lib = await import('./vendor/pdf/pdf.min.mjs');
    lib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf/pdf.worker.min.mjs', document.baseURI).href;
    var doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    var pages = [];
    for (var p = 1; p <= doc.numPages; p++) {
      var page = await doc.getPage(p);
      var vp = page.getViewport({ scale: 1 });
      var content = await page.getTextContent();
      pages.push({ w: vp.width, h: vp.height, items: content.items.filter(function (it) { return it.transform && typeof it.str === 'string'; }).map(function (it) {
        var t = it.transform;
        return { s: it.str, x: t[4], y: t[5], w: it.width || 0, size: it.height || Math.hypot(t[2], t[3]) || 10 };
      }) });
    }
    var r = M.pdfLayout(pages);
    lastRead = { pdf: r.info, notes: r.notes };
    return r.text;
  }
  async function fileText(file) {
    var ext = (file.name.split('.').pop() || '').toLowerCase();
    lastRead = null;
    if (ext === 'pdf') return pdfText(file);
    if (ext === 'docx') { var r = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() }); return r.value || ''; }
    return file.text();
  }

  /* Trova in un testo il punto in cui compare una citazione, anche con accenti, maiuscole o spazi diversi. */
  function locate(text, norm, quote) {
    var q = Core.normalize(quote).replace(/\s+/g, ' ').trim();
    if (q.length < 8) return null;
    var at = norm.indexOf(q);
    if (at !== -1) return { pos: at, len: q.length };
    var head = q.slice(0, 48);
    at = head.length >= 20 ? norm.indexOf(head) : -1;
    return at !== -1 ? { pos: at, len: Math.min(q.length, text.length - at) } : null;
  }

  async function buildFromText(text, name, doc, useModel, say, extra) {
    extra = extra || {};
    var map, info = '';
    if (useModel) {
      var cfg = Model.load();
      var cut = text.length > 28000;
      var system = 'Ricavi la mappa di un testo per il suo autore. Restituisci soltanto un elenco rientrato: ogni riga comincia con «- », i sottopunti rientrano di due spazi, al massimo tre livelli e quaranta righe. ' +
        'Ogni riga ha questa forma: affermazione in al massimo quattordici parole | «citazione testuale dal testo, da sei a venti parole, copiata alla lettera». ' +
        'Segui l\'ordine e la struttura dell\'argomentazione, non inventare nulla che il testo non dica. Scrivi nella lingua del testo.';
      say((Model.isCloud(cfg) ? 'Il testo viene inviato al modello cloud. ' : '') + 'Il modello sta leggendo…');
      var answer = await Model.chat(cfg, { system: system, messages: [{ role: 'user', content: 'Titolo: ' + name + '\n\nTesto:\n' + text.slice(0, 28000) }], maxTokens: 2400 });
      map = M.fromModelOutline(answer, name);
      if (M.count(map) < 3) throw new Error('il modello non ha restituito una scaletta leggibile');
      var norm = Core.normalize(text).replace(/\s/g, ' '), found = 0, missing = 0;
      M.walk(map, function (n) {
        if (!n.quote) return;
        var hit = locate(text, norm, n.quote);
        if (hit && doc) { n.ref = { type: 'doc', key: doc.key, label: doc.name, pos: hit.pos, len: hit.len }; found++; }
        else if (hit) { n.note = '«' + text.substr(hit.pos, hit.len) + '»'; found++; }
        else { n.note = 'Citazione proposta dal modello, non ritrovata nel testo: «' + n.quote + '»'; n.marks = ['verificare']; missing++; }
        delete n.quote;
      });
      info = 'Struttura proposta dal modello: ' + S.plural(found, 'citazione ritrovata', 'citazioni ritrovate') + ' nel testo' + (missing ? ', ' + (missing === 1 ? 'una non ritrovata e segnata' : missing + ' non ritrovate e segnate') + ' «da verificare»' : '') + (cut ? '. Il testo era lungo: il modello ne ha letto la prima parte' : '') + '.';
    } else {
      var r = M.fromText(text, name, { headings: extra.headings });
      map = r.map;
      M.walk(map, function (n) {
        if (!n.span) return;
        if (doc) n.ref = { type: 'doc', key: doc.key, label: doc.name, pos: n.span.pos, len: n.span.len };
        else if (n.children.length === 0) n.note = U.shortText(text.substr(n.span.pos, n.span.len), 600);
        delete n.span;
      });
      info = r.headings ? 'Mappa ricavata da ' + S.plural(r.headings, 'titolo riconosciuto', 'titoli riconosciuti') + (extra.headings && extra.headings.length ? ' (' + (extra.styled ? 'dagli stili di Word' + (extra.manual ? ' e dai titoli in grassetto' : '') : 'dai titoli in grassetto') + ')' : '') + ' e dai capoversi: ogni nodo è la prima frase del suo capoverso.' : 'Nel testo non ho riconosciuto titoli: i capoversi sono raccolti nell\'ordine in cui compaiono. Con un modello linguistico la struttura segue il ragionamento.';
    }
    if (extra.pdf) {
      var px = [];
      if (extra.pdf.columns) px.push(extra.pdf.columns === 1 ? 'una pagina a due colonne' : extra.pdf.columns + ' pagine a due colonne');
      if (extra.pdf.notes) px.push(S.plural(extra.pdf.notes, 'nota a piè di pagina messa da parte', 'note a piè di pagina messe da parte'));
      if (extra.pdf.margins) px.push('testatine e numeri di pagina tolti');
      if (px.length) info += ' Nel PDF: ' + px.join(', ') + '.';
    }
    if (doc) map.root.ref = { type: 'doc', key: doc.key, label: doc.name };
    if (extra.origin) map.origin = extra.origin;
    // i rami profondi si aprono chiusi: una mappa lunga si legge dall'alto
    if (M.count(map) > 40) map.root.children.forEach(function (c) { c.children.forEach(function (g) { if (g.children.length) g.collapsed = true; }); });
    return { map: map, info: info };
  }

  function openTextDialog() {
    var d = $('m-text-dlg');
    d.textContent = '';
    var form = el('form'); form.method = 'dialog';
    form.appendChild(el('h2', null, 'Dal testo alla mappa'));
    form.appendChild(el('p', 'meta', 'Socius ricava la mappa della struttura di un testo. Se il testo è tra quelli indicizzati, ogni nodo resta ancorato al passo da cui nasce: un clic lo riapre.'));
    var docs = U.ownDocs().slice().sort(function (a, b) { return (b.mtime || 0) - (a.mtime || 0); });
    var mode = docs.length ? 'doc' : 'file';
    var seg = el('div', 'seg');
    var panes = {};
    [['doc', 'Un tuo testo'], ['file', 'Un file'], ['paste', 'Testo incollato']].forEach(function (o) {
      var b = el('button', mode === o[0] ? 'on' : '', o[1]); b.type = 'button';
      b.onclick = function () { mode = o[0]; Array.prototype.forEach.call(seg.children, function (x) { x.classList.toggle('on', x === b); }); Object.keys(panes).forEach(function (k) { panes[k].hidden = k !== mode; }); };
      seg.appendChild(b);
    });
    form.appendChild(seg);
    // un testo indicizzato
    panes.doc = el('div', 'm-text-pane');
    var q = el('input'); q.type = 'search'; q.placeholder = 'Cerca per nome tra i testi indicizzati'; q.dataset.nomic = '';
    var list = el('div', 'm-text-list'), chosen = docs[0] || null;
    function fill() {
      var words = Core.normalize(q.value).split(/\s+/).filter(Boolean);
      list.textContent = '';
      docs.filter(function (x) { var nn = Core.normalize(x.name); return words.every(function (w) { return nn.indexOf(w) !== -1; }); }).slice(0, 30).forEach(function (x) {
        var b = el('button', 'pal-item' + (chosen === x ? ' sel' : '')); b.type = 'button';
        b.appendChild(el('span', 'pal-name', x.name)); b.appendChild(el('span', 'meta', S.fmtDate(x.mtime) + ' · ' + S.plural(x.text.split(/\s+/).length, 'parola', 'parole')));
        b.onclick = function () { chosen = x; fill(); };
        list.appendChild(b);
      });
      if (!list.children.length) list.appendChild(el('div', 'pal-foot', docs.length ? 'Nessun testo con questo nome.' : 'Nessun testo indicizzato: aggiungi le cartelle in «Fonti», oppure usa un file.'));
    }
    q.oninput = fill; q.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') ev.preventDefault(); });
    panes.doc.appendChild(q); panes.doc.appendChild(list); fill();
    // un file
    panes.file = el('div', 'm-text-pane');
    var fi = el('input'); fi.type = 'file'; fi.accept = '.docx,.md,.markdown,.txt,.pdf';
    panes.file.appendChild(fi);
    panes.file.appendChild(el('p', 'meta', 'Word, Markdown, testo semplice o PDF. Di un Word si seguono gli stili di titolo; di un PDF si riconoscono due colonne, titoli, note a piè di pagina e testatine. Il file viene solo letto. Se non è tra i testi indicizzati, i nodi portano il brano nella nota invece del rinvio.'));
    // incollato
    panes.paste = el('div', 'm-text-pane');
    var ti = el('input'); ti.type = 'text'; ti.placeholder = 'Titolo della mappa';
    var ta = el('textarea'); ta.placeholder = 'Incolla qui il testo.';
    panes.paste.appendChild(ti); panes.paste.appendChild(ta);
    Object.keys(panes).forEach(function (k) { panes[k].hidden = k !== mode; form.appendChild(panes[k]); });

    var cfg = Model ? Model.load() : null, hasModel = !!(cfg && cfg[cfg.provider] && cfg[cfg.provider].model);
    var lm = el('label', 'chk');
    var cb = el('input'); cb.type = 'checkbox'; cb.disabled = !hasModel; cb.checked = false;
    lm.appendChild(cb);
    lm.appendChild(document.createTextNode(' Chiedi la struttura al modello linguistico '));
    lm.appendChild(el('span', 'meta', hasModel ? (Model.isCloud(cfg) ? '— il testo viene inviato al servizio cloud scelto in Impostazioni; ogni citazione proposta viene poi ricercata nel testo' : '— il testo resta sul computer; ogni citazione proposta viene poi ricercata nel testo') : '— nessun modello scelto in Impostazioni: Socius seguirà titoli e capoversi'));
    form.appendChild(lm);
    var st = el('div', 'progress'); form.appendChild(st);
    var acts = el('div', 'actions');
    var ok = el('button', null, 'Crea la mappa'); ok.type = 'button';
    var no = el('button', 'ghost', 'Annulla'); no.type = 'button'; no.onclick = function () { d.close(); };
    acts.appendChild(ok); acts.appendChild(no); form.appendChild(acts);
    ok.onclick = async function () {
      ok.disabled = true; st.className = 'progress'; st.textContent = 'Lettura del testo…';
      try {
        var text = '', name = '', doc = null, extra = {}, T = window.SociusMappeTesto;
        if (mode === 'doc') {
          if (!chosen) throw new Error('scegli un testo'); doc = chosen; text = chosen.text; name = chosen.name;
          extra.origin = { type: 'doc', key: doc.key, name: doc.name + '.' + doc.ext };
          // i titoli veri, dagli stili del file Word: se il file non si lascia rileggere, si va a occhio sulla forma
          if (doc.ext === 'docx' && T && !cb.checked) { try { var hd = await T.headings(await T.docFile(doc), text); if (hd.headings.length) extra = Object.assign(extra, hd); } catch (e0) { /* resta la lettura dalla forma */ } }
        }
        else if (mode === 'file') {
          var f = fi.files[0]; if (!f) throw new Error('scegli un file');
          text = await fileText(f); name = f.name.replace(/\.[^.]+$/, '');
          if (lastRead && lastRead.pdf) extra.pdf = lastRead.pdf;
          doc = U.ownDocs().filter(function (x) { return x.name === name && Math.abs(x.text.length - text.length) < 20; })[0] || null;
          if (doc) text = doc.text;
          extra.origin = doc ? { type: 'doc', key: doc.key, name: f.name } : { type: 'file', key: null, name: f.name };
          if (/\.docx$/i.test(f.name) && T && !cb.checked) { try { var hf = await T.headings(f, text); if (hf.headings.length) extra = Object.assign(extra, hf); } catch (e1) { /* resta la lettura dalla forma */ } }
        } else { text = ta.value; name = ti.value.trim() || U.shortText(text, 40); }
        if (text.trim().length < 80) throw new Error('il testo è troppo breve per ricavarne una mappa');
        var got = await buildFromText(text, name, doc, cb.checked, function (t) { st.textContent = t; }, extra);
        await U.save();
        await U.createMap(name, 'idee', got.map);
        afterCreate();
        d.close();
        U.msg('ok', got.info);
      } catch (e) { st.className = 'progress ko'; st.textContent = 'Non riuscito: ' + (cb.checked && Model ? Model.explain(e, Model.load().provider) : S.errText(e)); }
      ok.disabled = false;
    };
    d.appendChild(form);
    d.showModal();
  }

  // ------------------------------------------------------------------ dettare la mappa
  var talk = null;
  function startTalk() {
    var D = window.SociusDettatura;
    if (!D || !D.capture) { U.msg('ko', 'La dettatura non è disponibile in questo browser.'); return; }
    if (talk) { stopTalk(); return; }
    var c = cur(); if (!c) return;
    talk = { anchor: c.sel, last: null, below: true, n: 0 };
    $('m-talk').classList.add('on'); $('m-talk').textContent = 'Ferma';
    D.capture(function (text) {
      if (!talk || !cur()) return;
      var t = text.replace(/\s+/g, ' ').trim().replace(/[.。]$/, '');
      if (!t) return;
      var cmd = Core.normalize(t).replace(/[^a-z ]/g, '').trim();
      if (cmd === 'sotto' || cmd === 'figlio' || cmd === 'dentro') { talk.below = true; if (talk.last) talk.anchor = talk.last; U.msg('', 'Dettatura: i prossimi nodi nascono sotto «' + U.shortText(U.node(talk.anchor).text, 40) + '».'); return; }
      if (cmd === 'sopra' || cmd === 'su' || cmd === 'torna su') {
        var f = M.find(cur().map, talk.anchor);
        if (f && f.parent) { talk.last = talk.anchor; talk.anchor = f.parent.id; }
        U.msg('', 'Dettatura: si torna sotto «' + U.shortText(U.node(talk.anchor).text, 40) + '».'); return;
      }
      t = t.charAt(0).toUpperCase() + t.slice(1);
      var made = UI.change(function (m) { return M.addChild(m, talk.anchor, t); });
      if (made) { talk.last = made.id; talk.n++; UI.select(made.id); }
    }, function (state, cls) {
      if (!talk) return;
      if (cls === 'ko') { U.msg('ko', state); stopTalk(true); }
      else if (state) U.msg('', 'Dettatura della mappa — ' + state + ' Ogni frase è un nodo; di\' «sotto» per scendere di un livello, «sopra» per risalire.');
    });
    talk.timer = setInterval(function () { if (talk && !D.active && !D.starting) stopTalk(true); }, 700);
  }
  function stopTalk(silent) {
    var D = window.SociusDettatura;
    if (!talk) return;
    clearInterval(talk.timer);
    var n = talk.n; talk = null;
    if (D && D.stopCapture) D.stopCapture();
    $('m-talk').classList.remove('on'); $('m-talk').textContent = 'Detta';
    if (!silent || n) U.msg('ok', n ? S.plural(n, 'nodo dettato', 'nodi dettati') + '.' : 'Dettatura fermata.');
  }

  // ------------------------------------------------------------------ comandi
  $('m-export').onchange = function () { var v = this.value; this.value = ''; if (v) exportAs(v); };
  $('m-import').onclick = pickImport;
  $('m-text').onclick = openTextDialog;
  $('m-present').onclick = startPlay;
  $('m-talk').onclick = startTalk;
  $('m-empty-new').onclick = function () { $('m-new').click(); };
  $('m-empty-text').onclick = openTextDialog;
  $('m-empty-import').onclick = pickImport;

  U.unzip = unzip; U.fileText = fileText; U.locate = locate; U.download = download; U.lastRead = function () { return lastRead; };
  UI.exportAs = exportAs; UI.importFile = importFile; UI.scene = scene; UI.toSvg = toSvg; UI.paint = paint; UI.play = startPlay; UI.fromText = buildFromText;
})();
