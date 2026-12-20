/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — Schedario vivo: biblioteca di Zotero e verifica delle citazioni di un manoscritto.
   Da Zotero si leggono opere, evidenziazioni e note (sola lettura, API web).
   La verifica confronta, parola per parola e in locale, le citazioni del manoscritto con quegli estratti e con le fonti indicizzate. */
(function () {
  'use strict';

  var S = window.Socius, Core = window.SociusCore;
  if (!S || !document.getElementById('view-schedario')) return;
  var $ = function (id) { return document.getElementById(id); };
  var el = S.el;
  var LS = 'socius.zotero';
  var API = 'https://api.zotero.org';

  var lib = null;        // { userID, username, synced, works: {}, extracts: [], collections: {} }
  var cache = null;      // { sig, sources, index }
  var manual = {};       // { chiaveDocumento: { improntaCitazione: 'manuale' | 'non-reperita' } }
  var last = null;       // ultimo controllo: { doc, rows }
  var busy = false;

  var STATUS = {
    'verificata': { label: 'Verificata sul testo', cls: 'st-ok' },
    'manuale': { label: 'Verificata a mano', cls: 'st-ok' },
    'differisce': { label: 'Differisce dalla fonte', cls: 'st-warn' },
    'propria': { label: 'Solo in altri tuoi testi', cls: 'st-warn' },
    'da-verificare': { label: 'Da verificare', cls: 'st-ko' },
    'non-reperita': { label: 'Non reperita', cls: 'st-ko' }
  };

  function getKey() { try { return (JSON.parse(localStorage.getItem(LS) || '{}').key) || ''; } catch (e) { return ''; } }
  function setKey(k) { try { localStorage.setItem(LS, JSON.stringify({ key: k })); } catch (e) { /* archivio non disponibile */ } }
  function msg(id, cls, text) { var m = $(id); m.className = 'progress ' + (cls || ''); m.textContent = text || ''; }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // ------------------------------------------------------------------ Zotero
  async function zget(path, key) {
    for (var attempt = 0; attempt < 4; attempt++) {
      var r = await fetch(API + path, { headers: { 'Zotero-API-Key': key, 'Zotero-API-Version': '3' } });
      if (r.status === 429 || r.status === 503) {
        var wait = Number(r.headers.get('Retry-After') || r.headers.get('Backoff') || 5);
        await sleep(Math.min(60, Math.max(1, wait)) * 1000);
        continue;
      }
      if (r.status === 403) throw new Error('chiave rifiutata o senza permesso di lettura della biblioteca');
      if (!r.ok) throw new Error('Zotero risponde ' + r.status);
      return r;
    }
    throw new Error('Zotero è occupato: riprova tra qualche minuto');
  }

  async function pages(path, key, onPage) {
    var start = 0, total = null;
    while (true) {
      var r = await zget(path + (path.indexOf('?') === -1 ? '?' : '&') + 'limit=100&start=' + start, key);
      if (total === null) total = Number(r.headers.get('Total-Results')) || 0;
      var arr = await r.json();
      onPage(arr, start + arr.length, total);
      if (arr.length < 100) break;
      start += 100;
    }
  }

  function plainText(html) {
    var doc = new DOMParser().parseFromString(html || '', 'text/html');
    return (doc.body.textContent || '').replace(/\u00A0/g, ' ').trim();
  }
  function creatorsOf(data) {
    var names = (data.creators || []).map(function (c) { return c.lastName || c.name || ''; }).filter(Boolean);
    if (names.length > 3) return names.slice(0, 2).join(', ') + ' et al.';
    return names.join(', ');
  }
  function yearOf(data) { var m = /\d{4}/.exec(data.date || ''); return m ? m[0] : ''; }

  async function sync(key) {
    var me = await (await zget('/keys/current', key)).json();
    var uid = me.userID;
    var collections = {};
    await pages('/users/' + uid + '/collections', key, function (arr) {
      arr.forEach(function (c) { collections[c.key] = { name: c.data.name, parent: c.data.parentCollection || null }; });
    });
    var raw = [];
    await pages('/users/' + uid + '/items', key, function (arr, done, total) {
      arr.forEach(function (it) { if (it.data && !it.data.deleted) raw.push(it.data); });
      msg('s-zmsg', '', 'Lettura della biblioteca: ' + done + (total ? ' di ' + total : '') + ' elementi…');
    });

    var works = {}, parentOf = {}, extracts = [];
    raw.forEach(function (d) {
      if (d.itemType === 'attachment') { parentOf[d.key] = d.parentItem || null; if (!d.parentItem) works[d.key] = { key: d.key, title: d.title || d.filename || 'Allegato', creators: '', year: '', type: 'attachment', collections: d.collections || [] }; }
      else if (d.itemType !== 'note' && d.itemType !== 'annotation') {
        works[d.key] = { key: d.key, title: d.title || '(senza titolo)', creators: creatorsOf(d), year: yearOf(d), type: d.itemType, collections: d.collections || [], publication: d.publicationTitle || d.bookTitle || d.publisher || '',
          full: { authors: (d.creators || []).filter(function (c) { return !c.creatorType || c.creatorType === 'author' || c.creatorType === 'editor'; }).map(function (c) { return { first: c.firstName || '', last: c.lastName || c.name || '', role: c.creatorType || 'author' }; }), container: d.publicationTitle || d.bookTitle || '', publisher: d.publisher || '', place: d.place || '', volume: d.volume || '', issue: d.issue || '', pages: d.pages || '' } };
      }
    });
    function top(key) { var k = key; for (var i = 0; i < 4 && k && !works[k] && parentOf[k]; i++) k = parentOf[k]; return works[k] ? k : null; }
    raw.forEach(function (d) {
      if (d.itemType === 'annotation') {
        var t = (d.annotationText || '').trim();
        if (t) extracts.push({ kind: 'evidenziazione', text: t, comment: (d.annotationComment || '').trim(), page: d.annotationPageLabel || '', work: top(d.parentItem) });
      } else if (d.itemType === 'note') {
        var n = plainText(d.note);
        if (n) extracts.push({ kind: 'nota', text: n, comment: '', page: '', work: top(d.parentItem) });
      }
    });
    // allegato → opera: la cartella di Zotero tiene ogni PDF in una cartella col nome della chiave dell'allegato
    var attach = {};
    Object.keys(parentOf).forEach(function (k) { var t = top(k); if (t && works[t] && works[t].type !== 'attachment') attach[k] = t; });
    return { userID: uid, username: me.username || '', synced: Date.now(), works: works, extracts: extracts, collections: collections, attach: attach };
  }

  function workLabel(key) {
    var w = lib && lib.works[key];
    if (!w) return 'Nota non collegata a un\'opera';
    return (w.creators ? w.creators + ', ' : '') + '«' + w.title + '»' + (w.year ? ' (' + w.year + ')' : '');
  }

  // ------------------------------------------------------------------ collegamento
  function renderConn() {
    var box = $('s-conn');
    box.textContent = '';
    var works = lib ? Object.keys(lib.works).filter(function (k) { return lib.works[k].type !== 'attachment'; }).length : 0;
    if (lib) {
      var hi = lib.extracts.filter(function (e) { return e.kind === 'evidenziazione'; }).length;
      box.appendChild(el('p', null, 'Biblioteca' + (lib.username ? ' di ' + lib.username : '') + ': ' + S.plural(works, 'opera', 'opere') + ', ' + S.plural(hi, 'evidenziazione', 'evidenziazioni') + ', ' + S.plural(lib.extracts.length - hi, 'nota', 'note') + '. Aggiornata il ' + S.fmtDate(lib.synced) + '.'));
    } else {
      box.appendChild(el('p', null, 'Collega la biblioteca di Zotero con una chiave di sola lettura, creata su zotero.org/settings/keys (basta «Allow library access»). Socius legge opere, evidenziazioni e note; non scrive nulla su Zotero.'));
    }
    var input = el('input');
    input.type = 'password'; input.id = 's-key'; input.placeholder = 'Chiave API di Zotero'; input.autocomplete = 'off'; input.value = getKey();
    box.appendChild(input);
    var actions = el('div', 'actions');
    var go = el('button', null, lib ? 'Aggiorna da Zotero' : 'Collega e leggi la biblioteca');
    go.onclick = doSync;
    actions.appendChild(go);
    if (lib || getKey()) {
      var off = el('button', 'ghost', 'Scollega');
      off.onclick = async function () {
        if (!window.confirm('Scollegare Zotero? La chiave e la copia locale della biblioteca vengono cancellate da questo browser. Zotero non viene toccato.')) return;
        setKey(''); lib = null; cache = null;
        try { await S.kvSet('zotero', null); } catch (e) { /* nulla da cancellare */ }
        renderConn(); renderLibrary();
        msg('s-zmsg', '', 'Zotero scollegato.');
      };
      actions.appendChild(off);
    }
    box.appendChild(actions);
  }

  async function doSync() {
    if (busy) return;
    var key = $('s-key').value.trim();
    if (!key) { msg('s-zmsg', 'warnt', 'Inserisci la chiave API.'); return; }
    busy = true;
    msg('s-zmsg', '', 'Collegamento a Zotero…');
    try {
      var fresh = await sync(key);
      lib = fresh; cache = null;
      setKey(key);
      await S.kvSet('zotero', lib);
      renderConn(); renderLibrary();
      msg('s-zmsg', 'ok', 'Biblioteca letta.');
    } catch (e) {
      msg('s-zmsg', 'ko', 'Non riuscito: ' + (e instanceof TypeError ? 'Zotero non raggiungibile (rete assente?)' : S.errText(e)));
    } finally { busy = false; }
  }

  // ------------------------------------------------------------------ biblioteca
  function renderLibrary() {
    var box = $('s-lib');
    box.textContent = '';
    $('s-libwrap').hidden = !lib;
    if (!lib) return;
    var sel = $('s-coll');
    if (sel.options.length <= 1) {
      Object.keys(lib.collections).map(function (k) { return { k: k, name: lib.collections[k].name }; }).sort(function (a, b) { return a.name.localeCompare(b.name, 'it'); })
        .forEach(function (c) { sel.appendChild(new Option(c.name, c.k)); });
    }
    var q = Core.normalize($('s-q').value.trim());
    var coll = sel.value;
    var count = {};
    lib.extracts.forEach(function (e) { if (e.work) count[e.work] = (count[e.work] || 0) + 1; });
    var list = Object.keys(lib.works).map(function (k) { return lib.works[k]; }).filter(function (w) {
      if (w.type === 'attachment') return false;
      if (coll && w.collections.indexOf(coll) === -1) return false;
      return !q || Core.normalize(w.title + ' ' + w.creators + ' ' + w.year).indexOf(q) !== -1;
    });
    list.sort(function (a, b) { return (count[b.key] || 0) - (count[a.key] || 0) || a.title.localeCompare(b.title, 'it'); });
    box.appendChild(el('div', 'meta', S.plural(list.length, 'opera', 'opere') + (list.length > 60 ? ' — mostrate le prime 60' : '')));
    list.slice(0, 60).forEach(function (w) {
      var row = el('div', 'libro');
      row.appendChild(el('div', null, workLabel(w.key)));
      row.appendChild(el('div', 'meta', (w.publication ? w.publication + ' · ' : '') + (count[w.key] ? S.plural(count[w.key], 'estratto', 'estratti') : 'nessun estratto')));
      box.appendChild(row);
    });
  }

  // ------------------------------------------------------------------ verifica delle citazioni
  function fillDocs() {
    var sel = $('s-doc');
    var keep = sel.value;
    var q = Core.normalize($('s-filter').value.trim());
    sel.textContent = '';
    var docs = S.state.docs.filter(function (d) { return d.path.indexOf('Socius/') !== 0 && (!q || d.nameNorm.indexOf(q) !== -1); });
    var rank = function (d) { var s = S.sourceById(d.sourceId); return s && s.kind === 'opera' ? 0 : 1; };
    docs.sort(function (a, b) { return rank(a) - rank(b) || (b.mtime || 0) - (a.mtime || 0); });
    if (!docs.length) sel.appendChild(new Option(S.state.docs.length ? '— nessun documento con questo nome —' : '— nessun documento indicizzato —', ''));
    docs.slice(0, 300).forEach(function (d) { sel.appendChild(new Option(d.name + ' — ' + S.fmtDate(d.mtime), d.key)); });
    if (keep && S.state.byKey.has(keep)) sel.value = keep;
  }

  var listed = null;
  function sourceList() {      // le fonti del confronto: estratti di Zotero e testi indicizzati
    var docs = S.state.docs;
    var sig = docs.length + ':' + docs.reduce(function (a, d) { return a + (d.mtime || 0) % 100000 + (d.size || 0); }, 0) + ':' + (lib ? lib.synced : 0);
    if (listed && listed.sig === sig) return listed;
    var ex = (lib ? lib.extracts : []).map(function (e) { return { zotero: true, text: e.text, extract: e }; });
    listed = { sig: sig, sources: ex.concat(docs) };
    return listed;
  }
  function buildSources() {
    var l = sourceList();
    if (cache && cache.sig === l.sig) return cache;
    cache = { sig: l.sig, sources: l.sources, index: Core.buildShingleIndex(l.sources, { n: 4, k: 2 }) };   // indice fine: coglie tratti da 5 parole
    return cache;
  }

  function classify(doc, res) {
    var q = res.quote;
    var half = Math.max(6, Math.ceil(q.words * 0.6));
    var ext = null, own = null;
    res.matches.forEach(function (m) {
      var src = m.source.zotero ? null : S.sourceById(m.source.sourceId);
      var external = m.source.zotero || (src && src.kind !== 'opera');
      if (external) { if (!ext) ext = m; } else if (!own) own = m;
    });
    if (ext && ext.exact) return { status: 'verificata', match: ext };
    if (ext && ext.total >= half) return { status: 'differisce', match: ext };
    if (own && (own.exact || own.total >= half)) return { status: 'propria', match: own };
    return { status: 'da-verificare', match: null };
  }

  function runCheck() {
    var doc = S.state.byKey.get($('s-doc').value);
    $('s-results').textContent = '';
    if (!doc) { msg('s-vmsg', 'warnt', 'Scegli un documento.'); return; }
    var quotes = Core.extractQuotes(doc.text);
    if (!quotes.length) { msg('s-vmsg', '', 'Nessuna citazione tra virgolette di almeno cinque parole in «' + doc.name + '».'); last = null; return; }
    msg('s-vmsg', '', 'Confronto di ' + S.plural(quotes.length, 'citazione', 'citazioni') + ' con le fonti…');
    $('s-run').disabled = true;
    var L = window.SociusLavoro;
    var finish = function (res) {
      last = { doc: doc, rows: res.map(function (r) { var k = classify(doc, r); return { quote: r.quote, auto: k.status, match: k.match, id: String(Core.hash(Core.canon(r.quote.text))) }; }) };
      renderResults();
      saveCitations();
    };
    if (L && L.ok) {
      var list = sourceList();
      L.setCorpus('fonti', list.sig, function () { return list.sources.map(function (x) { return x.text; }); })
        .then(function () { return L.run('verify', { name: 'fonti', quotes: quotes, skip: list.sources.indexOf(doc) }, function (p) { msg('s-vmsg', '', 'Confronto con le fonti: ' + Math.round(p * 100) + '%'); }); })
        .then(function (res) {
          res.forEach(function (r) { r.matches.forEach(function (m) { m.source = list.sources[m.source]; }); });
          finish(res);
          $('s-run').disabled = false;
        }, function () { L.disable(); $('s-run').disabled = false; runCheck(); });
      return;
    }
    setTimeout(function () {
      try {
        var c = buildSources();
        var res = Core.verifyQuotes(quotes, c.sources, { index: c.index, skip: function (x) { return x === doc; } });
        last = { doc: doc, rows: res.map(function (r) { var k = classify(doc, r); return { quote: r.quote, auto: k.status, match: k.match, id: String(Core.hash(Core.canon(r.quote.text))) }; }) };
        renderResults();
        saveCitations();
      } catch (e) { msg('s-vmsg', 'ko', 'Controllo non riuscito: ' + S.errText(e)); }
      $('s-run').disabled = false;
    }, 30);
  }

  /* Conserva l'esito dell'ultimo controllo di ogni manoscritto: quali opere di Zotero cita con riscontro.
     Serve al grafo, che lega i manoscritti alle opere. */
  async function saveCitations() {
    if (!last) return;
    try {
      var all = (await S.kvGet('citazioni')) || {};
      var works = {};
      var found = 0;
      last.rows.forEach(function (r) {
        if ((r.auto === 'verificata' || r.auto === 'differisce') && r.match) found++;
        if ((r.auto === 'verificata' || r.auto === 'differisce') && r.match && r.match.source.zotero && r.match.source.extract.work) {
          var k = r.match.source.extract.work;
          works[k] = (works[k] || 0) + 1;
        }
      });
      all[last.doc.key] = { name: last.doc.name, when: Date.now(), total: last.rows.length, found: found, works: works };
      await S.kvSet('citazioni', all);
    } catch (e) { /* il controllo resta valido anche se l'esito non viene conservato */ }
  }

  function effective(row) { return ((manual[last.doc.key] || {})[row.id]) || row.auto; }

  function sourceLine(m) {
    if (m.source.zotero) {
      var e = m.source.extract;
      return 'Zotero — ' + workLabel(e.work) + (e.page ? ', p. ' + e.page : '') + ' — ' + e.kind;
    }
    var src = S.sourceById(m.source.sourceId);
    var wk = window.SociusCitare ? window.SociusCitare.workOf(m.source) : null, pg = S.pageAt(m.source, matchPos(m));
    if (wk) return 'Zotero — ' + workLabel(wk) + (pg ? ', p. ' + pg.label : '') + ' — dal testo indicizzato';
    return (src ? src.label + ' — ' : '') + m.source.name + (pg ? ', p. ' + pg.label : '');
  }
  function matchPos(m) { var sp = Core.wordSpan(m.source.text, m.sourceWord, m.sourceWord + m.len - 1); return sp ? sp.pos : 0; }
  /* Che cosa serve per comporre la nota di una citazione ritrovata: opera di Zotero e pagina, quando si conoscono. */
  function citeInfo(row) {
    var m = row.match; if (!m) return null;
    if (m.source.zotero) return { quote: row.quote.text, work: m.source.extract.work || null, page: m.source.extract.page || '', name: workLabel(m.source.extract.work) };
    var pg = S.pageAt(m.source, matchPos(m));
    return { quote: row.quote.text, work: window.SociusCitare ? window.SociusCitare.workOf(m.source) : null, page: pg ? pg.label : '', name: m.source.name, doc: m.source };
  }

  function renderResults() {
    var box = $('s-results');
    box.textContent = '';
    if (!last) return;
    var counts = {};
    last.rows.forEach(function (r) { var s = effective(r); counts[s] = (counts[s] || 0) + 1; });
    var parts = Object.keys(STATUS).filter(function (s) { return counts[s]; }).map(function (s) { return STATUS[s].label.toLowerCase() + ': ' + counts[s]; });
    msg('s-vmsg', '', '«' + last.doc.name + '», ' + S.plural(last.rows.length, 'citazione', 'citazioni') + ' — ' + parts.join(' · ') + '.' + (lib ? '' : ' Zotero non è collegato: il confronto usa solo le fonti indicizzate.'));
    var onlyOpen = $('s-open').checked;

    last.rows.forEach(function (row) {
      var st = effective(row);
      if (onlyOpen && (st === 'verificata' || st === 'manuale')) return;
      var card = el('div', 'card quote');
      var head = el('div', 'src-head');
      head.appendChild(el('span', 'st ' + STATUS[st].cls, STATUS[st].label));
      var tools = el('div', 'src-tools');
      var sel = document.createElement('select');
      sel.className = 'small';
      [['', 'Stato automatico'], ['manuale', 'Verificata a mano'], ['non-reperita', 'Non reperita']].forEach(function (o) { sel.appendChild(new Option(o[1], o[0])); });
      sel.value = (manual[last.doc.key] || {})[row.id] || '';
      sel.onchange = async function () {
        var m = manual[last.doc.key] || (manual[last.doc.key] = {});
        if (sel.value) m[row.id] = sel.value; else delete m[row.id];
        try { await S.kvSet('schede', manual); } catch (e) { /* resta valido per la sessione */ }
        renderResults();
      };
      tools.appendChild(sel);
      var open = el('button', 'ghost small', 'Apri nel manoscritto');
      open.onclick = function () { S.openReader(last.doc, [], row.quote.pos, [{ pos: row.quote.pos, len: row.quote.len }]); };
      tools.appendChild(open);
      head.appendChild(tools);
      card.appendChild(head);
      card.appendChild(el('div', 'note-body', '«' + (row.quote.text.length > 500 ? row.quote.text.slice(0, 500) + '…' : row.quote.text) + '»'));

      var m = row.match;
      if (m) {
        card.appendChild(el('div', 'meta', (row.auto === 'propria' ? 'Presente in: ' : 'Fonte: ') + sourceLine(m) + (m.exact ? '' : (m.total >= row.quote.words ? ' — le parole coincidono, ma nella fonte non sono tutte di seguito' : ' — coincidono ' + m.total + ' parole su ' + row.quote.words))));
        if (!m.exact) {
          var sp = Core.wordSpan(m.source.text, m.sourceWord, m.sourceWord + m.len - 1);
          if (sp) {
            var a = Math.max(0, sp.pos - 90), b = Math.min(m.source.text.length, sp.pos + sp.len + 90);
            var line = el('div', 'snip');
            line.appendChild(document.createTextNode('Nella fonte: ' + (a > 0 ? '…' : '') + m.source.text.slice(a, sp.pos).replace(/\s+/g, ' ')));
            line.appendChild(el('mark', null, m.source.text.slice(sp.pos, sp.pos + sp.len).replace(/\s+/g, ' ')));
            line.appendChild(document.createTextNode(m.source.text.slice(sp.pos + sp.len, b).replace(/\s+/g, ' ') + (b < m.source.text.length ? '…' : '')));
            card.appendChild(line);
          }
        }
        if (window.SociusCitare && row.auto !== 'propria') {
          var cite = el('button', 'small', 'Nota per Word');
          cite.title = 'Compone la nota a piè di pagina di questa citazione nello stile scelto, da copiare o scaricare';
          cite.onclick = function () { window.SociusCitare.open(citeInfo(row)); };
          card.appendChild(cite);
        }
        if (!m.source.zotero) {
          var os = el('button', 'ghost small', 'Apri la fonte');
          os.onclick = function () {
            var sp2 = Core.wordSpan(m.source.text, m.sourceWord, m.sourceWord + m.len - 1);
            S.openReader(m.source, [], sp2 ? sp2.pos : 0, sp2 ? [sp2] : []);
          };
          card.appendChild(os);
        }
      } else if (row.auto === 'da-verificare') {
        card.appendChild(el('div', 'meta', 'Nessuna fonte indicizzata né estratto di Zotero contiene questa sequenza di parole.'));
      }
      box.appendChild(card);
    });
  }

  // ------------------------------------------------------------------ avvio
  $('s-run').onclick = runCheck;
  $('s-open').onchange = renderResults;
  $('s-filter').oninput = fillDocs;
  $('s-q').oninput = renderLibrary;
  $('s-coll').onchange = renderLibrary;

  window.SociusSchedario = { get lib() { return lib; }, key: getKey, zget: zget, workLabel: workLabel, load: async function () { if (!lib) { try { lib = (await S.kvGet('zotero')) || null; } catch (e) { lib = null; } } return lib; } };

  var loaded = false;
  S.onShow.schedario = function () {
    (async function () {
      if (!loaded) {
        loaded = true;
        try { lib = (await S.kvGet('zotero')) || null; } catch (e) { lib = null; }
        try { manual = (await S.kvGet('schede')) || {}; } catch (e) { manual = {}; }
      }
      renderConn(); renderLibrary(); fillDocs();
    })();
  };
})();
