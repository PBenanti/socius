/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — mappe, formati: leggere e scrivere mappe di altri programmi (scaletta di testo, Markdown, OPML,
   FreeMind, Xmind), ricavare una mappa dalla struttura di un testo, e la bozza in Word con le fonti in nota.
   Non tocca la pagina: gira anche in Node. */
(function (root) {
  'use strict';
  var M = (typeof module !== 'undefined' && module.exports) ? require('./mappe-core.js') : root.SociusMappe;

  function clean(t) { return String(t == null ? '' : t).replace(/\s+/g, ' ').trim(); }
  function short(t, n) { t = clean(t); return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '') + '…' : t; }

  // ------------------------------------------------------------------ XML minimo
  function entities(s) {
    return String(s).replace(/&#x([0-9a-f]+);/gi, function (_, h) { return String.fromCodePoint(parseInt(h, 16)); })
      .replace(/&#(\d+);/g, function (_, d) { return String.fromCodePoint(Number(d)); })
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  }
  /* Albero di elementi { name, attrs, children, text }: quanto basta per OPML, FreeMind e il vecchio Xmind. */
  function parseXml(src) {
    var top = { name: '#root', attrs: {}, children: [], text: '' }, stack = [top];
    var re = /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<\/([^\s>]+)\s*>|<([^\s>\/]+)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>|([^<]+)/g, m;
    while ((m = re.exec(src)) !== null) {
      var cur = stack[stack.length - 1];
      if (m[1] != null) cur.text += m[1];
      else if (m[2]) { if (stack.length > 1) stack.pop(); }
      else if (m[3]) {
        var e = { name: m[3].replace(/^.*:/, ''), attrs: {}, children: [], text: '' };
        var ar = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g, a;
        while ((a = ar.exec(m[4] || '')) !== null) e.attrs[a[1]] = entities(a[2] != null ? a[2] : a[3]);
        cur.children.push(e);
        if (!m[5]) stack.push(e);
      }
      else if (m[6]) cur.text += entities(m[6]);
    }
    return top;
  }
  function child(e, name) { for (var i = 0; i < e.children.length; i++) if (e.children[i].name === name) return e.children[i]; return null; }
  function childrenOf(e, name) { return e.children.filter(function (c) { return c.name === name; }); }
  function deep(e, name) { var out = []; (function rec(x) { x.children.forEach(function (c) { if (c.name === name) out.push(c); rec(c); }); })(e); return out; }

  function wrapRoot(items, title) {
    var map = M.newMap(title || 'Mappa importata', 'idee');
    if (items.length === 1) { map.root = items[0]; }
    else map.root.children = items;
    if (!clean(map.root.text)) map.root.text = title || 'Mappa importata';
    return map;
  }

  // ------------------------------------------------------------------ scaletta di testo e Markdown
  /* Righe con titoli (#), elenchi rientrati o semplici rientri diventano un albero.
     Il testo libero sotto un titolo o una voce diventa la sua nota. */
  function fromOutlineText(text, title) {
    var lines = String(text || '').replace(/\r/g, '').replace(/\t/g, '    ').split('\n');
    var items = [];
    var structured = lines.some(function (l) { return /^\s*(#{1,6}\s|[-*+•]\s|\d+[.)]\s)/.test(l); });
    var unit = 0;
    lines.forEach(function (l) { var m = /^( +)\S/.exec(l); if (m && (!unit || m[1].length < unit)) unit = m[1].length; });
    unit = Math.max(1, Math.min(unit || 2, 4));
    var headLevel = 0, minHead = 7;
    lines.forEach(function (l) { var h = /^(#{1,6})\s/.exec(l); if (h) minHead = Math.min(minHead, h[1].length); });
    var stack = [];      // [{ level, node }]
    var last = null, fence = false;
    lines.forEach(function (raw) {
      if (/^\s*```/.test(raw)) { fence = !fence; return; }
      if (fence || !raw.trim()) return;
      var h = /^(#{1,6})\s+(.*)$/.exec(raw), level, textOf;
      if (h) { level = h[1].length - minHead; headLevel = level + 1; textOf = h[2]; }
      else {
        var li = /^(\s*)(?:[-*+•]|\d+[.)])\s+(.*)$/.exec(raw);
        if (li) { level = headLevel + Math.floor(li[1].length / unit); textOf = li[2]; }
        else if (!structured) { var ind = /^(\s*)/.exec(raw)[1].length; level = Math.floor(ind / unit); textOf = raw.trim(); }
        else { if (last) last.note = (last.note ? last.note + '\n' : '') + raw.trim(); return; }
      }
      textOf = textOf.replace(/^\[( |x|X)\]\s+/, function (_, c) { raw = c === ' ' ? 'todo' : 'done'; return ''; });
      var n = M.node(clean(textOf.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1')));
      if (raw === 'todo' || raw === 'done') n.task = raw;
      while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
      if (stack.length) stack[stack.length - 1].node.children.push(n); else items.push(n);
      stack.push({ level: level, node: n });
      last = n;
    });
    return wrapRoot(items, title);
  }

  /* La mappa come Markdown: titolo, poi un elenco rientrato con compiti, etichette, note e fonti. */
  function toMarkdown(map) {
    var tagName = {};
    (map.tags || []).forEach(function (t) { tagName[t.id] = t.name; });
    var lines = ['# ' + clean(map.root.text), ''];
    if (map.root.note) lines.push(map.root.note, '');
    (function rec(n, depth) {
      n.children.forEach(function (c) {
        if (c.proposed) return;
        var pad = new Array(depth + 1).join('  ');
        var head = (c.task ? (c.task === 'done' ? '[x] ' : '[ ] ') : '') + (c.sticker ? c.sticker + ' ' : '') +
          (c.role && c.role !== 'tesi' ? M.ROLE[c.role] + ': ' : '') + (c.link ? '(' + c.link + ') ' : '') + clean(c.text);
        var tags = (c.tags || []).map(function (id) { return tagName[id]; }).filter(Boolean);
        if (tags.length) head += ' ' + tags.map(function (t) { return '#' + t.replace(/\s+/g, '-'); }).join(' ');
        if (c.ref) head += ' — fonte: ' + M.refLabel(c.ref);
        lines.push(pad + '- ' + head);
        if (c.note) c.note.split('\n').forEach(function (l) { lines.push(pad + '  ' + l); });
        if (c.summary) lines.push(pad + '  In sintesi: ' + clean(c.summary));
        rec(c, depth + 1);
      });
    })(map.root, 0);
    return lines.join('\n') + '\n';
  }

  // ------------------------------------------------------------------ OPML
  function fromOPML(src, title) {
    var doc = parseXml(src);
    var body = deep(doc, 'body')[0];
    if (!body) throw new Error('non è un file OPML');
    function conv(o) {
      var n = M.node(clean(o.attrs.text || o.attrs.title || ''));
      var note = o.attrs._note || o.attrs.note;
      if (note) n.note = note;
      if (o.attrs._status === 'checked') n.task = 'done';
      n.children = childrenOf(o, 'outline').map(conv);
      return n;
    }
    var t = deep(doc, 'title')[0];
    return wrapRoot(childrenOf(body, 'outline').map(conv), (t && clean(t.text)) || title);
  }
  function toOPML(map) {
    var x = M.xml;
    function out(n, depth) {
      var pad = new Array(depth + 2).join('  ');
      var a = ' text="' + x(clean(n.text)) + '"' + (n.note ? ' _note="' + x(n.note).replace(/\n/g, '&#10;') + '"' : '') + (n.task === 'done' ? ' _status="checked"' : '');
      var ch = n.children.filter(function (c) { return !c.proposed; });
      if (!ch.length) return pad + '<outline' + a + '/>';
      return pad + '<outline' + a + '>\n' + ch.map(function (c) { return out(c, depth + 1); }).join('\n') + '\n' + pad + '</outline>';
    }
    return '<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head><title>' + x(clean(map.root.text)) + '</title></head>\n  <body>\n' + out(map.root, 1) + '\n  </body>\n</opml>\n';
  }

  // ------------------------------------------------------------------ FreeMind / Freeplane (.mm)
  function fromFreeMind(src, title) {
    var doc = parseXml(src);
    var mapEl = child(doc, 'map');
    if (!mapEl) throw new Error('non è una mappa FreeMind');
    function textOfRich(e) { var out = []; (function rec(x) { if (x.text.trim()) out.push(x.text.trim()); x.children.forEach(rec); })(e); return out.join(' '); }
    function conv(o) {
      var n = M.node(clean(o.attrs.TEXT || ''));
      childrenOf(o, 'richcontent').forEach(function (r) {
        var t = textOfRich(r);
        if (r.attrs.TYPE === 'NODE' && !n.text) n.text = clean(t); else if (t) n.note = (n.note ? n.note + '\n' : '') + t;
      });
      if (o.attrs.FOLDED === 'true') n.collapsed = true;
      if (o.attrs.LINK) n.note = (n.note ? n.note + '\n' : '') + o.attrs.LINK;
      n.children = childrenOf(o, 'node').map(conv);
      return n;
    }
    return wrapRoot(childrenOf(mapEl, 'node').map(conv), title);
  }

  // ------------------------------------------------------------------ Xmind
  /* content.json dei file .xmind recenti: si legge il primo foglio. */
  function fromXmindJson(data, title) {
    var sheet = Array.isArray(data) ? data[0] : data;
    if (!sheet || !sheet.rootTopic) throw new Error('nessun foglio leggibile nel file Xmind');
    var ids = {}, tags = [], tagId = {};
    function conv(t) {
      var n = M.node(clean(t.title || ''));
      ids[t.id] = n.id;
      var note = t.notes && (t.notes.plain ? t.notes.plain.content : (t.notes.realHTML && t.notes.realHTML.content));
      if (note) n.note = String(note).replace(/<[^>]+>/g, ' ').trim();
      if (t.branch === 'folded') n.collapsed = true;
      if (t.href && !/^xmind:/.test(t.href)) n.note = (n.note ? n.note + '\n' : '') + t.href;
      (t.labels || []).forEach(function (l) {
        if (!tagId[l]) { tagId[l] = 't' + M.uid().slice(0, 6); tags.push({ id: tagId[l], name: String(l), color: tags.length % 8 }); }
        (n.tags = n.tags || []).push(tagId[l]);
      });
      (t.markers || []).forEach(function (mk) {
        var id = String(mk.markerId || '');
        if (/^task-done/.test(id)) n.task = 'done'; else if (/^task-/.test(id)) n.task = 'todo';
        else if (/^priority-1/.test(id)) (n.marks = n.marks || []).push('p1');
        else if (/^priority-2/.test(id)) (n.marks = n.marks || []).push('p2');
        else if (/^priority-3/.test(id)) (n.marks = n.marks || []).push('p3');
        else if (/^star/.test(id)) (n.marks = n.marks || []).push('stella');
        else if (/^flag/.test(id)) (n.marks = n.marks || []).push('bandiera');
        else if (/question/.test(id)) (n.marks = n.marks || []).push('dubbio');
      });
      var kids = (t.children && t.children.attached) || [];
      n.children = kids.map(conv);
      ((t.children && t.children.summary) || []).forEach(function (s) { if (s.title && !n.summary) n.summary = clean(s.title); });
      if (t.boundaries && t.boundaries.length) n.boundary = { label: clean(t.boundaries[0].title || '') };
      return n;
    }
    var map = M.newMap(title, 'idee');
    map.root = conv(sheet.rootTopic);
    if (!map.root.text) map.root.text = clean(sheet.title) || title || 'Mappa importata';
    if (tags.length) map.tags = tags;
    (sheet.relationships || []).forEach(function (r) {
      if (ids[r.end1Id] && ids[r.end2Id]) map.cross.push({ id: 'x' + M.uid(), from: ids[r.end1Id], to: ids[r.end2Id], label: clean(r.title || '') });
    });
    return map;
  }
  /* content.xml dei file .xmind di vecchia generazione. */
  function fromXmindXml(src, title) {
    var doc = parseXml(src);
    var sheet = deep(doc, 'sheet')[0];
    var topic = sheet && child(sheet, 'topic');
    if (!topic) throw new Error('nessun foglio leggibile nel file Xmind');
    function conv(t) {
      var ti = child(t, 'title');
      var n = M.node(clean(ti ? ti.text : ''));
      var notes = child(t, 'notes'), plain = notes && child(notes, 'plain');
      if (plain && plain.text.trim()) n.note = plain.text.trim();
      var ch = child(t, 'children');
      if (ch) childrenOf(ch, 'topics').forEach(function (g) { if (g.attrs.type === 'attached' || !g.attrs.type) n.children = n.children.concat(childrenOf(g, 'topic').map(conv)); });
      return n;
    }
    var map = M.newMap(title, 'idee');
    map.root = conv(topic);
    if (!map.root.text) map.root.text = title || 'Mappa importata';
    return map;
  }

  // ------------------------------------------------------------------ dal testo alla mappa
  /* Ricava una mappa dalla struttura di un testo: titoli riconosciuti, capoversi sotto i titoli.
     Ogni nodo porta `span` { pos, len }: il tratto di testo da cui nasce, per ancorarlo alla fonte.
     Senza un modello linguistico non si capisce il senso: si segue la forma del testo. */
  function fromText(text, title, opts) {
    opts = opts || {};
    text = String(text || '');
    var maxNodes = opts.max || 320;
    var paras = [], re = /[^\n]+(?:\n(?!\s*\n)[^\n]+)*/g, m;
    var blank = /\n\s*\n/.test(text);
    if (blank) { while ((m = re.exec(text)) !== null) paras.push({ pos: m.index, text: m[0] }); }
    else { var lr = /[^\n]+/g; while ((m = lr.exec(text)) !== null) paras.push({ pos: m.index, text: m[0] }); }
    paras = paras.filter(function (p) { return p.text.trim().length > 1; });

    function headingLevel(p, next) {
      var t = p.text.trim();
      var md = /^(#{1,6})\s+\S/.exec(t);
      if (md) return md[1].length;
      if (t.length > 110 || /\n/.test(t)) return 0;
      var num = /^(\d+(?:\.\d+)*)[.)]?\s+\S/.exec(t);
      if (num && t.length < 100 && !/[.;,:]$/.test(t)) return Math.min(4, num[1].split('.').length);
      if (/^(capitolo|parte|sezione|introduzione|conclusion[ei]|premessa|appendice|chapter|part|section|introduction)\b/i.test(t) && t.length < 80 && !/[.;,]$/.test(t)) return 1;
      if (/^[IVXLC]{1,6}[.)]\s+\S/.test(t) && t.length < 90) return 1;
      var letters = t.replace(/[^A-Za-zÀ-ÿ]/g, '');
      if (letters.length > 3 && t === t.toUpperCase() && t.length < 80) return 1;
      if (t.length <= 70 && !/[.;,:!?…»"”)]$/.test(t) && /^[A-ZÀ-Ý0-9«"“]/.test(t) && next && next.text.trim().length > 160 && t.split(/\s+/).length <= 10) return 2;
      return 0;
    }
    function firstSentence(t) {
      t = clean(t);
      var e = /[.!?…](?=\s|$)/.exec(t);
      var s = e && e.index > 24 ? t.slice(0, e.index + 1) : t;
      return short(s, 150);
    }

    var map = M.newMap(title || 'Mappa dal testo', 'idee');
    var stack = [{ level: 0, node: map.root }];
    var count = 0, heads = 0;
    // titoli già noti (dagli stili di Word): valgono quelli, senza tirare a indovinare dalla forma
    var hints = (opts.headings || []).slice().sort(function (a, b) { return a.pos - b.pos; }), hi = 0;
    var levels = paras.map(function (p, i) {
      if (!hints.length) return headingLevel(p, paras[i + 1]);
      while (hi < hints.length && hints[hi].pos < p.pos) hi++;
      if (hi < hints.length && hints[hi].pos < p.pos + p.text.length && p.text.length < 300) return hints[hi].level;
      var md = /^(#{1,6})\s+\S/.exec(p.text.trim());
      return md ? md[1].length : 0;
    });
    var minLevel = 9;
    levels.forEach(function (l) { if (l) { minLevel = Math.min(minLevel, l); heads++; } });
    var plain = paras.length - heads;
    var perHead = opts.perHead || (plain > maxNodes ? Math.max(1, Math.floor(maxNodes / Math.max(1, heads))) : 99);
    var under = 0;
    paras.forEach(function (p, i) {
      if (count >= maxNodes) return;
      var lv = levels[i];
      if (lv) {
        var level = lv - minLevel + 1;
        while (stack.length > 1 && stack[stack.length - 1].level >= level) stack.pop();
        var h = M.node(clean(p.text.replace(/^#{1,6}\s+/, '')), { span: { pos: p.pos, len: p.text.length } });
        stack[stack.length - 1].node.children.push(h);
        stack.push({ level: level, node: h });
        under = 0; count++;
        return;
      }
      if (under >= perHead) return;
      var n = M.node(firstSentence(p.text), { span: { pos: p.pos, len: p.text.length } });
      stack[stack.length - 1].node.children.push(n);
      under++; count++;
    });
    // senza titoli: i capoversi si raccolgono a gruppi, per non avere un solo ventaglio lunghissimo
    if (!heads && map.root.children.length > 14) {
      var all = map.root.children, size = Math.ceil(all.length / Math.ceil(all.length / 7)), groups = [];
      for (var g = 0; g < all.length; g += size) {
        var part = all.slice(g, g + size);
        var gn = M.node('Capoversi ' + (g + 1) + '–' + (g + part.length), { span: { pos: part[0].span.pos, len: part[part.length - 1].span.pos + part[part.length - 1].span.len - part[0].span.pos } });
        gn.children = part; gn.collapsed = g > 0;
        groups.push(gn);
      }
      map.root.children = groups;
    }
    return { map: map, headings: heads, nodes: count, paragraphs: paras.length };
  }

  /* Legge la risposta di un modello: righe rientrate «- titolo | «citazione»». */
  function fromModelOutline(answer, title) {
    var map = M.newMap(title || 'Mappa dal testo', 'idee');
    var stack = [{ level: -1, node: map.root }];
    String(answer || '').split('\n').forEach(function (raw) {
      var m = /^(\s*)[-*•]\s+(.*)$/.exec(raw.replace(/\t/g, '  '));
      if (!m) return;
      var level = Math.floor(m[1].length / 2);
      var parts = m[2].split(/\s*\|\s*/);
      var t = clean(parts[0].replace(/^["«]|["»]$/g, ''));
      if (!t) return;
      var n = M.node(short(t, 160));
      var q = parts.slice(1).join(' | ').replace(/^\s*["«“]/, '').replace(/["»”]\s*$/, '').trim();
      if (q) n.quote = q;
      while (stack.length > 1 && stack[stack.length - 1].level >= level) stack.pop();
      stack[stack.length - 1].node.children.push(n);
      stack.push({ level: level, node: n });
    });
    return map;
  }

  // ------------------------------------------------------------------ dalla mappa alla bozza (Word, con le fonti in nota)
  function docxDraft(map, raw) {
    var x = M.xml;
    if (raw) map = { root: { text: '', children: [] }, tags: [] };      // un documento qualsiasi, costruito da chi chiama
    var notes = [];
    var tagName = {};
    (map.tags || []).forEach(function (t) { tagName[t.id] = t.name; });
    function run(text, rpr) {
      return String(text).split('\n').map(function (line, i) { return (i ? '<w:r><w:br/></w:r>' : '') + '<w:r>' + (rpr ? '<w:rPr>' + rpr + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + x(line) + '</w:t></w:r>'; }).join('');
    }
    function noteRef(text) { notes.push(text); return '<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteReference w:id="' + notes.length + '"/></w:r>'; }
    function para(inner, style, ind) {
      var ppr = (style ? '<w:pStyle w:val="' + style + '"/>' : '') + (ind ? '<w:ind w:left="' + ind + '" w:right="' + ind + '"/>' : '');
      return '<w:p>' + (ppr ? '<w:pPr>' + ppr + '</w:pPr>' : '') + inner + '</w:p>';
    }
    function source(ref) {
      var t = M.refLabel(ref) || 'fonte';
      if (ref.type === 'work') return t + '.';
      if (ref.type === 'doc') return t + (ref.pos != null ? ', passo richiamato nella mappa' : '') + '.';
      return t + '.';
    }
    var body = raw ? raw(run, noteRef, para) : [para(run(map.root.text), 'Title')];
    if (map.root.note) body.push(para(run(map.root.note)));
    if (map.root.ref) body.push(para(run('Fonte di partenza', 'i') + noteRef(source(map.root.ref))));
    (function rec(n, depth) {
      n.children.forEach(function (c) {
        if (c.proposed) return;
        var isQuote = /^[«"“]/.test(c.text.trim());
        var lead = (c.role && c.role !== 'tesi' && c.role !== 'appoggio' ? M.ROLE[c.role] + '. ' : '') + (c.link ? c.link.charAt(0).toUpperCase() + c.link.slice(1) + ': ' : '');
        var task = c.task ? (c.task === 'done' ? '☑ ' : '☐ ') : '';
        if (isQuote && c.ref) body.push(para(run(c.text) + noteRef(source(c.ref)), 'Quote', 567));
        else if (depth <= 3 && c.children.some(function (k) { return !k.proposed; })) body.push(para(run(task + lead + c.text) + (c.ref ? noteRef(source(c.ref)) : ''), 'Heading' + depth));
        else body.push(para(run(task + lead + c.text) + (c.ref ? noteRef(source(c.ref)) : '')));
        if (c.note) body.push(para(run(c.note)));
        var tags = (c.tags || []).map(function (id) { return tagName[id]; }).filter(Boolean);
        if (tags.length) body.push(para(run('Etichette: ' + tags.join(', '), '<w:i/><w:sz w:val="20"/>')));
        rec(c, depth + 1);
        if (c.summary) body.push(para(run('In sintesi: ', '<w:b/>') + run(c.summary)));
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
      heading('Title', 'Title', 40, 0) + heading('Heading1', 'heading 1', 32, 1) + heading('Heading2', 'heading 2', 28, 2) + heading('Heading3', 'heading 3', 26, 3) +
      '<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="120" w:after="160" w:line="300" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="FootnoteText"><w:name w:val="footnote text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>' +
      '<w:style w:type="character" w:styleId="FootnoteReference"><w:name w:val="footnote reference"/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style>' +
      '</w:styles>';
    var document = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + W + '><w:body>' + body.join('') +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>';
    var foot = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:footnotes ' + W + '>' +
      '<w:footnote w:type="separator" w:id="-1"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:separator/></w:r></w:p></w:footnote>' +
      '<w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>' +
      notes.map(function (t, i) {
        return '<w:footnote w:id="' + (i + 1) + '"><w:p><w:pPr><w:pStyle w:val="FootnoteText"/></w:pPr><w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteRef/></w:r><w:r><w:t xml:space="preserve"> </w:t></w:r>' + (Array.isArray(t) ? t.map(function (r) { return run(r.t, r.i ? '<w:i/>' : ''); }).join('') : run(t)) + '</w:p></w:footnote>';
      }).join('') + '</w:footnotes>';
    var bytes = M.zip([
      { name: '[Content_Types].xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml"/></Types>' },
      { name: '_rels/.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
      { name: 'word/_rels/document.xml.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes" Target="footnotes.xml"/></Relationships>' },
      { name: 'word/document.xml', text: document },
      { name: 'word/styles.xml', text: styles },
      { name: 'word/footnotes.xml', text: foot }
    ]);
    return { bytes: bytes, notes: notes.length };
  }

  var api = { parseXml: parseXml, fromOutlineText: fromOutlineText, toMarkdown: toMarkdown, fromOPML: fromOPML, toOPML: toOPML, fromFreeMind: fromFreeMind,
    fromXmindJson: fromXmindJson, fromXmindXml: fromXmindXml, fromText: fromText, fromModelOutline: fromModelOutline, docxDraft: docxDraft };
  Object.keys(api).forEach(function (k) { M[k] = api[k]; });
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof self !== 'undefined' ? self : this);
