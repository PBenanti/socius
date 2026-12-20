/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — dati per il grafo. La finestra del grafo non legge nulla da sé: chiede qui, nella finestra principale,
   nodi e legami della vista scelta, e qui chiede di aprire un testo o di spiegare un legame. */
(function () {
  'use strict';

  var S = window.Socius, Core = window.SociusCore, V = window.SociusVault;
  if (!S || typeof BroadcastChannel === 'undefined') return;
  var chan = new BroadcastChannel('socius-grafo');
  var memo = null;       // { sig, result, docs } — legami tra i testi, calcolati una volta per indice
  var running = null;

  function post(m) { try { chan.postMessage(m); } catch (e) { /* finestra del grafo chiusa */ } }
  function yearOf(ms) { return ms ? new Date(ms).getFullYear() : null; }
  function ownDocs() { return S.state.docs.filter(function (d) { return d.path.indexOf('Socius/') !== 0; }); }
  function signature(docs) { return docs.length + ':' + docs.reduce(function (a, d) { return a + (d.mtime || 0) % 100000 + (d.size || 0); }, 0); }

  function docNode(d) {
    var src = S.sourceById(d.sourceId);
    var kind = src ? (src.kind === 'note' ? 'nota' : src.kind) : 'altro';
    return { id: 'doc:' + d.key, label: d.name, kind: kind, sub: (src ? src.label + ', ' : '') + S.fmtDate(d.mtime), year: yearOf(d.mtime), size: Math.max(1, Math.log10(Math.max(10, (d.text || '').length)) - 1.5), open: true };
  }
  function findDocByName(name) {
    var n = Core.normalize(name.trim());
    var hit = null;
    S.state.docs.forEach(function (d) { if (!hit && d.nameNorm === n) hit = d; });
    return hit;
  }

  // ------------------------------------------------------------------ Memoria dell'opera
  function memoria(reqId) {
    return new Promise(function (resolve) {
      var docs = ownDocs();
      if (!docs.length) return resolve({ error: 'Nessun testo indicizzato: aggiungi le fonti in Socius.' });
      var sig = signature(docs);
      function build(result, list) {
        var nodes = [], links = [], used = {};
        result.passLinks.forEach(function (l) {
          used[l.a] = used[l.b] = 1;
          links.push({ source: 'doc:' + list[l.a].key, target: 'doc:' + list[l.b].key, kind: 'passi', certain: true, strength: 1, weight: l.words, why: 'Circa ' + l.words + ' parole in passi comuni' });
        });
        result.termLinks.forEach(function (l) {
          used[l.a] = used[l.b] = 1;
          links.push({ source: 'doc:' + list[l.a].key, target: 'doc:' + list[l.b].key, kind: 'termini', certain: false, strength: Math.min(1, (l.n - 2) / 10), weight: l.n, shared: l.shared, why: l.n + ' termini caratteristici in comune' });
        });
        var alone = 0;
        list.forEach(function (d, i) {
          if (!used[i]) { alone++; return; }
          var n = docNode(d);
          n.terms = result.keywords[i];
          nodes.push(n);
        });
        resolve({ nodes: nodes, links: links, note: alone ? S.plural(alone, 'testo senza legami non è mostrato', 'testi senza legami non sono mostrati') + '.' : '' });
      }
      if (memo && memo.sig === sig) return build(memo.result, memo.docs);
      running = reqId;
      var L = window.SociusLavoro;
      if (L && L.ok) {
        post({ t: 'progress', text: 'Lettura dei testi…' });
        L.setCorpus('grafo', sig, function () { return docs.map(function (d) { return d.text; }); })
          .then(function () { return L.run('graph', { name: 'grafo' }, function (p) { if (running === reqId) post({ t: 'progress', text: p < 0.9 ? 'Lettura dei testi: ' + Math.round(p * 100) + '%' : 'Composizione del grafo…' }); }); })
          .then(function (result) {
            memo = { sig: sig, result: result, docs: docs };
            if (running !== reqId) return resolve({ cancelled: true });
            build(result, docs);
          }, function () { L.disable(); inPage(); });
        return;
      }
      inPage();
      function inPage() {
      var job = Core.graphJob(docs);
      (function loop() {
        if (running !== reqId) return resolve({ cancelled: true });
        job.step(40);
        post({ t: 'progress', text: job.done ? 'Composizione del grafo…' : 'Lettura dei testi: ' + Math.round(job.progress * 100) + '%' });
        if (!job.done) return setTimeout(loop, 0);
        memo = { sig: sig, result: job.result, docs: docs };
        build(job.result, docs);
      })();
      }
    });
  }

  // ------------------------------------------------------------------ Zibaldone
  async function zibaldone() {
    await V.load();
    if (!V.ready) return { error: 'Il vault non è accessibile: apri lo Zibaldone in Socius e conferma l\'accesso.' };
    var notes;
    try { notes = await V.listNotes(await V.dir('zibaldone', true)); }
    catch (e) { return { error: 'Cartella Socius/zibaldone non leggibile: ' + S.errText(e) }; }
    if (!notes.length) return { error: 'Lo Zibaldone è ancora vuoto.' };
    var nodes = [], links = [], seen = {};
    function target(name) {
      var d = findDocByName(name);
      var id = d ? 'doc:' + d.key : 'manca:' + Core.normalize(name);
      if (!seen[id]) { seen[id] = 1; nodes.push(d ? docNode(d) : { id: id, label: name, kind: 'mancante', sub: 'Testo non presente tra le fonti indicizzate', size: 1 }); }
      return id;
    }
    notes.forEach(function (n) {
      var f = V.front(n.text);
      var m = /^(\d{4})-\d{2}-\d{2} \d{4} (.*)\.md$/i.exec(n.name);
      var id = 'zib:' + n.name;
      var body = f.body.split(/\n## Collegamenti\s*\n/)[0].trim();
      nodes.push({ id: id, label: m ? m[2] : n.name.replace(/\.md$/i, ''), kind: 'riflessione', sub: 'Riflessione del ' + S.fmtDate(n.mtime), year: m ? Number(m[1]) : yearOf(n.mtime), size: 1.6, text: body.slice(0, 420), goto: 'zibaldone' });
      var done = {};
      var re = /\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]|^- Opera: «([^»]+)»/gm, k;
      while ((k = re.exec(f.body)) !== null) {
        var name = (k[1] || k[2]).trim();
        var tid = target(name);
        if (done[tid] || tid === id) continue;
        done[tid] = 1;
        links.push({ source: id, target: tid, kind: 'collegamento', certain: true, strength: 1, weight: 1, why: 'Collegamento confermato nello Zibaldone' });
      }
    });
    return { nodes: nodes, links: links, note: '' };
  }

  // ------------------------------------------------------------------ Schedario
  async function schedario() {
    var lib = await S.kvGet('zotero');
    if (!lib) return { error: 'Zotero non è collegato: collegalo dallo Schedario di Socius.' };
    var cit = (await S.kvGet('citazioni')) || {};
    var count = {}, cited = {};
    lib.extracts.forEach(function (e) { if (e.work) count[e.work] = (count[e.work] || 0) + 1; });
    Object.keys(cit).forEach(function (k) { Object.keys(cit[k].works || {}).forEach(function (w) { cited[w] = 1; }); });
    var works = Object.keys(lib.works).map(function (k) { return lib.works[k]; }).filter(function (w) { return w.type !== 'attachment'; });
    var note = '';
    if (works.length > 1200) {
      var all = works.length;
      works = works.filter(function (w) { return count[w.key] || cited[w.key]; });
      note = 'La biblioteca ha ' + all + ' opere: sono mostrate le ' + works.length + ' con estratti o citate nei manoscritti controllati.';
    }
    var nodes = [], links = [], seen = {};
    function add(n) { if (!seen[n.id]) { seen[n.id] = 1; nodes.push(n); } return n.id; }
    works.forEach(function (w) {
      var id = add({ id: 'work:' + w.key, label: w.title, kind: 'libro', sub: (w.creators ? w.creators : 'Senza autore') + (w.year ? ', ' + w.year : '') + (count[w.key] ? ' — ' + S.plural(count[w.key], 'estratto', 'estratti') : ''), year: w.year ? Number(w.year) : null, size: 1.2 + Math.min(2, Math.sqrt(count[w.key] || 0) / 2), goto: 'schedario' });
      (w.creators || '').replace(/ et al\.$/, '').split(', ').filter(Boolean).forEach(function (a) {
        links.push({ source: add({ id: 'aut:' + Core.normalize(a), label: a, kind: 'autore', sub: 'Autore', size: 1.4 }), target: id, kind: 'autore', certain: true, strength: 1, weight: 1, why: 'Autore dell\'opera' });
      });
      (w.collections || []).forEach(function (c) {
        if (!lib.collections[c]) return;
        links.push({ source: add({ id: 'coll:' + c, label: lib.collections[c].name, kind: 'collezione', sub: 'Collezione di Zotero', size: 2 }), target: id, kind: 'collezione', certain: true, strength: 1, weight: 1, why: 'L\'opera è nella collezione' });
      });
    });
    Object.keys(lib.collections).forEach(function (c) {
      var p = lib.collections[c].parent;
      if (p && seen['coll:' + c] && lib.collections[p]) links.push({ source: add({ id: 'coll:' + p, label: lib.collections[p].name, kind: 'collezione', sub: 'Collezione di Zotero', size: 2 }), target: 'coll:' + c, kind: 'collezione', certain: true, strength: 1, weight: 1, why: 'Sottocollezione' });
    });
    Object.keys(cit).forEach(function (key) {
      var d = S.state.byKey.get(key);
      var c = cit[key];
      var wk = Object.keys(c.works || {}).filter(function (w) { return seen['work:' + w]; });
      if (!wk.length) return;
      var n = d ? docNode(d) : { id: 'doc:' + key, label: c.name, size: 2 };
      n.kind = 'manoscritto';
      n.sub = 'Manoscritto controllato il ' + S.fmtDate(c.when) + ': ' + c.found + ' citazioni con riscontro su ' + c.total;
      add(n);
      wk.forEach(function (w) { links.push({ source: n.id, target: 'work:' + w, kind: 'citazione', certain: true, strength: 1, weight: c.works[w], why: S.plural(c.works[w], 'citazione con riscontro', 'citazioni con riscontro') + ' negli estratti di quest\'opera' }); });
    });
    if (!Object.keys(cit).length) note = (note ? note + ' ' : '') + 'Per vedere i manoscritti legati alle opere, controlla le loro citazioni nello Schedario.';
    return { nodes: nodes, links: links, note: note };
  }

  // ------------------------------------------------------------------ Officina
  async function officina() {
    var O = window.SociusOfficina;
    await V.load();
    if (!V.ready || !O) return { error: 'Il vault non è accessibile: apri l\'Officina in Socius e conferma l\'accesso.' };
    var notes;
    try { notes = await V.listNotes(await V.dir('pezzi', true)); }
    catch (e) { return { error: 'Cartella Socius/pezzi non leggibile: ' + S.errText(e) }; }
    notes = notes.filter(function (n) { return /\.md$/i.test(n.name); });
    if (!notes.length) return { error: 'L\'Officina è ancora vuota.' };
    var nodes = [], links = [], seen = {};
    notes.forEach(function (n) {
      var p = O.parse(n.name, n.text);
      var id = 'pezzo:' + n.name;
      var miss = O.STAGES.filter(function (s) { return p.stages[s.key] === 'da fare' || p.stages[s.key] === 'in corso'; }).map(function (s) { return s.label; });
      nodes.push({ id: id, label: p.title, kind: 'pezzo', sub: (miss.length ? 'Manca: ' + miss.join(', ') : 'Filiera completa') + (p.due ? ' — scadenza ' + p.due : ''), year: p.created ? Number(p.created.slice(0, 4)) : yearOf(n.mtime), size: 2.6, goto: 'officina' });
      var prev = id;
      O.STAGES.forEach(function (s) {
        var st = p.stages[s.key];
        if (st === 'non previsto') return;
        var sid = 'tappa:' + n.name + ':' + s.key;
        nodes.push({ id: sid, label: s.label, kind: 'tappa-' + st.replace(' ', '-'), sub: p.title + ': ' + s.label + ', ' + st, size: 1.1, goto: 'officina' });
        links.push({ source: prev, target: sid, kind: 'tappa', certain: true, strength: 1, weight: 1, why: 'Tappa successiva della filiera' });
        prev = sid;
      });
      O.versions(p).forEach(function (d) {
        var did = 'doc:' + d.key;
        if (!seen[did]) { seen[did] = 1; nodes.push(docNode(d)); }
        links.push({ source: id, target: did, kind: 'versione', certain: true, strength: 1, weight: 1, why: 'File che porta il titolo del pezzo' });
      });
    });
    return { nodes: nodes, links: links, note: '' };
  }

  // ------------------------------------------------------------------ tutto insieme
  async function tutto(reqId) {
    var parts = [await memoria(reqId), await zibaldone(), await schedario(), await officina()];
    var names = ['Memoria dell\'opera', 'Zibaldone', 'Schedario', 'Officina'];
    var nodes = [], links = [], seen = {}, skipped = [];
    parts.forEach(function (p, i) {
      if (!p || p.error || p.cancelled) { skipped.push(names[i]); return; }
      p.nodes.forEach(function (n) { if (!seen[n.id]) { seen[n.id] = 1; n.from = names[i]; nodes.push(n); } });
      links = links.concat(p.links);
    });
    if (!nodes.length) return { error: 'Non c\'è ancora nulla da mostrare.' };
    return { nodes: nodes, links: links, note: skipped.length ? 'Non inclusi perché non disponibili: ' + skipped.join(', ') + '.' : '' };
  }

  var BUILD = { memoria: memoria, zibaldone: zibaldone, schedario: schedario, officina: officina, tutto: tutto };

  // ------------------------------------------------------------------ spiegazione di un legame per passi comuni
  function sharedPassage(a, b) {
    var sc = Core.repeatScanner(a.text, [b], { n: 5, k: 1 });
    while (!sc.done) sc.step(20000);
    var g = sc.results().groups[0];
    if (!g) return null;
    var best = g.runs.reduce(function (x, y) { return y.len > x.len ? y : x; });
    return { run: best, total: g.words, runs: g.runs.length, a: Core.wordSpan(a.text, best.newStart, best.newStart + best.len - 1), b: Core.wordSpan(b.text, best.docWord, best.docWord + best.len - 1) };
  }
  function docOf(id) { return id.indexOf('doc:') === 0 ? S.state.byKey.get(id.slice(4)) : null; }

  chan.onmessage = function (ev) {
    var m = ev.data || {};
    if (m.t === 'hello') { post({ t: 'ready', version: S.version }); return; }
    if (m.t === 'get') {
      running = m.id;
      var fn = BUILD[m.view];
      if (!fn) return;
      post({ t: 'progress', text: 'Raccolta dei dati…' });
      Promise.resolve(fn(m.id)).then(function (r) {
        if (!r || r.cancelled) return;
        post({ t: 'data', id: m.id, view: m.view, nodes: r.nodes || [], links: r.links || [], note: r.note || '', error: r.error || '' });
      }).catch(function (e) { post({ t: 'data', id: m.id, view: m.view, nodes: [], links: [], error: 'Dati non disponibili: ' + S.errText(e) }); });
      return;
    }
    if (m.t === 'open') {
      var d = docOf(m.node.id);
      if (d) S.openReader(d, [], 0, []);
      else if (m.node.goto) S.showView(m.node.goto);
      try { window.focus(); } catch (e) { /* il sistema può non consentirlo */ }
      return;
    }
    if (m.t === 'map') { if (window.SociusMappeUI) window.SociusMappeUI.fromGraph(m); try { window.focus(); } catch (e) { /* il sistema può non consentirlo */ } return; }
    if (m.t === 'why' || m.t === 'compare') {
      var a = docOf(m.a), b = docOf(m.b);
      if (!a || !b) { post({ t: 'why', key: m.key, text: '' }); return; }
      setTimeout(function () {
        var sp = null;
        try { sp = sharedPassage(a, b); } catch (e) { sp = null; }
        if (m.t === 'why') {
          post({ t: 'why', key: m.key, text: sp && sp.a ? a.text.slice(sp.a.pos, sp.a.pos + sp.a.len).replace(/\s+/g, ' ') : '', words: sp ? sp.total : 0, runs: sp ? sp.runs : 0 });
        } else {
          // i due testi affiancati: il primo in una scheda libera, il secondo nel margine, ciascuno sul passo comune
          S.openReader(a, [], sp && sp.a ? sp.a.pos : 0, sp && sp.a ? [sp.a] : []);
          S.detachReader();
          S.openReader(b, [], sp && sp.b ? sp.b.pos : 0, sp && sp.b ? [sp.b] : []);
          try { window.focus(); } catch (e) { /* il sistema può non consentirlo */ }
        }
      }, 10);
    }
  };

  S.onIndex.push(function () { post({ t: 'stale' }); });

  var graphWin = null;
  function openGraph() {
    if (graphWin && !graphWin.closed) { try { graphWin.focus(); return; } catch (e) { /* si riapre */ } }
    graphWin = window.open('grafo.html', 'socius-grafo', 'popup,width=1320,height=880');
  }
  var btn = document.getElementById('open-graph');
  if (btn) btn.onclick = openGraph;
  S.openGraph = openGraph;
  post({ t: 'ready', version: S.version });
})();
