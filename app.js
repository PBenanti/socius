/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — interfaccia: fonti, indice, Memoria dell'opera. */
(function () {
  'use strict';

  var Core = window.SociusCore;
  var $ = function (id) { return document.getElementById(id); };
  var READ = { md: 1, markdown: 1, txt: 1, docx: 1, pdf: 1 };
  var SKIP_DIR = { '.obsidian': 1, '.git': 1, '.trash': 1, 'node_modules': 1 };
  var KIND = { opera: 'Opera', note: 'Note', biblioteca: 'Biblioteca', altro: 'Altro' };
  var canPick = typeof window.showDirectoryPicker === 'function';

  var state = {
    sources: [],          // { id, label, kind, folder, handle, stats }
    docs: [],             // { key, sourceId, path, name, ext, mtime, size, text, norm, nameNorm }
    byKey: new Map(),
    perm: {},             // id fonte -> 'granted' | 'prompt' | 'denied'
    busy: false,
    last: null,           // ultimo esito di ricerca
    year: null,           // anno scelto nella vista «nel tempo»
    mode: 'search',       // 'search' | 'rep'
    qmode: 'parole',      // 'parole' | 'senso': come cercare nella Memoria
    shingle: null,        // indice per il controllo delle ripetizioni
    shown: 60,
    rev: 0,               // cresce a ogni cambiamento dei testi: serve a sapere se i fili di lavoro hanno la copia aggiornata
    reader: null          // { doc, marks, idx }
  };
  var Lav = window.SociusLavoro;

  // ------------------------------------------------------------------ archivio
  var dbp = null;
  function db() {
    if (!dbp) dbp = new Promise(function (res, rej) {
      var rq = indexedDB.open('socius', 3);
      rq.onupgradeneeded = function () {
        var d = rq.result;
        if (!d.objectStoreNames.contains('sources')) d.createObjectStore('sources', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('docs')) d.createObjectStore('docs', { keyPath: 'key' });
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
        if (!d.objectStoreNames.contains('vec')) d.createObjectStore('vec', { keyPath: 'key' });   // vettori della ricerca per significato
      };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { rej(rq.error); };
    });
    return dbp;
  }
  function run(store, mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var tx = d.transaction(store, mode);
        var rq = fn(tx.objectStore(store));
        tx.oncomplete = function () { res(rq ? rq.result : undefined); };
        tx.onerror = tx.onabort = function () { rej(tx.error); };
      });
    });
  }
  var getAll = function (s) { return run(s, 'readonly', function (o) { return o.getAll(); }); };
  var put = function (s, v) { return run(s, 'readwrite', function (o) { return o.put(v); }); };
  var del = function (s, k) { return run(s, 'readwrite', function (o) { return o.delete(k); }); };
  var kvGet = function (k) { return run('kv', 'readonly', function (o) { return o.get(k); }); };
  var kvSet = function (k, v) { return run('kv', 'readwrite', function (o) { return o.put(v, k); }); };

  function hydrate(d) {
    d.norm = Core.normalize(d.text || '');
    d.nameNorm = Core.normalize(d.name || '');
    return d;
  }
  function stored(d) {  // senza i campi derivati
    var o = { key: d.key, sourceId: d.sourceId, path: d.path, name: d.name, ext: d.ext, mtime: d.mtime, size: d.size, text: d.text };
    if (d.pages) o.pages = d.pages;
    return o;
  }
  function setDoc(d) {
    var old = state.byKey.get(d.key);
    if (old) state.docs[state.docs.indexOf(old)] = d; else state.docs.push(d);
    state.byKey.set(d.key, d);
    state.shingle = null; state.rev++;
  }
  function dropDoc(key) {
    var old = state.byKey.get(key);
    if (!old) return;
    state.docs.splice(state.docs.indexOf(old), 1);
    state.byKey.delete(key);
    state.shingle = null; state.rev++;
  }

  // ------------------------------------------------------------------ utilità
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function fmtDate(ms) {
    if (!ms) return '';
    return new Date(ms).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function plural(n, one, many) { return n.toLocaleString('it-IT') + ' ' + (n === 1 ? one : many); }
  function errText(e) { return (e && (e.message || e.name)) || String(e); }
  function setStatus() {
    $('status').textContent = state.docs.length ? plural(state.docs.length, 'documento indicizzato', 'documenti indicizzati') : '';
  }
  function sourceById(id) { return state.sources.filter(function (s) { return s.id === id; })[0]; }

  // ------------------------------------------------------------------ permessi
  async function checkPerms() {
    for (var i = 0; i < state.sources.length; i++) {
      var s = state.sources[i];
      if (!s.handle) { state.perm[s.id] = 'missing'; continue; }
      try { state.perm[s.id] = await s.handle.queryPermission({ mode: 'read' }); }
      catch (e) { state.perm[s.id] = 'denied'; }
    }
    renderBanner();
  }
  function renderBanner() {
    var b = $('banner');
    var need = state.sources.filter(function (s) { return state.perm[s.id] !== 'granted' && s.handle; });
    b.textContent = '';
    if (!need.length || !canPick) { b.hidden = true; return; }
    b.hidden = false;
    b.appendChild(document.createTextNode('La ricerca funziona sui testi già indicizzati. Per aggiornare l\'indice va riconfermato l\'accesso a ' + plural(need.length, 'cartella', 'cartelle') + '.'));
    var btn = el('button', 'small', 'Riconferma l\'accesso');
    btn.onclick = async function () {
      for (var i = 0; i < need.length; i++) {
        try { state.perm[need[i].id] = await need[i].handle.requestPermission({ mode: 'read' }); }
        catch (e) { /* si prosegue con le altre */ }
      }
      renderBanner(); renderSources();
      reindexAll(true);
    };
    b.appendChild(btn);
  }

  // ------------------------------------------------------------------ indice
  async function readFile(file, ext) {
    if (ext === 'docx') {
      if (Lav && Lav.ok) {
        try { return await Lav.docx(file); }
        catch (e) { /* il filo non ce l'ha fatta: si legge qui */ }
      }
      var buf = await file.arrayBuffer();
      var r = await window.mammoth.extractRawText({ arrayBuffer: buf });
      return r.value || '';
    }
    if (ext === 'pdf') return (await pdfRead(file)).text;
    return await file.text();
  }

  async function walk(dir, prefix, depth, onFile, stats) {
    for await (var entry of dir.values()) {
      if (entry.kind === 'directory') {
        if (SKIP_DIR[entry.name] || entry.name[0] === '.' || depth > 14) continue;
        try { await walk(entry, prefix + entry.name + '/', depth + 1, onFile, stats); }
        catch (e) { stats.errors++; }
      } else {
        await onFile(entry, prefix + entry.name);
      }
    }
  }

  /* Legge un file dell'indice. Restituisce { text, pages }: pages, per i PDF, dice dove comincia ogni pagina nel testo. */
  async function readDoc(file, ext) {
    if (ext !== 'pdf') return { text: await readFile(file, ext), pages: null };
    var r = await pdfRead(file);
    var text = r.text;
    // le note a piè di pagina restano in fondo: servono a ritrovare una citazione che sta in nota
    if (r.notes.length) text += '\n\n— Note —\n\n' + r.notes.join('\n\n');
    return { text: text, pages: r.info.pagesAt && r.info.pagesAt.length ? r.info.pagesAt : null, info: r.info };
  }

  async function indexSource(src, progress, opts) {
    opts = opts || {};
    var t0 = Date.now();
    var existing = new Map();
    state.docs.forEach(function (d) { if (d.sourceId === src.id) existing.set(d.key, d); });
    var seen = new Set();
    var stats = { files: 0, read: 0, kept: 0, legacy: 0, errors: 0, scanned: 0, when: Date.now() };
    var skip = src.skip || {}, nextSkip = {};     // PDF senza testo o illeggibili: non si riprovano finché non cambiano
    var todo = [], pending = [];

    // 1. l'elenco: di ogni file si guardano solo data e dimensione, più file insieme
    await walk(src.handle, '', 0, async function (entry, path) {
      var name = entry.name;
      if (name.indexOf('~$') === 0 || name[0] === '.') return;
      var m = /\.([a-z0-9]+)$/i.exec(name);
      var ext = m ? m[1].toLowerCase() : '';
      if (ext === 'doc') { stats.legacy++; return; }
      if (!READ[ext]) return;
      stats.files++;
      var key = src.id + '/' + path;
      seen.add(key);
      pending.push(entry.getFile().then(function (file) {
        var ex = existing.get(key), sk = skip[path];
        if (!opts.force && ex && ex.mtime === file.lastModified && ex.size === file.size) stats.kept++;
        else if (!opts.force && sk && sk.m === file.lastModified && sk.s === file.size) { nextSkip[path] = sk; if (sk.why === 'vuoto') stats.scanned++; else stats.errors++; }
        else todo.push({ file: file, key: key, path: path, name: name, ext: ext });
      }, function () { stats.errors++; }));
      if (pending.length >= 24) { var batch = pending; pending = []; await Promise.all(batch); }
      if (progress && stats.files % 50 === 0) progress(src.label + ': ' + stats.files + ' file esaminati…');
    }, stats);
    await Promise.all(pending);

    // 2. la lettura dei soli file nuovi o cambiati: prima i testi, poi i PDF, che sono lenti
    todo.sort(function (a, b) { return (a.ext === 'pdf') - (b.ext === 'pdf'); });
    var active = [], limit = (Lav && Lav.ok) ? Lav.readers : 1, done = 0;
    for (var t = 0; t < todo.length; t++) {
      var it = todo[t];
      // i PDF si leggono uno alla volta: la loro lettura occupa già un filo per conto suo
      while (active.length >= (it.ext === 'pdf' ? 1 : limit)) await Promise.race(active);
      var job = (function (it) {
        return (async function () {
          try {
            var r = await readDoc(it.file, it.ext);
            if (it.ext === 'pdf' && r.text.replace(/\s/g, '').length < 40) {
              nextSkip[it.path] = { m: it.file.lastModified, s: it.file.size, why: 'vuoto' }; stats.scanned++;
              if (existing.has(it.key)) { await del('docs', it.key); dropDoc(it.key); }
              return;
            }
            var doc = hydrate({ key: it.key, sourceId: src.id, path: it.path, name: it.name.replace(/\.[^.]+$/, ''), ext: it.ext, mtime: it.file.lastModified, size: it.file.size, text: r.text, pages: r.pages });
            await put('docs', stored(doc));
            setDoc(doc);
            stats.read++;
          } catch (e) {
            stats.errors++;
            if (it.ext === 'pdf') nextSkip[it.path] = { m: it.file.lastModified, s: it.file.size, why: 'errore' };
          }
          done++;
          if (progress) progress(src.label + ': ' + done + ' di ' + todo.length + (it.ext === 'pdf' ? ' — lettura dei PDF…' : ' file letti…'));
        })();
      })(it);
      active.push(job);
      (function (job) { job.then(function () { active.splice(active.indexOf(job), 1); }); })(job);
    }
    await Promise.all(active);

    var gone = [];
    existing.forEach(function (d, key) { if (!seen.has(key)) gone.push(key); });
    for (var i = 0; i < gone.length; i++) { await del('docs', gone[i]); dropDoc(gone[i]); }
    stats.removed = gone.length;
    stats.ms = Date.now() - t0;

    src.stats = stats;
    src.skip = nextSkip;
    await put('sources', src);
    return stats;
  }

  var onIndex = [];   // funzioni da chiamare quando l'indice è stato aggiornato
  var indexedOnce = false, lastIndex = 0;
  async function reindexAll(quiet, force) {
    if (state.busy || !canPick) return;
    state.busy = true;
    var p = $('progress');
    var say = function (t) { if (!quiet) { p.hidden = false; p.textContent = t; } $('status').textContent = 'Controllo dell\'indice…'; };
    var changed = 0, tot = { files: 0, read: 0, removed: 0, ms: 0 };
    try {
      for (var i = 0; i < state.sources.length; i++) {
        var s = state.sources[i];
        if (state.perm[s.id] !== 'granted') continue;
        say(s.label + ': controllo dei file…');
        try {
          var st = await indexSource(s, say, { force: !!force });
          changed += st.read + st.removed; tot.files += st.files; tot.read += st.read; tot.removed += st.removed; tot.ms += st.ms;
        }
        catch (e) { s.stats = Object.assign({}, s.stats, { failed: errText(e) }); }
        renderSources();
      }
    } finally {
      state.busy = false;
      lastIndex = Date.now();
      p.hidden = true;
      setStatus(); renderSources(); fillSourceFilter();
      state.lastCheck = tot;
      // se nessun file è cambiato non c'è niente da ricalcolare: ricerca, grafo e ricerca per significato restano come sono
      if (changed || !indexedOnce || !quiet) {
        doSearch();
        onIndex.forEach(function (fn) { try { fn(); } catch (e) { /* un ascoltatore in errore non ferma gli altri */ } });
      }
      indexedOnce = true;
    }
  }
  // tornando alla finestra dopo un po', si ricontrolla da soli che cosa è cambiato
  document.addEventListener('visibilitychange', function () { if (!document.hidden && indexedOnce && Date.now() - lastIndex > 15 * 60000) reindexAll(true); });

  // ------------------------------------------------------------------ PDF
  var pdfLib = null;
  /* Il testo di un PDF, ricostruito dalla pagina: { text, notes, info }. info.pagesAt dice dove comincia ogni pagina. */
  async function pdfRead(file) {
    if (!pdfLib) { pdfLib = await import('./vendor/pdf/pdf.min.mjs'); pdfLib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf/pdf.worker.min.mjs', document.baseURI).href; }
    var task = pdfLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    var doc = await task.promise, pages = [];
    try {
      for (var p = 1; p <= doc.numPages; p++) {
        var page = await doc.getPage(p);
        var vp = page.getViewport({ scale: 1 });
        var content = await page.getTextContent();
        pages.push({ w: vp.width, h: vp.height, items: content.items.filter(function (it) { return it.transform && typeof it.str === 'string'; }).map(function (it) {
          var t = it.transform;
          return { s: it.str, x: t[4], y: t[5], w: it.width || 0, size: it.height || Math.hypot(t[2], t[3]) || 10 };
        }) });
        page.cleanup();
      }
    } finally { try { await task.destroy(); } catch (e) { /* già chiuso */ } }
    return window.SociusMappe.pdfLayout(pages);
  }
  /* La pagina di un PDF indicizzato in cui cade una posizione del testo: { n, label } oppure null. */
  function pageAt(doc, pos) {
    if (!doc || !doc.pages || !doc.pages.length) return null;
    var hit = null;
    for (var i = 0; i < doc.pages.length; i++) { if (doc.pages[i].pos <= pos) hit = doc.pages[i]; else break; }
    return hit ? { n: hit.n, label: hit.label || String(hit.n) } : null;
  }

  // ------------------------------------------------------------------ fonti
  function askSource(handle, guessKind) {
    return new Promise(function (res) {
      var dlg = $('dlg');
      $('dlg-folder').textContent = 'Cartella: ' + handle.name;
      $('dlg-label').value = handle.name;
      $('dlg-kind').value = guessKind;
      dlg.returnValue = '';
      dlg.onclose = function () {
        if (dlg.returnValue !== 'ok') return res(null);
        res({ label: $('dlg-label').value.trim() || handle.name, kind: $('dlg-kind').value });
      };
      dlg.showModal();
    });
  }

  async function addSource() {
    var handle;
    try { handle = await window.showDirectoryPicker({ mode: 'read' }); }
    catch (e) { return; }
    for (var i = 0; i < state.sources.length; i++) {
      try { if (await state.sources[i].handle.isSameEntry(handle)) { alertMsg('Questa cartella è già tra le fonti («' + state.sources[i].label + '»).'); return; } }
      catch (e) { /* confronto non riuscito: si prosegue */ }
    }
    var guess = 'opera';
    try { await handle.getDirectoryHandle('.obsidian'); guess = 'note'; } catch (e) { /* non è un vault */ }
    var info = await askSource(handle, guess);
    if (!info) return;
    var src = { id: 's' + Date.now().toString(36), label: info.label, kind: info.kind, folder: handle.name, handle: handle, stats: null };
    await put('sources', src);
    state.sources.push(src);
    state.perm[src.id] = 'granted';
    renderSources(); fillSourceFilter();
    reindexAll(false);
  }

  function alertMsg(t) { var p = $('progress'); p.hidden = false; p.textContent = t; }

  async function removeSource(src) {
    if (!window.confirm('Togliere la fonte «' + src.label + '» da Socius? I file sul disco non vengono toccati.')) return;
    var keys = state.docs.filter(function (d) { return d.sourceId === src.id; }).map(function (d) { return d.key; });
    for (var i = 0; i < keys.length; i++) { await del('docs', keys[i]); dropDoc(keys[i]); }
    await del('sources', src.id);
    state.sources.splice(state.sources.indexOf(src), 1);
    delete state.perm[src.id];
    setStatus(); renderSources(); renderBanner(); fillSourceFilter(); doSearch();
  }

  function renderSources() {
    var box = $('sources');
    box.textContent = '';
    if (!state.sources.length) {
      box.appendChild(el('p', 'empty', 'Nessuna fonte. Aggiungi la cartella dei tuoi testi in Word o il vault di Obsidian.'));
      return;
    }
    state.sources.forEach(function (s) {
      var card = el('div', 'card');
      var head = el('div', 'src-head');
      var left = el('div');
      left.appendChild(el('span', 'pill', KIND[s.kind] || s.kind));
      left.appendChild(el('span', 'src-name', s.label));
      head.appendChild(left);
      var tools = el('div', 'src-tools');
      var rm = el('button', 'ghost small', 'Togli');
      rm.onclick = function () { removeSource(s); };
      tools.appendChild(rm);
      head.appendChild(tools);
      card.appendChild(head);

      var n = state.docs.filter(function (d) { return d.sourceId === s.id; }).length;
      var line = 'Cartella «' + s.folder + '» — ' + plural(n, 'documento', 'documenti') + ' nell\'indice';
      if (s.stats && s.stats.when) line += ', controllato il ' + fmtDate(s.stats.when);
      card.appendChild(el('div', 'meta', line));
      if (s.stats && s.stats.ms != null) card.appendChild(el('div', 'meta', 'Ultimo controllo: ' + plural(s.stats.files, 'file guardato', 'file guardati') + ', ' + (s.stats.read ? plural(s.stats.read, 'riletto perché nuovo o cambiato', 'riletti perché nuovi o cambiati') : 'nessuno da rileggere') + (s.stats.removed ? ', ' + plural(s.stats.removed, 'tolto', 'tolti') : '') + ', in ' + (s.stats.ms < 950 ? 'meno di un secondo' : Math.round(s.stats.ms / 1000).toLocaleString('it-IT') + ' s') + '.'));
      if (s.stats && s.stats.scanned) card.appendChild(el('div', 'meta warnt', plural(s.stats.scanned, 'PDF senza testo', 'PDF senza testo') + ' (scansioni): non si possono cercare finché non hanno il riconoscimento dei caratteri.'));
      if (s.stats && s.stats.legacy) card.appendChild(el('div', 'meta warnt', plural(s.stats.legacy, 'file .doc non letto', 'file .doc non letti') + ': vanno salvati come .docx.'));
      if (s.stats && s.stats.errors) card.appendChild(el('div', 'meta warnt', plural(s.stats.errors, 'file o cartella non leggibile', 'file o cartelle non leggibili') + ' (aperti in Word o non scaricati da OneDrive).'));
      if (s.stats && s.stats.failed) card.appendChild(el('div', 'meta ko', 'Ultimo aggiornamento non riuscito: ' + s.stats.failed));
      var st = state.perm[s.id];
      if (st === 'missing') {
        // fonte arrivata da una copia di sicurezza: i testi ci sono, la cartella va indicata di nuovo
        var miss = el('div', 'meta warnt', 'Cartella da ricollegare: i testi dell\'indice ci sono, ma su questo computer Socius non sa ancora dov\'è la cartella. ');
        var rel = el('button', 'small', 'Ricollega la cartella');
        rel.onclick = async function () {
          var h; try { h = await window.showDirectoryPicker({ mode: 'read' }); } catch (e) { return; }
          s.handle = h; s.folder = h.name;
          await put('sources', s);
          state.perm[s.id] = 'granted';
          renderSources(); renderBanner();
          reindexAll(false);
        };
        miss.appendChild(rel); card.appendChild(miss);
      } else card.appendChild(el('div', 'meta ' + (st === 'granted' ? 'ok' : 'warnt'), st === 'granted' ? 'Accesso alla cartella attivo.' : 'Accesso da riconfermare.'));
      box.appendChild(card);
    });
  }

  function fillSourceFilter() {
    var sel = $('fsource');
    var cur = sel.value;
    sel.textContent = '';
    sel.appendChild(new Option('Tutte le fonti', ''));
    state.sources.forEach(function (s) { sel.appendChild(new Option(s.label, s.id)); });
    sel.value = sourceById(cur) ? cur : '';
  }

  // ------------------------------------------------------------------ ricerca
  function markInto(parent, snip) {
    parent.appendChild(document.createTextNode(snip.before));
    parent.appendChild(el('mark', null, snip.match));
    parent.appendChild(document.createTextNode(snip.after));
  }

  function doSearch() {
    if (state.mode === 'rep') return;
    var q = $('q').value;
    var box = $('results');
    box.textContent = '';
    if (!state.docs.length) {
      box.appendChild(el('p', 'empty', state.sources.length ? 'L\'indice è vuoto: apri «Fonti» e aggiorna l\'indice.' : 'Per cominciare apri «Fonti» e aggiungi la cartella dei tuoi testi.'));
      return;
    }
    if (state.qmode === 'senso' && window.SociusSenso) { state.last = null; window.SociusSenso.memoria(q, box, { sourceId: $('fsource').value || null }); return; }
    var out = Core.search(state.docs, q, { sourceId: $('fsource').value || null, sort: $('fsort').value });
    state.last = out;
    if (!out.terms.length) {
      box.appendChild(el('p', 'empty', 'Scrivi un tema, un nome o una formula per ritrovare dove ne hai già scritto. Più parole restringono la ricerca ai testi che le contengono tutte; le virgolette cercano la frase esatta. Accenti e maiuscole non contano.'));
      return;
    }
    var total = out.results.reduce(function (a, r) { return a + r.count; }, 0);
    box.appendChild(el('div', 'summary', out.results.length ? plural(out.results.length, 'documento', 'documenti') + ', ' + plural(total, 'occorrenza', 'occorrenze') : 'Nessun testo contiene tutti i termini cercati.'));

    var shownResults = out.results;
    var years = {};
    out.results.forEach(function (r) { var y = new Date(r.doc.mtime || 0).getFullYear(); (years[y] || (years[y] = { docs: 0, count: 0 })).docs++; years[y].count += r.count; });
    var ys = Object.keys(years).map(Number).sort();
    if (ys.length > 1) {
      if (state.year && !years[state.year]) state.year = null;
      var max = Math.max.apply(null, ys.map(function (y) { return years[y].count; }));
      var tl = el('div', 'timeline');
      for (var y = ys[0]; y <= ys[ys.length - 1]; y++) (function (y) {
        var info = years[y];
        var col = el('button', 'tl-col' + (state.year === y ? ' on' : '') + (info ? '' : ' none'));
        col.title = info ? y + ': ' + plural(info.docs, 'documento', 'documenti') + ', ' + plural(info.count, 'occorrenza', 'occorrenze') : y + ': nessuna occorrenza';
        var bar = el('span', 'tl-bar');
        bar.style.height = (info ? Math.max(3, Math.round(34 * info.count / max)) : 0) + 'px';
        col.appendChild(bar);
        col.appendChild(el('span', 'tl-year', String(y).slice(2)));
        if (info) col.onclick = function () { state.year = (state.year === y ? null : y); state.shown = 60; doSearch(); };
        else col.disabled = true;
        tl.appendChild(col);
      })(y);
      box.appendChild(tl);
      box.appendChild(el('div', 'hint tl-note', (state.year ? 'Solo il ' + state.year + ' — premi di nuovo la colonna per tornare a tutti gli anni. ' : 'Occorrenze per anno: premi una colonna per restringere. ') + 'L\'anno è quello dell\'ultima modifica del file.'));
      if (state.year) shownResults = out.results.filter(function (r) { return new Date(r.doc.mtime || 0).getFullYear() === state.year; });
    } else { state.year = null; }

    shownResults.slice(0, state.shown).forEach(function (r) {
      var d = r.doc;
      var src = sourceById(d.sourceId);
      var card = el('div', 'res');
      if (state.reader && state.reader.doc === d) card.classList.add('open');
      card.appendChild(el('div', 'res-title', d.name));
      var meta = el('div', 'res-meta');
      if (src) meta.appendChild(el('span', 'pill', src.label));
      meta.appendChild(document.createTextNode(fmtDate(d.mtime) + ' · ' + plural(r.count, 'occorrenza', 'occorrenze') + ' · ' + d.path));
      card.appendChild(meta);
      r.snippets.forEach(function (h) {
        var s = el('div', 'snip');
        markInto(s, Core.snippet(d.text, h.pos, h.len));
        s.onclick = function (ev) { ev.stopPropagation(); openReader(d, out.terms, h.pos); card.classList.add('open'); };
        card.appendChild(s);
      });
      card.onclick = function () { openReader(d, out.terms, r.hits[0].pos); card.classList.add('open'); };
      box.appendChild(card);
    });
    if (shownResults.length > state.shown) {
      var more = el('button', 'ghost', 'Mostra altri risultati');
      more.onclick = function () { state.shown += 60; doSearch(); };
      box.appendChild(more);
    }
  }

  // ------------------------------------------------------------------ ripetizioni
  function repMessage(text) {
    var box = $('results');
    box.textContent = '';
    box.appendChild(el('p', 'empty', text));
  }

  var qTimer = null;   // la ricerca parte poco dopo l'ultima lettera: un controllo delle ripetizioni avviato nel frattempo la annulla
  function runRepeats() {
    clearTimeout(qTimer);
    var text = $('rep-text').value;
    state.mode = 'rep';
    closeReader();
    if (!state.docs.length) { repMessage('L\'indice è vuoto: aggiungi prima le fonti.'); return; }
    if ((text.match(/\S+/g) || []).length < 8) { repMessage('Incolla o carica un testo di almeno qualche riga.'); return; }
    repMessage(state.shingle ? 'Confronto in corso…' : 'Preparazione dell\'indice dei testi (solo la prima volta dopo un aggiornamento)…');
    $('rep-run').disabled = true;
    if (Lav && Lav.ok) {
      var docs = state.docs.slice();
      Lav.setCorpus('docs', state.rev, function () { return docs.map(function (d) { return d.text; }); })
        .then(function () { return Lav.run('repeats', { name: 'docs', text: text }, function (p) { repMessage('Confronto in corso… ' + Math.round(p * 100) + '%'); }); })
        .then(function (res) {
          res.groups.forEach(function (g) { g.doc = docs[g.doc]; });
          $('rep-run').disabled = false;
          renderRepeats(res);
        }, function () { Lav.disable(); $('rep-run').disabled = false; runRepeats(); });
      return;
    }
    setTimeout(function () {
      try {
        if (!state.shingle || state.shingle.docs !== state.docs) state.shingle = Core.buildShingleIndex(state.docs);
        var sc = Core.repeatScanner(text, state.docs, { index: state.shingle });
        (function loop() {
          sc.step(3000);
          if (!sc.done) { repMessage('Confronto in corso… ' + Math.round(sc.progress * 100) + '%'); setTimeout(loop, 0); return; }
          $('rep-run').disabled = false;
          renderRepeats(sc.results());
        })();
      } catch (e) { $('rep-run').disabled = false; repMessage('Controllo non riuscito: ' + errText(e)); }
    }, 30);
  }

  function renderRepeats(res) {
    var box = $('results');
    box.textContent = '';
    if (!res.groups.length) {
      box.appendChild(el('div', 'summary', 'Nessun passo di almeno 8 parole consecutive coincide con i testi indicizzati (' + plural(res.totalWords, 'parola controllata', 'parole controllate') + ').'));
      return;
    }
    var pct = Math.round(100 * res.coveredWords / Math.max(1, res.totalWords));
    box.appendChild(el('div', 'summary', plural(res.coveredWords, 'parola', 'parole') + ' su ' + res.totalWords.toLocaleString('it-IT') + ' (' + pct + '%) coincidono con passi già presenti in ' + plural(res.groups.length, 'documento', 'documenti') + '. Sono contati i passi di almeno 8 parole consecutive, citazioni comprese.'));
    res.groups.slice(0, 80).forEach(function (g) {
      var d = g.doc;
      var src = sourceById(d.sourceId);
      var card = el('div', 'res');
      card.appendChild(el('div', 'res-title', d.name));
      var meta = el('div', 'res-meta');
      if (src) meta.appendChild(el('span', 'pill', src.label));
      meta.appendChild(document.createTextNode(fmtDate(d.mtime) + ' · ' + plural(g.words, 'parola', 'parole') + ' in comune in ' + plural(g.runs.length, 'passo', 'passi') + ' · ' + d.path));
      card.appendChild(meta);
      if (g.words / Math.max(1, res.totalWords) > 0.8) card.appendChild(el('div', 'meta warnt', 'Coincide quasi per intero: è probabilmente lo stesso testo, già tra le fonti.'));
      var open = function (run) {
        var ranges = [];
        g.runs.forEach(function (r) { var sp = Core.wordSpan(d.text, r.docWord, r.docWord + r.len - 1); if (sp) { ranges.push(sp); r.span = sp; } });
        var target = (run && run.span) ? run.span.pos : (ranges[0] ? ranges[0].pos : 0);
        openReader(d, [], target, ranges);
      };
      g.runs.slice(0, 5).forEach(function (r) {
        var s = el('div', 'snip');
        s.appendChild(el('mark', null, r.text.length > 320 ? r.text.slice(0, 320) + '…' : r.text));
        s.appendChild(el('span', 'meta', '  ' + plural(r.len, 'parola', 'parole')));
        s.onclick = function (ev) { ev.stopPropagation(); open(r); };
        card.appendChild(s);
      });
      if (g.runs.length > 5) card.appendChild(el('div', 'meta', 'e altri ' + (g.runs.length - 5) + ' passi: apri il documento per vederli tutti.'));
      card.onclick = function () { open(null); };
      box.appendChild(card);
    });
  }

  async function loadRepFile(file) {
    var m = /\.([a-z0-9]+)$/i.exec(file.name);
    var ext = m ? m[1].toLowerCase() : '';
    if (!READ[ext]) { repMessage('Formato non letto: usa un file .docx, .pdf, .md o .txt.'); return; }
    try { $('rep-text').value = await readFile(file, ext); }
    catch (e) { repMessage('File non leggibile: ' + errText(e)); }
  }

  // ------------------------------------------------------------------ lettura: il testo a margine e le schede libere
  /* Un pannello di lettura può stare agganciato al margine destro (uno solo) oppure
     libero sulla scrivania come scheda trascinabile (quante se ne vogliono). */
  var docked = null;
  var floatZ = 30, floatN = 0;
  var IDS = { root: 'reader', title: 'rtitle', meta: 'rmeta', body: 'rbody', pos: 'rpos', prev: 'rprev', next: 'rnext', close: 'rclose' };

  function setIds(P, on) { Object.keys(IDS).forEach(function (k) { if (on) P[k].id = IDS[k]; else P[k].removeAttribute('id'); }); }

  var readerActions = [];   // pulsanti aggiunti al lettore da altri moduli: { label, title, run(doc, brano) }

  /* Il brano scelto con il mouse nel lettore, come posizione nel testo del documento. */
  function selectedRange(P) {
    var sel = window.getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed) return null;
    var r = sel.getRangeAt(0);
    if (!P.body.contains(r.startContainer) || !P.body.contains(r.endContainer)) return null;
    function abs(node, offset) {
      var p = node.nodeType === 1 ? node.closest('p') : node.parentNode.closest('p');
      if (!p || p.dataset.start === undefined) return null;
      var m = document.createRange();
      m.setStart(p, 0); m.setEnd(node, offset);
      return Number(p.dataset.start) + m.toString().length;
    }
    var a = abs(r.startContainer, r.startOffset), b = abs(r.endContainer, r.endOffset);
    if (a === null || b === null || b <= a) return null;
    return { pos: a, len: b - a, text: P.doc.text.slice(a, b) };
  }

  var panels = [];
  /* Il brano scelto in uno qualsiasi dei testi aperti: { doc, pos, len, text }, oppure null. */
  function readerSelection() {
    for (var i = 0; i < panels.length; i++) {
      if (!panels[i].doc || !document.contains(panels[i].body)) continue;
      var r = selectedRange(panels[i]);
      if (r) { r.doc = panels[i].doc; return r; }
    }
    return null;
  }

  function makePanel() {
    var P = { doc: null, marks: [], idx: 0, floating: false, frame: null };
    panels.push(P);
    P.root = el('article', 'reader');
    P.head = el('div', 'reader-head');
    var info = el('div');
    P.title = el('h2');
    P.meta = el('div', 'meta');
    info.appendChild(P.title); info.appendChild(P.meta);
    var tools = el('div', 'reader-tools');
    P.prev = el('button', 'ghost', '‹'); P.prev.title = 'Occorrenza precedente';
    P.pos = el('span', 'meta');
    P.next = el('button', 'ghost', '›'); P.next.title = 'Occorrenza successiva';
    P.pin = el('button', 'ghost', 'Sgancia'); P.pin.title = 'Stacca il testo in una scheda libera, da spostare e affiancare ad altre';
    P.close = el('button', 'ghost', 'Chiudi');
    var extra = readerActions.map(function (a) {
      var b = el('button', 'ghost', a.label);
      b.title = a.title || '';
      b.onclick = function () {
        if (!P.doc) return;
        var said = a.run(P.doc, selectedRange(P));
        if (said) { b.textContent = said; setTimeout(function () { b.textContent = a.label; }, 1600); }
      };
      return b;
    });
    [P.prev, P.pos, P.next].concat(extra, [P.pin, P.close]).forEach(function (n) { tools.appendChild(n); });
    P.head.appendChild(info); P.head.appendChild(tools);
    P.body = el('div', 'reader-body');
    P.root.appendChild(P.head); P.root.appendChild(P.body);
    P.prev.onclick = function () { goTo(P, P.idx - 1); };
    P.next.onclick = function () { goTo(P, P.idx + 1); };
    P.close.onclick = function () { closePanel(P); };
    P.pin.onclick = function () { if (P.floating) dockPanel(P); else floatPanel(P); };
    return P;
  }

  function fillPanel(P, doc, terms, target, ranges) {
    var found = ranges ? { hits: ranges.slice().sort(function (a, b) { return a.pos - b.pos; }) } : Core.searchDoc(doc.norm, terms);
    var hits = [];
    var lastEnd = -1;
    (found ? found.hits : []).forEach(function (h) { if (h.pos >= lastEnd) { hits.push({ pos: h.pos, len: h.len }); lastEnd = h.pos + h.len; } });

    P.body.textContent = '';
    var marks = [];
    var text = doc.text;
    var hi = 0, start = 0, best = 0, bestDist = Infinity;
    var frag = document.createDocumentFragment();
    while (start <= text.length) {
      var end = text.indexOf('\n', start);
      if (end === -1) end = text.length;
      if (end > start) {
        var p = document.createElement('p');
        p.dataset.start = start;
        var cur = start;
        while (hi < hits.length && hits[hi].pos < end) {
          var h = hits[hi];
          var hEnd = Math.min(h.pos + h.len, end);
          var hStart = Math.max(h.pos, cur);
          if (hStart > cur) p.appendChild(document.createTextNode(text.slice(cur, hStart)));
          var mk = el('mark', null, text.slice(hStart, hEnd));
          var dist = Math.abs(h.pos - target);
          if (dist < bestDist) { bestDist = dist; best = marks.length; }
          marks.push(mk);
          p.appendChild(mk);
          cur = hEnd;
          if (h.pos + h.len > end + 1) { hits[hi] = { pos: end + 1, len: h.pos + h.len - (end + 1) }; break; }
          hi++;
        }
        if (cur < end) p.appendChild(document.createTextNode(text.slice(cur, end)));
        frag.appendChild(p);
      }
      start = end + 1;
    }
    P.body.appendChild(frag);

    var src = sourceById(doc.sourceId);
    P.title.textContent = doc.name;
    P.meta.textContent = (src ? src.label + ', ' : '') + doc.path + ', modificato il ' + fmtDate(doc.mtime);
    P.doc = doc; P.marks = marks; P.idx = best;
    var many = marks.length > 1;
    P.prev.hidden = P.next.hidden = !many;
    P.pos.hidden = !marks.length;
    if (!marks.length) P.body.scrollTop = 0;
    goTo(P, best, true);
  }

  function goTo(P, i, instant) {
    if (!P.marks.length) { P.pos.textContent = ''; return; }
    if (P.marks[P.idx]) P.marks[P.idx].classList.remove('on');
    P.idx = (i + P.marks.length) % P.marks.length;
    var m = P.marks[P.idx];
    m.classList.add('on');
    m.scrollIntoView({ block: 'center', behavior: instant ? 'auto' : 'smooth' });
    P.pos.textContent = (P.idx + 1) + ' di ' + P.marks.length;
  }

  function mountDock(P) {
    var slot = $('dock-slot');
    slot.textContent = '';
    slot.appendChild(P.root);
    setIds(P, true);
    docked = P;
    state.reader = P;
    $('dock').hidden = false;
  }

  /* Apre un documento nel margine. Se il margine è occupato, ne prende il posto:
     per tenere aperto il testo precedente basta sganciarlo prima. */
  function openReader(doc, terms, target, ranges) {
    if (!docked) mountDock(makePanel());
    fillPanel(docked, doc, terms || [], target || 0, ranges);
    $('dock').hidden = false;
    state.reader = docked;
    Array.prototype.forEach.call(document.querySelectorAll('.res.open'), function (n) { n.classList.remove('open'); });
  }

  function closePanel(P) {
    var at = panels.indexOf(P); if (at !== -1) panels.splice(at, 1);
    if (P.floating) { P.frame.remove(); return; }
    $('dock').hidden = true;
    $('dock-slot').textContent = '';
    docked = null;
    state.reader = null;
    Array.prototype.forEach.call(document.querySelectorAll('.res.open'), function (n) { n.classList.remove('open'); });
  }
  function closeReader() { if (docked) closePanel(docked); }

  function floatPanel(P) {
    var scroll = P.body.scrollTop;
    setIds(P, false);
    docked = null; state.reader = null;
    $('dock').hidden = true;
    var frame = el('div', 'float');
    var w = Math.min(560, window.innerWidth - 40), h = Math.min(640, Math.round(window.innerHeight * 0.72));
    var step = (floatN++ % 6) * 28;
    frame.style.width = w + 'px';
    frame.style.height = h + 'px';
    frame.style.left = Math.max(12, Math.min(window.innerWidth - w - 12, Math.round(window.innerWidth * 0.32) + step)) + 'px';
    frame.style.top = Math.max(12, Math.min(window.innerHeight - h - 12, 64 + step)) + 'px';
    frame.style.zIndex = ++floatZ;
    frame.appendChild(P.root);
    $('floats').appendChild(frame);
    P.floating = true; P.frame = frame;
    P.pin.textContent = 'Aggancia'; P.pin.title = 'Riporta il testo nel margine';
    P.body.scrollTop = scroll;
    frame.addEventListener('pointerdown', function () { frame.style.zIndex = ++floatZ; });
    P.head.addEventListener('pointerdown', function (ev) {
      if (!P.floating || ev.target.closest('button')) return;
      var r = frame.getBoundingClientRect(), dx = ev.clientX - r.left, dy = ev.clientY - r.top;
      frame.classList.add('dragging');
      P.head.setPointerCapture(ev.pointerId);
      function move(e) {
        frame.style.left = Math.max(80 - r.width, Math.min(window.innerWidth - 80, e.clientX - dx)) + 'px';
        frame.style.top = Math.max(0, Math.min(window.innerHeight - 44, e.clientY - dy)) + 'px';
      }
      function up() { frame.classList.remove('dragging'); P.head.removeEventListener('pointermove', move); P.head.removeEventListener('pointerup', up); P.head.removeEventListener('pointercancel', up); }
      P.head.addEventListener('pointermove', move);
      P.head.addEventListener('pointerup', up);
      P.head.addEventListener('pointercancel', up);
    });
  }

  function dockPanel(P) {
    var scroll = P.body.scrollTop;
    var frame = P.frame;
    P.floating = false; P.frame = null;
    P.pin.textContent = 'Sgancia'; P.pin.title = 'Stacca il testo in una scheda libera, da spostare e affiancare ad altre';
    mountDock(P);
    frame.remove();
    P.body.scrollTop = scroll;
  }

  // ------------------------------------------------------------------ avvio
  var onShow = {};
  var VIEWS = ['oggi', 'progetti', 'memoria', 'zibaldone', 'contraddittore', 'schedario', 'mappe', 'officina', 'cruscotto', 'fonti', 'modello', 'guida'];
  /* La scrivania mostra una sezione, oppure due affiancate: `a` a sinistra, `b` a destra; `focus` è quella in cui si sta lavorando. */
  var layout = { a: 'memoria', b: null, focus: 'a', ratio: 0.5 };
  var onLayout = [];

  function applyLayout() {
    var main = document.querySelector('main');
    var split = !!layout.b;
    VIEWS.forEach(function (v) {
      var n = $('view-' + v);
      n.hidden = !(v === layout.a || v === layout.b);
      n.classList.toggle('pane-b', split && v === layout.b);
      n.classList.toggle('pane-focus', split && v === layout[layout.focus]);
      n.style.flexGrow = split ? String(Math.round((v === layout.b ? 1 - layout.ratio : layout.ratio) * 1000)) : '';
    });
    main.classList.toggle('split', split);
    $('split-grip').hidden = !split;
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) {
      t.classList.toggle('active', t.dataset.view === layout[layout.focus]);
      t.classList.toggle('beside', split && t.dataset.view === layout[layout.focus === 'a' ? 'b' : 'a']);
    });
    onLayout.forEach(function (fn) { try { fn(layout); } catch (e) { /* un ascoltatore in errore non ferma gli altri */ } });
  }

  /* Mostra una sezione. `pane`: 'a', 'b', 'other' (quella in cui non si sta lavorando, se sono due), oppure nulla: quella in uso. */
  function showView(name, pane) {
    if (VIEWS.indexOf(name) === -1) return;
    var p = layout.focus;
    if (!layout.b) p = pane === 'b' ? 'b' : 'a';
    else if (pane === 'a' || pane === 'b') p = pane;
    else if (pane === 'other') p = layout.focus === 'a' ? 'b' : 'a';
    var other = p === 'a' ? 'b' : 'a';
    if (layout[other] === name) {
      if (!layout.b && p === 'b') return;            // è già la sola sezione aperta
      p = other;                                     // è già aperta di fianco: ci si sposta lì
    } else layout[p] = name;
    layout.focus = p;
    applyLayout();
    if (onShow[name]) onShow[name]();
    var n = $('view-' + name);
    if (layout.b) n.scrollTop = 0; else { var m = document.querySelector('main'); if (m) m.scrollTop = 0; }
    if (name === 'memoria' && !layout.b) $('q').focus();
  }
  function closeSplit(keep) {
    if (!layout.b) return;
    var stay = keep === 'a' || keep === 'b' ? layout[keep] : layout[layout.focus];
    layout.a = stay; layout.b = null; layout.focus = 'a';
    applyLayout();
  }
  function setLayout(a, b, ratio) {
    if (VIEWS.indexOf(a) === -1) return;
    layout.a = a; layout.b = (b && b !== a && VIEWS.indexOf(b) !== -1) ? b : null; layout.focus = 'a';
    if (ratio > 0.2 && ratio < 0.8) layout.ratio = ratio;
    applyLayout();
    if (onShow[a]) onShow[a]();
    if (layout.b && onShow[layout.b]) onShow[layout.b]();
  }

  async function boot() {
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) {
      t.onclick = function (ev) {
        var v = t.dataset.view;
        if (ev.altKey || (ev.target.closest && ev.target.closest('.tab-split'))) { if (layout.b && layout.b === v && layout.focus === 'a') closeSplit('a'); else showView(v, 'b'); }
        else showView(v);
      };
      var s = el('span', 'tab-split'); s.title = 'Apri di fianco (Alt + clic)'; s.setAttribute('aria-hidden', 'true');
      t.appendChild(s);
    });
    // la sezione in cui si clicca o si scrive diventa quella in uso
    document.querySelector('main').addEventListener('pointerdown', function (ev) {
      if (!layout.b) return;
      var sec = ev.target.closest && ev.target.closest('.view');
      if (!sec) return;
      var name = sec.id.replace('view-', '');
      var p = name === layout.b ? 'b' : 'a';
      if (p !== layout.focus) { layout.focus = p; applyLayout(); }
    }, true);
    var grip = $('split-grip');
    grip.addEventListener('pointerdown', function (ev) {
      if (ev.target.closest('button')) return;
      grip.setPointerCapture(ev.pointerId);
      var box = document.querySelector('main').getBoundingClientRect();
      function move(e) { layout.ratio = Math.max(0.25, Math.min(0.75, (e.clientX - box.left) / box.width)); applyLayout(); }
      function up() { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); }
      grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
    });
    $('split-close').onclick = function () { closeSplit(); };
    $('q').addEventListener('input', function () { clearTimeout(qTimer); qTimer = setTimeout(function () { state.shown = 60; state.year = null; state.mode = 'search'; doSearch(); }, state.qmode === 'senso' ? 480 : 160); });
    try { if (localStorage.getItem('socius.qmode') === 'senso') state.qmode = 'senso'; } catch (e) { /* si cerca per parole */ }
    var setMode = function (m) {
      state.qmode = m;
      try { localStorage.setItem('socius.qmode', m); } catch (e) { /* non conservato */ }
      Array.prototype.forEach.call($('q-mode').children, function (b) { b.classList.toggle('on', b.dataset.mode === m); });
      $('fsort').hidden = (m === 'senso');
      $('q').placeholder = m === 'senso' ? 'Una domanda, una tesi, un\'idea: con parole tue' : 'Cerca nei tuoi testi: parole, oppure una «frase esatta»';
    };
    Array.prototype.forEach.call($('q-mode').children, function (b) { b.onclick = function () { setMode(b.dataset.mode); state.mode = 'search'; if (!$('rep-panel').hidden) $('rep-panel').hidden = true; doSearch(); $('q').focus(); }; });
    setMode(state.qmode);
    $('rep-open').onclick = function () { $('rep-panel').hidden = !$('rep-panel').hidden; if ($('rep-panel').hidden) { state.mode = 'search'; doSearch(); } else $('rep-text').focus(); };
    $('rep-run').onclick = runRepeats;
    $('rep-file').onchange = function () { if (this.files[0]) loadRepFile(this.files[0]); this.value = ''; };
    $('fsource').onchange = $('fsort').onchange = function () { state.shown = 60; doSearch(); };
    $('add').onclick = addSource;
    $('reindex').onclick = function () { reindexAll(false); };
    $('reindex-all').onclick = function () { if (window.confirm('Rileggere da capo tutti i file di tutte le fonti? Di solito non serve: a ogni avvio Socius rilegge da solo quelli nuovi o cambiati.')) reindexAll(false, true); };
    if (!canPick) { $('unsupported').hidden = false; $('add').disabled = true; $('reindex').disabled = true; $('reindex-all').disabled = true; }

    try {
      state.sources = await getAll('sources');
      var docs = await getAll('docs');
      docs.forEach(function (d) { setDoc(hydrate(d)); });
    } catch (e) {
      $('results').appendChild(el('p', 'empty', 'Archivio del browser non disponibile: ' + errText(e)));
    }
    setStatus(); fillSourceFilter(); renderSources(); doSearch();
    // si apre su Oggi, oppure sulla sezione indicata nell'indirizzo (index.html#fonti): serve a tornare dal punto giusto
    var fromHash = function () { var h = location.hash.slice(1); if (VIEWS.indexOf(h) !== -1) { showView(h); return true; } return false; };
    if (!fromHash()) showView('oggi');
    window.addEventListener('hashchange', fromHash);
    try { window.name = 'socius-main'; } catch (e) { /* serve solo a ritrovare questa finestra dal grafo */ }

    if (canPick) { await checkPerms(); renderSources(); reindexAll(true); }
    if (navigator.storage && navigator.storage.persist) { try { await navigator.storage.persist(); } catch (e) { /* facoltativo */ } }
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      try {
        var hadController = !!navigator.serviceWorker.controller;
        var reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
        // quando una versione nuova prende il controllo, lo si dice: i file già aperti sono ancora quelli vecchi
        navigator.serviceWorker.addEventListener('controllerchange', function () { if (hadController) $('update').hidden = false; });
        reg.update().catch(function () { /* senza rete si resta alla versione presente */ });
      } catch (e) { /* l'app funziona anche senza */ }
    }
  }

  window.Socius = { version: '0.17.0', state: state, kvGet: kvGet, kvSet: kvSet, reindexAll: reindexAll, store: { getAll: getAll, put: put, del: del }, el: el, fmtDate: fmtDate, plural: plural, errText: errText, sourceById: sourceById, canPick: canPick, onShow: onShow, showView: showView, closeSplit: closeSplit, setLayout: setLayout, layout: layout, onLayout: onLayout, views: VIEWS, readerSelection: readerSelection, pdfRead: pdfRead, pageAt: pageAt, kvKeys: function () { return run('kv', 'readonly', function (o) { return o.getAllKeys(); }); }, checkPerms: checkPerms, renderSources: renderSources, kinds: KIND, openReader: openReader, closeReader: closeReader, detachReader: function () { if (docked) floatPanel(docked); }, onIndex: onIndex, readerActions: readerActions };
  boot();
})();
