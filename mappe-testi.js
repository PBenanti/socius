/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — mappe e testi: leggere la forma di un testo (pagine di un PDF, struttura di un Word)
   e tornare dalla mappa al testo (che cosa non ha un nodo, che cosa non ha una fonte, il Word riordinato).
   Non tocca la pagina: gira anche in Node. */
(function (root) {
  'use strict';
  var M = (typeof module !== 'undefined' && module.exports) ? require('./mappe-formati.js') : root.SociusMappe;

  function entities(s) {
    return String(s).replace(/&#x([0-9a-f]+);/gi, function (_, h) { return String.fromCodePoint(parseInt(h, 16)); })
      .replace(/&#(\d+);/g, function (_, d) { return String.fromCodePoint(Number(d)); })
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  }

  // ------------------------------------------------------------------ PDF: dalla pagina al testo
  /* pages: [{ w, h, items: [{ s, x, y, w, size }] }], con y che cresce verso l'alto come nei PDF.
     Riconosce due colonne, mette da parte note a piè di pagina, testatine e numeri di pagina,
     toglie i richiami di nota dal corpo e segna come titoli le righe in corpo maggiore.
     Restituisce { text, notes, info }: nel testo i titoli sono righe che cominciano con «#». */
  function pdfLayout(pages) {
    var hist = {};
    pages.forEach(function (pg) { pg.items.forEach(function (it) { if (!it.s || !it.s.trim()) return; var k = Math.round(it.size * 2) / 2; hist[k] = (hist[k] || 0) + it.s.length; }); });
    var body = Number(Object.keys(hist).sort(function (a, b) { return hist[b] - hist[a]; })[0]) || 11;
    var info = { pages: pages.length, columns: 0, notes: 0, calls: 0, headings: 0, margins: 0 };

    function makeLines(items, col) {
      var its = items.slice().sort(function (a, b) { return b.y - a.y || a.x - b.x; });
      var lines = [], cur = null;
      its.forEach(function (it) {
        var tol = 0.45 * Math.max(it.size, cur ? cur.size : 0, 4);
        if (cur && Math.abs(it.y - cur.y) <= tol) { cur.items.push(it); if (it.s.trim() && it.size > cur.size) { cur.size = it.size; cur.y = it.y; } }
        else { cur = { items: [it], y: it.y, size: it.s.trim() ? it.size : 0, col: col }; lines.push(cur); }
      });
      return lines.map(function (l) {
        l.items.sort(function (a, b) { return a.x - b.x; });
        var real = l.items.filter(function (i) { return i.s.trim(); });
        if (!real.length) return null;
        // il corpo della riga è quello della maggior parte dei suoi caratteri
        var by = {}; real.forEach(function (i) { var k = Math.round(i.size * 2) / 2; by[k] = (by[k] || 0) + i.s.trim().length; });
        var size = Number(Object.keys(by).sort(function (a, b) { return by[b] - by[a]; })[0]);
        var text = '', end = null, first = true;
        l.items.forEach(function (i) {
          if (!i.s) return;
          // richiamo di nota: cifre piccole e rialzate dentro la riga
          if (!first && i.s.trim() && /^[\d*†‡]{1,3}$/.test(i.s.trim()) && i.size <= size * 0.8) { info.calls++; end = i.x + i.w; return; }
          if (end != null && i.x - end > 0.18 * size && !/\s$/.test(text) && !/^\s/.test(i.s)) text += ' ';
          text += i.s; end = i.x + i.w;
          if (i.s.trim()) first = false;
        });
        text = text.replace(/\s+/g, ' ').trim();
        if (!text) return null;
        return { text: text, x: real[0].x, right: real[real.length - 1].x + real[real.length - 1].w, y: l.y, size: size, col: col };
      }).filter(Boolean);
    }

    var seqs = [];      // sequenze di righe nell'ordine di lettura, una per colonna di ogni pagina
    pages.forEach(function (pg, pi) {
      var items = pg.items.filter(function (i) { return i.s; });
      var real = items.filter(function (i) { return i.s.trim(); });
      if (!real.length) return;
      // colonne: una striscia verticale vuota verso il centro della pagina, con testo da tutte e due le parti
      var gutter = null, W = pg.w || 595, BIN = 4, nb = Math.ceil(W / BIN), cover = new Array(nb).fill(0);
      real.forEach(function (i) { for (var b = Math.max(0, Math.floor(i.x / BIN)); b <= Math.min(nb - 1, Math.floor((i.x + i.w) / BIN)); b++) cover[b]++; });
      if (real.length >= 12) {
        var maxCross = Math.max(1, Math.floor(real.length * 0.05)), best = null, run = null;
        for (var b = Math.floor(0.3 * nb); b <= Math.ceil(0.7 * nb); b++) {
          if (cover[b] <= maxCross) { if (!run) run = { a: b, z: b }; else run.z = b; if (!best || run.z - run.a > best.z - best.a) best = { a: run.a, z: run.z }; }
          else run = null;
        }
        if (best && best.z - best.a >= 1) {
          var g = (best.a + best.z + 1) / 2 * BIN;
          var L = real.filter(function (i) { return i.x + i.w <= g + 2; }), R = real.filter(function (i) { return i.x >= g - 2; });
          // l'ultima pagina può avere una seconda colonna di poche righe
          var least = Math.max(3, real.length * 0.05);
          if (L.length >= least && R.length >= least && Math.max(L.length, R.length) >= real.length * 0.2) {
            var ly = [Math.min.apply(null, L.map(function (i) { return i.y; })), Math.max.apply(null, L.map(function (i) { return i.y; }))];
            var ry = [Math.min.apply(null, R.map(function (i) { return i.y; })), Math.max.apply(null, R.map(function (i) { return i.y; }))];
            var overlap = Math.min(ly[1], ry[1]) - Math.max(ly[0], ry[0]);
            if (overlap > 0.4 * Math.min(ly[1] - ly[0], ry[1] - ry[0])) gutter = g;
          }
        }
      }
      var groups;
      if (gutter != null) {
        info.columns++;
        var left = [], right = [], wide = [];
        items.forEach(function (i) { if (i.x + i.w <= gutter + 2) left.push(i); else if (i.x >= gutter - 2) right.push(i); else wide.push(i); });
        var wl = makeLines(wide, 'w'), ll = makeLines(left, 'l'), rl = makeLines(right, 'r');
        // le righe a tutta pagina spezzano le colonne in fasce: si legge fascia per fascia
        groups = [];
        var cuts = wl.map(function (l) { return l.y; }).concat([-Infinity]), top = Infinity;
        cuts.forEach(function (cy, k) {
          var inBand = function (l) { return l.y < top && l.y > cy; };
          var a = ll.filter(inBand), c = rl.filter(inBand);
          if (a.length) groups.push(a);
          if (c.length) groups.push(c);
          if (wl[k]) { var last = groups[groups.length - 1]; if (last && last[0].col === 'w') last.push(wl[k]); else groups.push([wl[k]]); }
          top = cy;
        });
      } else groups = [makeLines(items, 'w')];
      groups.forEach(function (g2) { if (g2.length) seqs.push({ page: pi, h: pg.h || 842, lines: g2 }); });
    });

    // testatine e piedi che si ripetono, numeri di pagina
    var seen = {}, labels = {};
    function key(t) { return t.replace(/\d+/g, '#').toLowerCase(); }
    function marginal(s, l) { return l.y > s.h * 0.9 || l.y < s.h * 0.1; }
    seqs.forEach(function (s) { var here = {}; s.lines.forEach(function (l) { if (marginal(s, l)) here[key(l.text)] = true; }); Object.keys(here).forEach(function (k) { (seen[k] = seen[k] || {})[s.page] = true; }); });
    seqs.forEach(function (s) {
      s.lines = s.lines.filter(function (l) {
        if (!marginal(s, l)) return true;
        var bare = /^[\-–—\s]*(\d{1,4}|[ivxlc]{1,7})[\-–—\s]*$/i.test(l.text);
        var rep = pages.length >= 3 && Object.keys(seen[key(l.text)] || {}).length >= Math.max(2, Math.ceil(pages.length * 0.4));
        // una riga breve in corpo minore, nel margine alto o basso, è una testatina anche se non si ripete uguale
        var small = pages.length >= 2 && l.size <= body * 0.93 && l.text.length < 120 && (l.y > s.h * 0.93 || l.y < s.h * 0.07);
        if (bare) labels[s.page] = l.text.replace(/[\-–—\s]/g, '');
        if (bare || rep || small) { info.margins++; return false; }
        return true;
      });
    });

    // note a piè di pagina: le righe in corpo minore in fondo alla colonna
    var notes = [];
    seqs.forEach(function (s) {
      var n = s.lines.length, i = n;
      while (i > 0 && s.lines[i - 1].size <= body * 0.93) i--;
      if (i === n) return;
      var block = s.lines.slice(i);
      var starts = /^(\d{1,3}|[*†‡])(?=[\s.)\]]|\D)/.test(block[0].text);
      var low = block[0].y < s.h * 0.5;
      // una colonna tutta in corpo minore non è una nota, a meno che cominci con un numero e stia in basso
      if (i === 0 ? !(starts && low) : !(starts || low)) return;
      s.lines = s.lines.slice(0, i);
      var cur = null;
      block.forEach(function (l) {
        if (/^(\d{1,3}|[*†‡])(?=[\s.)\]]|\D)/.test(l.text) || !cur) { cur = { text: l.text }; notes.push(cur); }
        else cur.text += (/-$/.test(cur.text) ? '' : ' ') + l.text;
      });
    });
    info.notes = notes.length;

    // titoli: corpo maggiore del testo corrente
    var hs = {};
    seqs.forEach(function (s) { s.lines.forEach(function (l) { if (l.size >= body * 1.12 && l.text.length < 140) { l.head = Math.round(l.size * 2) / 2; hs[l.head] = true; } }); });
    var ranks = Object.keys(hs).map(Number).sort(function (a, b) { return b - a; });

    // capoversi
    var paras = [], cur = null, prev = null, prevSeq = null, marks = [], lastPage = -1;
    function push(l, level) { cur = { text: l.text, level: level || 0 }; paras.push(cur); }
    seqs.forEach(function (s) {
      var xs = {}, right = 0;
      s.lines.forEach(function (l) { if (!l.head) { var k = Math.round(l.x); xs[k] = (xs[k] || 0) + 1; } right = Math.max(right, l.right); });
      var colLeft = Number(Object.keys(xs).sort(function (a, b) { return xs[b] - xs[a]; })[0]);
      if (isNaN(colLeft)) colLeft = s.lines.length ? s.lines[0].x : 0;
      var gaps = [];
      for (var i = 1; i < s.lines.length; i++) gaps.push(s.lines[i - 1].y - s.lines[i].y);
      var typical = gaps.filter(function (g0) { return g0 > 1; }).sort(function (a, b) { return a - b; })[Math.floor(gaps.length * 0.2)] || body * 1.2;
      // se i capoversi di questa colonna cominciano con un rientro, è il rientro a fare fede
      var indented = s.lines.filter(function (l) { return !l.head && l.x - colLeft > 0.8 * l.size && l.x - colLeft < 4 * l.size; }).length;
      s.lines.forEach(function (l, i2) {
        if (l.head) {
          var level = Math.min(4, ranks.indexOf(l.head) + 1);
          if (cur && cur.level === level && prev && prev.head === l.head && prevSeq === s && prev.y - l.y < l.size * 1.8) cur.text += ' ' + l.text;
          else { push(l, level); info.headings++; }
        } else if (!cur || cur.level || !prev) push(l);
        else {
          var fresh;
          if (prevSeq === s) {
            var gap = prev.y - l.y;
            var indent = l.x - colLeft > 0.8 * l.size && l.x - colLeft < 4 * l.size && prev.x - colLeft < 0.8 * l.size + 0.01 || (l.x - colLeft > 0.8 * l.size && l.x - colLeft < 4 * l.size && /[.!?…»”"]$/.test(prev.text));
            var shortEnd = indented < 2 && prev.right < right - 0.3 * (right - colLeft) && /[.!?…:»”")]$/.test(prev.text);
            fresh = gap > typical * 1.45 || indent || shortEnd;
          } else fresh = /[.!?…»”"]$/.test(prev.text) && !/^[a-zà-ÿ]/.test(l.text);
          if (fresh) push(l);
          else if (/[A-Za-zÀ-ÿ]-$/.test(cur.text) && /^[a-zà-ÿ]/.test(l.text)) cur.text = cur.text.slice(0, -1) + l.text;
          else cur.text += ' ' + l.text;
        }
        if (s.page !== lastPage) { lastPage = s.page; marks.push({ n: s.page + 1, para: paras.length - 1, off: Math.max(0, cur.text.length - l.text.length) }); }
        prev = l; prevSeq = s;
      });
    });
    var at = 0, starts = paras.map(function (p) { var pre = p.level ? p.level + 1 : 0, st = at + pre; at += pre + p.text.length + 2; return st; });
    // dove comincia ogni pagina nel testo ricostruito, con il numero stampato sulla pagina quando c'è
    info.pagesAt = marks.map(function (m) { var o = { n: m.n, pos: starts[m.para] + m.off }; if (labels[m.n - 1]) o.label = labels[m.n - 1]; return o; });
    var text = paras.map(function (p) { return (p.level ? '####'.slice(0, p.level) + ' ' : '') + p.text; }).join('\n\n');
    return { text: text, notes: notes.map(function (n) { return n.text; }), info: info };
  }

  // ------------------------------------------------------------------ Word: i blocchi del documento
  /* Livello di titolo di ogni stile: dal nome («heading 2», «Titolo 2»), dal livello di struttura, o dallo stile da cui deriva. */
  function docxStyles(xml) {
    var raw = {}, re = /<w:style\b([^>]*)>([\s\S]*?)<\/w:style>/g, m;
    while ((m = re.exec(xml || '')) !== null) {
      var id = /w:styleId="([^"]+)"/.exec(m[1]); if (!id) continue;
      var name = /<w:name\b[^>]*w:val="([^"]*)"/.exec(m[2]), based = /<w:basedOn\b[^>]*w:val="([^"]*)"/.exec(m[2]), lvl = /<w:outlineLvl\b[^>]*w:val="(\d+)"/.exec(m[2]);
      var level = 0, nm = name ? name[1] : id;
      var h = /^(?:heading|titolo|titre|t[ií]tulo|überschrift|intestazione)\s*(\d)$/i.exec(nm);
      if (h) level = Number(h[1]);
      else if (/^(title|titolo)$/i.test(nm)) level = 1;
      else if (lvl && Number(lvl[1]) < 9) level = Number(lvl[1]) + 1;
      raw[id[1]] = { level: level, based: based ? based[1] : null };
    }
    var out = {};
    Object.keys(raw).forEach(function (id) { var s = raw[id], hop = 0; while (s && !s.level && s.based && hop++ < 8) s = raw[s.based]; if (s && s.level) out[id] = s.level; });
    return out;
  }
  function paraText(xml) {
    var out = '', re = /<w:t\b[^>]*>([^<]*)<\/w:t>|<w:tab\b[^>]*\/>|<w:(?:br|cr)\b[^>]*\/>|<\/w:p>/g, m;
    while ((m = re.exec(xml)) !== null) out += m[1] != null ? entities(m[1]) : m[0].indexOf('<w:tab') === 0 ? '\t' : '\n';
    return out.replace(/\n+$/, '');
  }
  /* Il corpo di word/document.xml diviso nei suoi blocchi (capoversi, tabelle). Restituisce { head, tail, blocks }:
     head + i blocchi + tail ridà il documento; ogni blocco è { xml, text, level, kind }. */
  function docxBlocks(docXml, stylesXml) {
    var open = /<w:body\b[^>]*>/.exec(docXml), close = docXml.lastIndexOf('</w:body>');
    if (!open || close < 0) throw new Error('il documento Word non ha un corpo leggibile');
    var start = open.index + open[0].length, body = docXml.slice(start, close);
    var styles = docxStyles(stylesXml);
    var blocks = [], re = /<(\/?)([A-Za-z0-9_:.\-]+)(?:\s[^<>]*?)?(\/?)>/g, m, depth = 0, from = 0, name = '';
    function add(xml, nm) {
      var b = { xml: xml, kind: nm === 'w:p' ? 'p' : nm === 'w:tbl' ? 'tbl' : nm, text: '', level: 0 };
      if (nm === 'w:p' || nm === 'w:tbl') b.text = paraText(xml);
      if (nm === 'w:p') {
        var ppr = /<w:pPr\b[\s\S]*?<\/w:pPr>/.exec(xml), pp = ppr ? ppr[0] : '';
        var st = /<w:pStyle\b[^>]*w:val="([^"]+)"/.exec(pp), ol = /<w:outlineLvl\b[^>]*w:val="(\d+)"/.exec(pp);
        if (st && styles[st[1]]) b.level = styles[st[1]];
        else if (ol && Number(ol[1]) < 9) b.level = Number(ol[1]) + 1;
        else {
          // titolo fatto a mano: una riga breve, tutta in grassetto, senza punto finale
          var t = b.text.trim();
          if (t.length > 1 && t.length < 100 && !/[.;,:]$/.test(t) && !/\n/.test(t)) {
            var runs = xml.match(/<w:r\b[\s\S]*?<\/w:r>/g) || [], withText = runs.filter(function (r) { return /<w:t\b[^>]*>[^<]*\S/.test(r); });
            var bold = function (r) { var b0 = /<w:b\b([^>]*)\/?>/.exec(r.replace(/<w:bCs\b[^>]*>/g, '')); return !!b0 && !/w:val="(0|false)"/.test(b0[1]); };
            if (withText.length && withText.every(bold)) { b.level = 7; b.manual = true; }
          }
        }
      }
      blocks.push(b);
    }
    while ((m = re.exec(body)) !== null) {
      if (m[1]) { depth--; if (depth === 0) add(body.slice(from, re.lastIndex), name); }
      else if (m[3]) { if (depth === 0) add(m[0], m[2]); }
      else { if (depth === 0) { from = m.index; name = m[2]; } depth++; }
    }
    var tail = '';
    while (blocks.length && blocks[blocks.length - 1].kind === 'w:sectPr') tail = blocks.pop().xml + tail;
    return { head: docXml.slice(0, start), tail: tail + docXml.slice(close), blocks: blocks };
  }
  /* I capoversi di un testo semplice come blocchi, con la stessa forma di quelli di Word. */
  function textBlocks(text) {
    var out = [], re = /[^\n]+(?:\n(?!\s*\n)[^\n]+)*/g, m;
    if (!/\n\s*\n/.test(text)) re = /[^\n]+/g;
    while ((m = re.exec(text)) !== null) if (m[0].trim()) out.push({ text: m[0], pos: m.index, len: m[0].length, level: /^#{1,6}\s/.test(m[0]) ? /^#+/.exec(m[0])[0].length : 0, kind: 'p' });
    return out;
  }
  /* Ritrova ogni blocco nel testo così come Socius lo conosce (quello dell'indice), in ordine: dà a ciascuno pos e len. */
  function alignBlocks(blocks, text) {
    var at = 0, found = 0;
    blocks.forEach(function (b) {
      b.pos = null; b.len = 0;
      var t = b.text.replace(/\s+/g, ' ').trim();
      if (!t) return;
      var raw = b.text.trim(), i = -1, keys = [raw.slice(0, 60), raw.slice(0, 24), t.slice(0, 24), raw.split(/[\t\n]/)[0].slice(0, 40)];
      for (var k = 0; k < keys.length && i < 0; k++) {
        var key = keys[k];
        if (key.trim().length >= Math.min(8, t.length)) i = text.indexOf(key, at);
        // una chiave corta (la prima cella di una tabella) vale solo se è lì vicino
        else if (key.trim().length >= 3) { i = text.indexOf(key, at); if (i - at > 400) i = -1; }
      }
      if (i < 0) return;
      b.pos = i; b.len = Math.max(1, raw.length); at = i + Math.min(raw.length, 8); found++;
    });
    // ogni blocco arriva fino all'inizio del successivo ritrovato
    var next = text.length;
    for (var j = blocks.length - 1; j >= 0; j--) if (blocks[j].pos != null) { blocks[j].len = Math.max(1, Math.min(blocks[j].len, next - blocks[j].pos)); blocks[j].end = next; next = blocks[j].pos; }
    return found;
  }

  // ------------------------------------------------------------------ dalla mappa al testo
  /* blocks: i blocchi del testo nel loro ordine, con pos (o null se non ritrovati) e text.
     nodes: i nodi della mappa nell'ordine della mappa, senza il centro: { id, text, pos (o null), proposed }.
     Restituisce:
       order  — la nuova sequenza: { block: indice } oppure { todo: id, text } per un nodo ancora da scrivere;
       loose  — indici dei capoversi che nessun nodo rappresenta;
       bare   — id dei nodi che non rimandano a nessun punto del testo;
       moved  — quante parti hanno cambiato posto rispetto al testo;
       parts  — quante parti (un nodo con il suo capoverso e quelli che lo seguono senza nodo). */
  function backPlan(blocks, nodes, opts) {
    opts = opts || {};
    var located = [];
    blocks.forEach(function (b, i) { if (b.pos != null) located.push(i); });
    function blockAt(pos) {
      var lo = 0, hi = located.length - 1, hit = -1;
      while (lo <= hi) { var mid = (lo + hi) >> 1; if (blocks[located[mid]].pos <= pos) { hit = located[mid]; lo = mid + 1; } else hi = mid - 1; }
      return hit;
    }
    var owner = {}, owns = {}, bare = [];
    nodes.forEach(function (n) {
      if (n.pos == null) { if (!n.proposed) bare.push(n.id); return; }
      var i = blockAt(n.pos);
      if (i < 0) { bare.push(n.id); return; }
      if (owner[i] == null) { owner[i] = n.id; owns[n.id] = i; }
    });
    var front = [], groups = {}, curG = null, loose = [];
    blocks.forEach(function (b, i) {
      if (owner[i] != null) { curG = groups[i] = [i]; return; }
      (curG || front).push(i);
      if (b.text && b.text.trim().length > 1 && b.kind !== 'w:sectPr') loose.push(i);
    });
    var order = front.map(function (i) { return { block: i }; }), leaders = [];
    nodes.forEach(function (n) {
      if (owns[n.id] != null) { leaders.push(owns[n.id]); groups[owns[n.id]].forEach(function (i) { order.push({ block: i }); }); }
      else if (n.pos == null && !n.proposed && opts.placeholders) order.push({ todo: n.id, text: n.text });
    });
    // quante parti hanno cambiato posto: quelle fuori dalla più lunga sequenza rimasta in ordine
    var tails = [];
    leaders.forEach(function (v) { var lo = 0, hi = tails.length; while (lo < hi) { var mid = (lo + hi) >> 1; if (tails[mid] < v) lo = mid + 1; else hi = mid; } tails[lo] = v; });
    return { order: order, loose: loose, bare: bare, moved: leaders.length - tails.length, parts: leaders.length };
  }
  function todoXml(text) {
    return '<w:p><w:r><w:rPr><w:highlight w:val="yellow"/></w:rPr><w:t xml:space="preserve">[Da scrivere: ' + M.xml(text) + ']</w:t></w:r></w:p>';
  }
  /* Il documento Word con i blocchi nel nuovo ordine. I blocchi sono spostati interi: formattazione e note restano le loro. */
  function reorderDocx(parts, order) {
    return parts.head + order.map(function (o) { return o.block != null ? parts.blocks[o.block].xml : todoXml(o.text); }).join('') + parts.tail;
  }
  function reorderText(blocks, order) {
    return order.map(function (o) { return o.block != null ? blocks[o.block].text : '[Da scrivere: ' + o.text + ']'; }).join('\n\n') + '\n';
  }

  var api = { pdfLayout: pdfLayout, docxStyles: docxStyles, docxBlocks: docxBlocks, textBlocks: textBlocks, alignBlocks: alignBlocks, backPlan: backPlan, reorderDocx: reorderDocx, reorderText: reorderText };
  Object.keys(api).forEach(function (k) { M[k] = api[k]; });
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof self !== 'undefined' ? self : this);
