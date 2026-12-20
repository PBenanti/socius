/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — mappe, ritorno al testo: confrontare la mappa con il testo da cui nasce (capoversi senza nodo,
   nodi senza fonte) e scaricare una copia del testo riordinata secondo la mappa. L'originale non viene mai toccato.
   Qui stanno anche i titoli letti dagli stili di un file Word, usati da «Dal testo». */
(function () {
  'use strict';

  var S = window.Socius, Core = window.SociusCore, M = window.SociusMappe, UI = window.SociusMappeUI;
  if (!S || !M || !UI || !UI._ || !M.docxBlocks) return;
  var U = UI._;
  var $ = function (id) { return document.getElementById(id); };
  var el = S.el;

  /* Il file di un testo indicizzato, riletto dalla sua cartella. */
  async function docFile(doc) {
    var src = S.sourceById(doc.sourceId);
    if (!src || !src.handle) throw new Error('la cartella di questo testo non è più tra le fonti');
    var parts = doc.path.split('/'), dir = src.handle;
    for (var i = 0; i < parts.length - 1; i++) dir = await dir.getDirectoryHandle(parts[i]);
    return (await dir.getFileHandle(parts[parts.length - 1])).getFile();
  }
  async function docxParts(file) {
    var buf = await file.arrayBuffer();
    var entries = await U.unzip(buf), dec = new TextDecoder();
    if (!entries['word/document.xml']) throw new Error('non è un documento Word leggibile');
    var parts = M.docxBlocks(dec.decode(entries['word/document.xml']), entries['word/styles.xml'] ? dec.decode(entries['word/styles.xml']) : '');
    parts.entries = entries;
    return parts;
  }
  /* I titoli di un file Word, dagli stili (o dal grassetto di una riga breve), ritrovati nel testo già letto. */
  async function headings(file, text) {
    var parts = await docxParts(file);
    M.alignBlocks(parts.blocks, text);
    var hs = parts.blocks.filter(function (b) { return b.level && b.pos != null; });
    var styled = hs.filter(function (b) { return !b.manual; }).length;
    return { headings: hs.map(function (b) { return { pos: b.pos, level: b.level }; }), styled: styled, manual: hs.length - styled };
  }
  window.SociusMappeTesto = { docFile: docFile, headings: headings };

  /* Un archivio ZIP compresso, per riscrivere un file Word senza farlo crescere. Senza CompressionStream i file restano non compressi. */
  async function zipFiles(files) {
    if (typeof CompressionStream !== 'function') return M.zip(files);
    var enc = new TextEncoder(), parts = [], central = [], offset = 0;
    function u16(v) { return [v & 255, (v >>> 8) & 255]; }
    function u32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
    for (var i = 0; i < files.length; i++) {
      var f = files[i], name = enc.encode(f.name), raw = f.bytes, crc = M.crc32(raw);
      var packed = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
      var method = packed.length < raw.length ? 8 : 0, data = method ? packed : raw;
      var head = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(method), u16(0), u16(0x21), u32(crc), u32(data.length), u32(raw.length), u16(name.length), u16(0));
      parts.push(new Uint8Array(head), name, data);
      central.push({ name: name, crc: crc, size: raw.length, csize: data.length, method: method, offset: offset });
      offset += head.length + name.length + data.length;
    }
    var cdStart = offset, cdSize = 0;
    central.forEach(function (c) {
      var h = [].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(c.method), u16(0), u16(0x21), u32(c.crc), u32(c.csize), u32(c.size), u16(c.name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(c.offset));
      parts.push(new Uint8Array(h), c.name);
      cdSize += h.length + c.name.length;
    });
    parts.push(new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(central.length), u16(central.length), u32(cdSize), u32(cdStart), u16(0))));
    var out = new Uint8Array(parts.reduce(function (a, p) { return a + p.length; }, 0)), at = 0;
    parts.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }

  // ------------------------------------------------------------------ il confronto
  function cur() { return UI.current; }

  /* Il testo con cui confrontare la mappa: quello da cui è nata, altrimenti quello a cui rimanda la maggior parte dei nodi. */
  function guessDoc() {
    var c = cur(), o = c.map.origin;
    if (o && o.type === 'doc' && S.state.byKey.get(o.key)) return S.state.byKey.get(o.key);
    var votes = {};
    M.walk(c.map, function (n) { if (n.ref && n.ref.type === 'doc') votes[n.ref.key] = (votes[n.ref.key] || 0) + 1; });
    var best = Object.keys(votes).sort(function (a, b) { return votes[b] - votes[a]; })[0];
    return best ? S.state.byKey.get(best) || null : null;
  }

  /* Carica testo e blocchi. src: { doc } oppure { file }. Restituisce { name, ext, text, blocks, parts, doc, why }. */
  async function loadText(src) {
    var out = { doc: src.doc || null, parts: null, why: '' };
    if (src.doc) {
      var d = src.doc;
      out.name = d.name; out.ext = d.ext; out.text = d.text;
      if (d.ext === 'docx') {
        try { out.parts = await docxParts(src.file || await docFile(d)); M.alignBlocks(out.parts.blocks, out.text); out.blocks = out.parts.blocks; }
        catch (e) { out.blocks = M.textBlocks(out.text); out.why = 'Il file Word non si è lasciato rileggere dalla sua cartella (' + S.errText(e) + '): il confronto è fatto sul testo dell\'indice. Per avere la copia riordinata, indica il file qui sotto.'; }
      } else out.blocks = M.textBlocks(out.text);
      return out;
    }
    var f = src.file, ext = (f.name.split('.').pop() || '').toLowerCase();
    out.name = f.name.replace(/\.[^.]+$/, ''); out.ext = ext;
    if (ext === 'docx') {
      out.text = (await window.mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() })).value || '';
      out.parts = await docxParts(f); M.alignBlocks(out.parts.blocks, out.text); out.blocks = out.parts.blocks;
    } else {
      out.text = await U.fileText(f);
      out.blocks = M.textBlocks(out.text);
      if (ext === 'pdf') out.why = 'Di un PDF si può fare il confronto, non la copia riordinata: per quella serve il file Word o di testo.';
    }
    return out;
  }

  /* Dove sta ogni nodo nel testo: dal rinvio alla fonte, altrimenti cercando le sue parole. */
  function anchors(t) {
    var c = cur(), norm = Core.normalize(t.text).replace(/\s/g, ' ');
    var byText = {};
    t.blocks.forEach(function (b) { if (b.pos != null) { var k = Core.normalize(b.text).replace(/^#+\s*/, '').replace(/\s+/g, ' ').trim(); if (k) (byText[k] = byText[k] || []).push(b.pos); } });
    var nodes = [], last = 0;
    // un testo può ripetere le stesse parole: si cerca prima più avanti dell'ultimo punto trovato, poi dall'inizio
    function find(q) {
      q = Core.normalize(q).replace(/\s+/g, ' ').trim();
      if (q.length < 8) return null;
      var at = norm.indexOf(q, last);
      if (at === -1) at = norm.indexOf(q);
      if (at === -1 && q.length > 48) { var head = q.slice(0, 48); at = norm.indexOf(head, last); if (at === -1) at = norm.indexOf(head); }
      return at === -1 ? null : at;
    }
    (function rec(n, depth) {
      n.children.forEach(function (k) {
        var pos = null, other = false;
        if (k.ref && k.ref.type === 'doc' && t.doc && k.ref.key === t.doc.key && k.ref.pos != null) pos = k.ref.pos;
        else if (k.ref) other = true;
        if (pos == null) {
          var key = Core.normalize(k.text).replace(/\s+/g, ' ').trim();
          if (byText[key]) pos = byText[key].filter(function (p) { return p >= last; })[0];
          if (pos == null && byText[key]) pos = byText[key][0];
          if (pos == null) {
            var q = k.note && /^«/.test(k.note) ? k.note.replace(/^«|»$/g, '').replace(/…$/, '') : (k.note && k.children.length === 0 ? k.note.replace(/…$/, '') : '');
            if (q) pos = find(q.slice(0, 120));
            if (pos == null && k.text.replace(/…$/, '').length >= 20) pos = find(k.text.replace(/…$/, ''));
          }
        }
        if (pos != null) last = pos + 1;
        nodes.push({ id: k.id, text: k.text, pos: pos, proposed: !!k.proposed || (pos == null && other), depth: depth });
        rec(k, depth + 1);
      });
    })(c.map.root, 1);
    return nodes;
  }

  function shortText(s, n) { return U.shortText(String(s).replace(/^#+\s*/, ''), n); }

  var state = null;
  async function analyse(src, box, say) {
    say('Lettura del testo…');
    var t = await loadText(src);
    if (!t.blocks.length) throw new Error('nel testo non ci sono capoversi');
    var nodes = anchors(t);
    state = { t: t, nodes: nodes, todo: state ? state.todo : true };
    draw(box, say);
  }

  function draw(box, say) {
    var t = state.t, nodes = state.nodes, c = cur();
    var plan = M.backPlan(t.blocks, nodes, { placeholders: state.todo });
    state.plan = plan;
    box.textContent = '';
    var paras = t.blocks.filter(function (b) { return b.text && b.text.trim().length > 1; }).length;
    var withSrc = nodes.filter(function (n) { return n.pos != null; }).length;
    var sum = el('div', 'back-sum');
    function fig(n, label) { var d = el('div'); d.appendChild(el('b', null, String(n))); d.appendChild(el('span', null, label)); sum.appendChild(d); }
    fig(paras - plan.loose.length, paras - plan.loose.length === 1 ? 'capoverso su ' + paras + ' ha un nodo' : 'capoversi su ' + paras + ' hanno un nodo');
    fig(plan.loose.length, plan.loose.length === 1 ? 'capoverso senza nodo' : 'capoversi senza nodo');
    fig(plan.bare.length, plan.bare.length === 1 ? 'nodo senza fonte nel testo' : 'nodi senza fonte nel testo');
    fig(plan.moved, plan.moved === 1 ? 'parte ha cambiato posto' : 'parti hanno cambiato posto');
    box.appendChild(sum);
    if (t.why) box.appendChild(el('p', 'meta warnt', t.why));

    var cols = el('div', 'back-cols');
    // capoversi senza nodo
    var a = el('div', 'back-col');
    a.appendChild(el('h3', null, 'Capoversi senza nodo'));
    var la = el('div', 'back-list');
    if (!plan.loose.length) la.appendChild(el('div', 'pal-foot', 'Ogni capoverso del testo ha il suo nodo.'));
    plan.loose.slice(0, 200).forEach(function (i) {
      var b = t.blocks[i], row = el('div', 'back-row');
      var open = el('button', 'back-text', shortText(b.text, 150)); open.type = 'button';
      open.title = t.doc && b.pos != null ? 'Apri il capoverso nel testo' : b.text.trim().slice(0, 600);
      open.onclick = function () { if (t.doc && b.pos != null) { $('m-back-dlg').close(); S.openReader(t.doc, [], b.pos, [{ pos: b.pos, len: Math.min(b.len, b.text.trim().length) }]); } };
      var add = el('button', 'ghost small', '+ nodo'); add.type = 'button'; add.title = 'Aggiunge alla mappa un nodo per questo capoverso, dopo il nodo del capoverso che lo precede';
      add.onclick = function () { addNode(i); draw(box, say); };
      row.appendChild(open); row.appendChild(add); la.appendChild(row);
    });
    if (plan.loose.length > 200) la.appendChild(el('div', 'pal-foot', 'E altri ' + (plan.loose.length - 200) + '.'));
    a.appendChild(la); cols.appendChild(a);
    // nodi senza fonte
    var bcol = el('div', 'back-col');
    bcol.appendChild(el('h3', null, 'Nodi senza fonte nel testo'));
    var lb = el('div', 'back-list');
    if (!plan.bare.length) lb.appendChild(el('div', 'pal-foot', 'Ogni nodo rimanda a un punto del testo.'));
    plan.bare.forEach(function (id) {
      var n = U.node(id); if (!n) return;
      var row = el('div', 'back-row');
      var go = el('button', 'back-text', shortText(n.text, 150)); go.type = 'button'; go.title = 'Mostra il nodo sulla mappa';
      go.onclick = function () { $('m-back-dlg').close(); U.openTo(id); $('m-stage').focus(); };
      row.appendChild(go); lb.appendChild(row);
    });
    bcol.appendChild(lb); cols.appendChild(bcol);
    box.appendChild(cols);

    // la copia riordinata
    var can = (t.ext === 'docx' && !!t.parts) || (t.ext !== 'docx' && t.ext !== 'pdf');
    var foot = el('div', 'back-foot');
    var lm = el('label', 'chk'), cb = el('input'); cb.type = 'checkbox'; cb.checked = state.todo;
    cb.onchange = function () { state.todo = cb.checked; draw(box, say); };
    lm.appendChild(cb); lm.appendChild(document.createTextNode(' Segna nella copia i nodi senza fonte come «[Da scrivere: …]», al posto che hanno nella mappa'));
    foot.appendChild(lm);
    foot.appendChild(el('p', 'meta', plan.moved || (state.todo && plan.bare.length)
      ? 'La copia segue l\'ordine della mappa. I capoversi sono spostati interi, con la loro formattazione e le loro note; quelli senza nodo seguono il capoverso che li precedeva. L\'originale non viene toccato.'
      : 'L\'ordine della mappa è quello del testo: la copia sarebbe uguale all\'originale. Sposta i rami sulla mappa, poi torna qui.'));
    var acts = el('div', 'actions');
    var ok = el('button', null, t.ext === 'docx' ? 'Scarica il Word riordinato' : 'Scarica il testo riordinato'); ok.type = 'button';
    ok.disabled = !can || !(plan.moved || (state.todo && plan.bare.length));
    ok.onclick = function () {
      try {
        var name = t.name + ' – riordinato';
        if (t.ext === 'docx') {
          var xml = M.reorderDocx(t.parts, plan.order), enc = new TextEncoder();
          var files = Object.keys(t.parts.entries).map(function (k) { return { name: k, bytes: k === 'word/document.xml' ? enc.encode(xml) : t.parts.entries[k] }; });
          zipFiles(files).then(function (bytes) { U.download(bytes, name + '.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'); }).catch(function (e) { say('Copia non riuscita: ' + S.errText(e), 'ko'); });
        } else U.download(new TextEncoder().encode(M.reorderText(t.blocks, plan.order)), name + '.' + (t.ext === 'md' || t.ext === 'markdown' ? 'md' : 'txt'), 'text/plain');
        say('Copia scaricata: «' + name + '». L\'originale è rimasto com\'era.', 'ok');
      } catch (e) { say('Copia non riuscita: ' + S.errText(e), 'ko'); }
    };
    var no = el('button', 'ghost', 'Chiudi'); no.type = 'button'; no.onclick = function () { $('m-back-dlg').close(); };
    acts.appendChild(ok); acts.appendChild(no); foot.appendChild(acts);
    box.appendChild(foot);
    say(t.doc ? 'Confronto con «' + t.name + '», tra i testi indicizzati.' : 'Confronto con il file «' + t.name + '.' + t.ext + '».', '');
  }

  /* Un nodo nuovo per un capoverso senza nodo: dopo il nodo del capoverso che lo precede, o in testa alla mappa. */
  function addNode(i) {
    var t = state.t, b = t.blocks[i], prevId = null, under = false;
    for (var j = i - 1; j >= 0 && !prevId; j--) {
      var pb = t.blocks[j]; if (pb.pos == null) continue;
      var owner = state.nodes.filter(function (n) { return n.pos != null && n.pos >= pb.pos && n.pos < (pb.end != null ? pb.end : pb.pos + pb.len); })[0];
      if (owner) { prevId = owner.id; under = !!pb.level; }
    }
    var text = shortText((/[^.!?…]+[.!?…]?/.exec(b.text.trim()) || [b.text])[0], 150);
    var made = M.node(text);
    if (t.doc && b.pos != null) made.ref = { type: 'doc', key: t.doc.key, label: t.doc.name, pos: b.pos, len: Math.min(b.len, b.text.trim().length) };
    else made.note = '«' + U.shortText(b.text, 600) + '»';
    UI.change(function (m) {
      var f = prevId ? M.find(m, prevId) : null;
      if (f && f.parent) {
        // dopo un titolo (un nodo con rami) il capoverso gli sta sotto; altrimenti gli sta accanto
        if (under || f.node.children.length) { f.node.children.unshift(made); delete f.node.collapsed; } else f.parent.children.splice(f.index + 1, 0, made);
      } else m.root.children.unshift(made);
    });
    var at = state.nodes.findIndex(function (n) { return n.id === prevId; });
    state.nodes.splice(at + 1, 0, { id: made.id, text: made.text, pos: b.pos, proposed: false });
  }

  function openDialog() {
    var c = cur(); if (!c) return;
    var d = $('m-back-dlg');
    d.textContent = '';
    state = null;
    var form = el('form'); form.method = 'dialog';
    form.appendChild(el('h2', null, 'Dalla mappa al testo'));
    form.appendChild(el('p', 'meta', 'Socius confronta la mappa con il testo: quali capoversi non hanno un nodo, quali nodi non hanno una fonte, e che cosa ha cambiato posto. Poi può darti una copia del testo nell\'ordine della mappa.'));
    var pickRow = el('div', 'back-pick');
    var sel = el('select'); sel.title = 'Il testo con cui confrontare la mappa';
    var guess = guessDoc();
    var docs = U.ownDocs().slice().sort(function (a, b) { return (b.mtime || 0) - (a.mtime || 0); });
    var o0 = el('option', null, docs.length ? 'Scegli un testo indicizzato…' : 'Nessun testo indicizzato'); o0.value = ''; sel.appendChild(o0);
    docs.forEach(function (x) { var o = el('option', null, x.name + ' (' + x.ext + ')'); o.value = x.key; if (guess && guess.key === x.key) o.selected = true; sel.appendChild(o); });
    var fi = el('input'); fi.type = 'file'; fi.accept = '.docx,.md,.markdown,.txt,.pdf'; fi.title = 'Oppure un file: Word, Markdown, testo, PDF';
    pickRow.appendChild(sel); pickRow.appendChild(el('span', 'meta', 'oppure')); pickRow.appendChild(fi);
    form.appendChild(pickRow);
    var st = el('div', 'progress'); form.appendChild(st);
    var box = el('div', 'back-body'); form.appendChild(box);
    function say(t, cls) { st.className = 'progress ' + (cls || ''); st.textContent = t; }
    function run(src) {
      box.textContent = '';
      analyse(src, box, say).catch(function (e) { box.textContent = ''; closeRow(); say('Non riuscito: ' + S.errText(e), 'ko'); });
    }
    function closeRow() { var a = el('div', 'actions'); var no = el('button', 'ghost', 'Chiudi'); no.type = 'button'; no.onclick = function () { d.close(); }; a.appendChild(no); box.appendChild(a); }
    sel.onchange = function () { var x = S.state.byKey.get(sel.value); fi.value = ''; if (x) run({ doc: x }); };
    fi.onchange = function () {
      var f = fi.files[0]; if (!f) return;
      // se il file è quello di un testo indicizzato scelto qui sopra, serve a rileggerne la struttura
      var x = S.state.byKey.get(sel.value);
      if (x && x.ext === 'docx' && /\.docx$/i.test(f.name) && f.name.replace(/\.[^.]+$/, '') === x.name) run({ doc: x, file: f });
      else { sel.value = ''; run({ file: f }); }
    };
    d.appendChild(form);
    d.showModal();
    if (guess) run({ doc: guess });
    else { var o = c.map.origin; say(o && o.name ? 'Questa mappa nasce da «' + o.name + '», che non è tra i testi indicizzati: indica il file.' : 'Scegli il testo con cui confrontare la mappa.', ''); closeRow(); }
  }

  $('m-back').onclick = openDialog;
  UI.backToText = openDialog;
})();
