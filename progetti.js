/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — progetti: un libro, un saggio, un corso. Ogni progetto raccoglie i suoi testi (in ordine, come capitoli),
   i materiali, le mappe e le opere di Zotero; la pagina Oggi ne mostra lo stato. Qui sta anche il controllo di coerenza
   del manoscritto. I progetti vivono nell'archivio del browser (chiave «progetti») e non toccano nessun file. */
(function () {
  'use strict';

  var S = window.Socius, Core = window.SociusCore, K = window.SociusCoerenza, Model = window.SociusModel;
  if (!S) return;
  var $ = function (id) { return document.getElementById(id); };
  var el = S.el;
  var root = $('view-progetti');
  var KINDS = { libro: 'Libro', saggio: 'Saggio', articolo: 'Articolo', corso: 'Corso', altro: 'Altro' };
  var list = null, openId = null, report = null, zlib = null, maps = null;

  async function load() {
    if (!list) { try { list = (await S.kvGet('progetti')) || []; } catch (e) { list = []; } }
    return list;
  }
  function save() { return S.kvSet('progetti', list).catch(function () { /* resta valido per la sessione */ }); }
  function byId(id) { return (list || []).filter(function (p) { return p.id === id; })[0] || null; }
  function doc(key) { return S.state.byKey.get(key) || null; }
  var wc = {};
  function words(d) { var k = d.key + ':' + d.mtime + ':' + d.size; if (wc[k] == null) wc[k] = (d.text.match(/\S+/g) || []).length; return wc[k]; }
  function days(due) { if (!due) return null; var t = new Date(due + 'T00:00:00'); if (isNaN(t)) return null; var n = new Date(); n.setHours(0, 0, 0, 0); return Math.round((t - n) / 86400000); }
  function when(n) { return n === 0 ? 'oggi' : n === 1 ? 'domani' : n > 0 ? 'tra ' + n + ' giorni' : n === -1 ? 'ieri' : (-n) + ' giorni fa'; }

  /* Lo stato di un progetto, dai dati che Socius ha già. */
  async function status(p) {
    var texts = p.texts.map(doc).filter(Boolean);
    var cit = {};
    try { cit = (await S.kvGet('citazioni')) || {}; } catch (e) { cit = {}; }
    var total = 0, found = 0, checked = 0;
    texts.forEach(function (d) { var c = cit[d.key]; if (c) { checked++; total += c.total; found += c.found; } });
    var w = texts.reduce(function (a, d) { return a + words(d); }, 0);
    var last = texts.slice().sort(function (a, b) { return (b.mtime || 0) - (a.mtime || 0); })[0] || null;
    return { texts: texts.length, missing: p.texts.length - texts.length, words: w, goal: p.goal || 0, last: last, quotes: total, verified: found, checked: checked,
      maps: p.maps.length, works: p.works.length, extra: p.extra.filter(doc).length, days: days(p.due), coh: p.coh || null };
  }

  // ------------------------------------------------------------------ pagina Oggi
  async function today() {
    await load();
    if (!list.length) return null;
    var box = el('div', 'today-projects');
    var head = el('div', 'today-head');
    head.appendChild(el('h2', null, 'Progetti'));
    var all = el('button', 'ghost small', 'Tutti'); all.onclick = function () { openId = null; S.showView('progetti'); };
    head.appendChild(all); box.appendChild(head);
    var grid = el('div', 'proj-grid');
    for (var i = 0; i < list.length; i++) grid.appendChild(card(list[i], await status(list[i]), true));
    box.appendChild(grid);
    return box;
  }
  function card(p, st, compact) {
    var c = el('button', 'proj-card'); c.type = 'button';
    c.onclick = function () { openId = p.id; report = null; S.showView('progetti'); draw(); };
    var top = el('div', 'proj-top');
    top.appendChild(el('span', 'proj-name', p.name));
    top.appendChild(el('span', 'pill', KINDS[p.kind] || 'Altro'));
    c.appendChild(top);
    if (st.goal) {
      var bar = el('div', 'proj-bar'), fill = el('span'); fill.style.width = Math.min(100, Math.round(st.words / st.goal * 100)) + '%'; bar.appendChild(fill); c.appendChild(bar);
    }
    var lines = [];
    lines.push(st.texts ? S.plural(st.texts, 'testo', 'testi') + ', ' + st.words.toLocaleString('it-IT') + ' parole' + (st.goal ? ' su ' + st.goal.toLocaleString('it-IT') + ' (' + Math.round(st.words / st.goal * 100) + '%)' : '') : 'Nessun testo ancora');
    if (st.last) lines.push('Ultimo lavoro: «' + st.last.name + '», ' + S.fmtDate(st.last.mtime));
    if (st.texts) lines.push(st.checked ? 'Citazioni: ' + st.verified + ' su ' + st.quotes + ' con riscontro' + (st.checked < st.texts ? ' (' + st.checked + ' su ' + st.texts + ' testi controllati)' : '') : 'Citazioni non ancora controllate');
    if (st.coh) lines.push('Coerenza, ' + S.fmtDate(st.coh.when) + ': ' + (st.coh.points ? S.plural(st.coh.points, 'punto da rivedere', 'punti da rivedere') : 'niente da segnalare'));
    if (!compact || st.maps || st.works) lines.push([st.maps ? S.plural(st.maps, 'mappa', 'mappe') : '', st.works ? S.plural(st.works, 'opera', 'opere') : '', st.extra ? S.plural(st.extra, 'materiale', 'materiali') : ''].filter(Boolean).join(' · '));
    lines.filter(Boolean).forEach(function (t) { c.appendChild(el('div', 'meta', t)); });
    if (st.days != null) c.appendChild(el('div', 'proj-due' + (st.days < 0 ? ' late' : st.days <= 14 ? ' soon' : ''), 'Consegna ' + when(st.days)));
    if (st.missing) c.appendChild(el('div', 'meta warnt', S.plural(st.missing, 'testo non più nell\'indice', 'testi non più nell\'indice')));
    return c;
  }

  // ------------------------------------------------------------------ scelta dei testi
  function pickDocs(title, taken, done) {
    var d = $('proj-dlg');
    d.textContent = '';
    var form = el('form'); form.method = 'dialog';
    form.appendChild(el('h2', null, title));
    var q = el('input'); q.type = 'search'; q.placeholder = 'Cerca per nome o per cartella'; q.dataset.nomic = '';
    var box = el('div', 'm-text-list proj-pick'), chosen = {};
    var docs = S.state.docs.filter(function (x) { return x.path.indexOf('Socius/') !== 0 && taken.indexOf(x.key) === -1; }).sort(function (a, b) { return (b.mtime || 0) - (a.mtime || 0); });
    function shown() {
      var ws = Core.normalize(q.value).split(/\s+/).filter(Boolean);
      return docs.filter(function (x) { var n = Core.normalize(x.path + ' ' + ((S.sourceById(x.sourceId) || {}).label || '')); return ws.every(function (w) { return n.indexOf(w) !== -1; }); });
    }
    function fill() {
      box.textContent = '';
      var s = shown();
      s.slice(0, 80).forEach(function (x) {
        var l = el('label', 'proj-opt'); var cb = el('input'); cb.type = 'checkbox'; cb.checked = !!chosen[x.key];
        cb.onchange = function () { if (cb.checked) chosen[x.key] = true; else delete chosen[x.key]; count(); };
        l.appendChild(cb); l.appendChild(el('span', 'pal-name', x.name));
        l.appendChild(el('span', 'meta', ((S.sourceById(x.sourceId) || {}).label || '') + (x.path.indexOf('/') !== -1 ? ' / ' + x.path.split('/').slice(0, -1).join('/') : '') + ' · ' + x.ext));
        box.appendChild(l);
      });
      if (!s.length) box.appendChild(el('div', 'pal-foot', docs.length ? 'Nessun testo con questo nome.' : 'Non ci sono altri testi indicizzati.'));
      else if (s.length > 80) box.appendChild(el('div', 'pal-foot', 'E altri ' + (s.length - 80) + ': restringi la ricerca.'));
      all.textContent = 'Spunta tutti i ' + Math.min(s.length, 80) + ' in elenco';
      all.hidden = s.length < 2;
    }
    var all = el('button', 'ghost small'); all.type = 'button'; all.onclick = function () { shown().slice(0, 80).forEach(function (x) { chosen[x.key] = true; }); fill(); count(); };
    var ok = el('button', null, 'Aggiungi'); ok.type = 'button';
    function count() { var n = Object.keys(chosen).length; ok.textContent = n ? 'Aggiungi ' + n : 'Aggiungi'; ok.disabled = !n; }
    q.oninput = fill; q.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') ev.preventDefault(); });
    form.appendChild(q); form.appendChild(box); form.appendChild(all);
    var acts = el('div', 'actions');
    ok.onclick = function () { d.close(); done(docs.filter(function (x) { return chosen[x.key]; }).sort(function (a, b) { return a.path.localeCompare(b.path, 'it', { numeric: true }); }).map(function (x) { return x.key; })); };
    var no = el('button', 'ghost', 'Annulla'); no.type = 'button'; no.onclick = function () { d.close(); };
    acts.appendChild(ok); acts.appendChild(no); form.appendChild(acts);
    d.appendChild(form); fill(); count();
    d.showModal(); q.focus();
  }

  // ------------------------------------------------------------------ la sezione
  async function draw() {
    await load();
    root.textContent = '';
    var p = openId ? byId(openId) : null;
    if (!p) { openId = null; return drawList(); }
    var back = el('button', 'ghost small', '‹ Tutti i progetti'); back.onclick = function () { openId = null; report = null; draw(); };
    root.appendChild(back);
    var h = el('h1', null, p.name); root.appendChild(h);
    var st = await status(p);

    // intestazione
    var form = el('div', 'card form proj-form');
    function field(label, input) { var l = el('label', null, label); l.appendChild(input); form.appendChild(l); return input; }
    var nm = field('Titolo', el('input')); nm.type = 'text'; nm.value = p.name; nm.onchange = function () { p.name = nm.value.trim() || p.name; h.textContent = p.name; save(); };
    var kd = field('Genere', el('select')); Object.keys(KINDS).forEach(function (k) { kd.appendChild(new Option(KINDS[k], k)); }); kd.value = p.kind; kd.onchange = function () { p.kind = kd.value; save(); };
    var du = field('Consegna', el('input')); du.type = 'date'; du.value = p.due || ''; du.onchange = function () { p.due = du.value; save(); draw(); };
    var gl = field('Parole previste', el('input')); gl.type = 'number'; gl.min = '0'; gl.step = '1000'; gl.value = p.goal || ''; gl.placeholder = 'facoltativo'; gl.onchange = function () { p.goal = Math.max(0, Number(gl.value) || 0); save(); draw(); };
    root.appendChild(form);

    // stato
    var sum = el('div', 'back-sum proj-sum');
    function fig(n, label) { var d = el('div'); d.appendChild(el('b', null, String(n))); d.appendChild(el('span', null, label)); sum.appendChild(d); }
    fig(st.words.toLocaleString('it-IT'), st.goal ? 'parole su ' + st.goal.toLocaleString('it-IT') + ' previste' : 'parole nei testi');
    fig(st.checked ? st.verified + ' / ' + st.quotes : '—', st.checked ? 'citazioni con riscontro' : 'citazioni non controllate');
    fig(st.days == null ? '—' : Math.abs(st.days), st.days == null ? 'nessuna consegna' : st.days >= 0 ? 'giorni alla consegna' : 'giorni di ritardo');
    fig(st.coh ? st.coh.points : '—', st.coh ? 'punti di coerenza da rivedere' : 'coerenza non controllata');
    root.appendChild(sum);

    // testi, in ordine
    section('Testi', 'I capitoli o le parti, nell\'ordine del lavoro. L\'ordine serve al controllo di coerenza.', p.texts, true, function () {
      pickDocs('Aggiungi testi al progetto', p.texts.concat(p.extra), function (keys) { p.texts = p.texts.concat(keys); save(); draw(); });
    });
    section('Materiali', 'Schede di lettura, appunti, PDF: ciò che serve al progetto senza farne parte.', p.extra, false, function () {
      pickDocs('Aggiungi materiali', p.texts.concat(p.extra), function (keys) { p.extra = p.extra.concat(keys); save(); draw(); });
    });

    function section(title, lead, keys, ordered, add) {
      var box = el('div', 'proj-sec');
      var hd = el('div', 'today-head'); hd.appendChild(el('h2', null, title));
      var ab = el('button', 'small', 'Aggiungi…'); ab.onclick = add; hd.appendChild(ab); box.appendChild(hd);
      box.appendChild(el('p', 'meta', lead));
      keys.forEach(function (k, i) {
        var d = doc(k), row = el('div', 'proj-row');
        if (ordered) row.appendChild(el('span', 'proj-n', String(i + 1)));
        var open = el('button', 'proj-open', d ? d.name : 'Testo non più nell\'indice'); open.type = 'button'; open.disabled = !d;
        open.onclick = function () { S.openReader(d, [], 0, []); };
        row.appendChild(open);
        if (d) row.appendChild(el('span', 'meta', words(d).toLocaleString('it-IT') + ' parole · ' + S.fmtDate(d.mtime)));
        var tools = el('span', 'proj-tools');
        if (ordered) {
          var up = el('button', 'ghost small', '↑'); up.title = 'Sposta prima'; up.disabled = i === 0; up.onclick = function () { keys.splice(i - 1, 0, keys.splice(i, 1)[0]); save(); draw(); };
          var dn = el('button', 'ghost small', '↓'); dn.title = 'Sposta dopo'; dn.disabled = i === keys.length - 1; dn.onclick = function () { keys.splice(i + 1, 0, keys.splice(i, 1)[0]); save(); draw(); };
          tools.appendChild(up); tools.appendChild(dn);
        }
        var rm = el('button', 'ghost small', '×'); rm.title = 'Togli dal progetto (il file non viene toccato)'; rm.onclick = function () { keys.splice(i, 1); save(); draw(); };
        tools.appendChild(rm); row.appendChild(tools);
        box.appendChild(row);
      });
      if (!keys.length) box.appendChild(el('p', 'meta', 'Ancora niente.'));
      root.appendChild(box);
    }

    // mappe
    var mb = el('div', 'proj-sec');
    var mh = el('div', 'today-head'); mh.appendChild(el('h2', null, 'Mappe')); mb.appendChild(mh);
    if (maps === null) { maps = []; try { maps = (await window.SociusMappeUI.list()).map(function (m) { return m.name; }); } catch (e) { maps = []; } }
    var names = maps.concat(p.maps.filter(function (m) { return maps.indexOf(m) === -1; }));
    if (!names.length) mb.appendChild(el('p', 'meta', 'Nessuna mappa ancora: si creano nella sezione Mappe.'));
    var chips = el('div', 'proj-chips');
    names.forEach(function (m) {
      var on = p.maps.indexOf(m) !== -1;
      var b = el('button', 'ghost small' + (on ? ' on' : ''), m.replace(/\.canvas$/i, '')); b.title = on ? 'Fa parte del progetto: premi per toglierla' : 'Premi per aggiungerla al progetto';
      b.onclick = function () { if (on) p.maps.splice(p.maps.indexOf(m), 1); else p.maps.push(m); save(); draw(); };
      chips.appendChild(b);
    });
    mb.appendChild(chips); root.appendChild(mb);

    // opere di Zotero
    var zb = el('div', 'proj-sec');
    var zh = el('div', 'today-head'); zh.appendChild(el('h2', null, 'Opere di Zotero')); zb.appendChild(zh);
    if (!zlib && window.SociusSchedario) zlib = await window.SociusSchedario.load();
    if (!zlib) zb.appendChild(el('p', 'meta', 'Zotero non è collegato: si collega nello Schedario.'));
    else {
      var zq = el('input'); zq.type = 'search'; zq.placeholder = 'Cerca un\'opera per autore o titolo, e premi per aggiungerla'; zq.dataset.nomic = '';
      var zr = el('div', 'm-text-list proj-pick'); zr.hidden = true;
      zq.oninput = function () {
        var ws = Core.normalize(zq.value).split(/\s+/).filter(Boolean);
        zr.textContent = ''; zr.hidden = !ws.length;
        if (!ws.length) return;
        Object.keys(zlib.works).filter(function (k) { var w = zlib.works[k]; if (w.type === 'attachment' || p.works.indexOf(k) !== -1) return false; var n = Core.normalize(w.creators + ' ' + w.title + ' ' + w.year); return ws.every(function (x) { return n.indexOf(x) !== -1; }); }).slice(0, 12).forEach(function (k) {
          var b = el('button', 'pal-item'); b.type = 'button'; b.appendChild(el('span', 'pal-name', window.SociusSchedario.workLabel(k)));
          b.onclick = function () { p.works.push(k); save(); draw(); };
          zr.appendChild(b);
        });
        if (!zr.children.length) zr.appendChild(el('div', 'pal-foot', 'Nessuna opera trovata.'));
      };
      zb.appendChild(zq); zb.appendChild(zr);
      p.works.forEach(function (k, i) {
        var row = el('div', 'proj-row');
        row.appendChild(el('span', 'proj-open as-text', zlib.works[k] ? window.SociusSchedario.workLabel(k) : 'Opera non più in biblioteca'));
        var rm = el('button', 'ghost small', '×'); rm.onclick = function () { p.works.splice(i, 1); save(); draw(); };
        var t = el('span', 'proj-tools'); t.appendChild(rm); row.appendChild(t); zb.appendChild(row);
      });
    }
    root.appendChild(zb);

    // coerenza
    var cb = el('div', 'proj-sec');
    var ch = el('div', 'today-head'); ch.appendChild(el('h2', null, 'Coerenza del manoscritto')); cb.appendChild(ch);
    cb.appendChild(el('p', 'meta', 'Sui testi del progetto, nell\'ordine qui sopra: citazioni usate più volte, passi tuoi che tornano uguali, termini definiti in più punti. Con un modello linguistico, anche le affermazioni che si contraddicono tra un capitolo e l\'altro.'));
    var cfg = Model ? Model.load() : null, hasModel = !!(cfg && cfg[cfg.provider] && cfg[cfg.provider].model);
    var lm = el('label', 'chk'), mc = el('input'); mc.type = 'checkbox'; mc.disabled = !hasModel; mc.id = 'proj-model';
    lm.appendChild(mc); lm.appendChild(document.createTextNode(' Chiedi al modello linguistico le contraddizioni e il confronto delle definizioni '));
    lm.appendChild(el('span', 'meta', hasModel ? (Model.isCloud(cfg) ? '— al servizio cloud vanno le affermazioni forti di ogni capitolo e le definizioni, non i testi interi' : '— tutto resta sul computer') : '— nessun modello scelto in Impostazioni'));
    cb.appendChild(lm);
    var acts = el('div', 'actions');
    var go = el('button', null, 'Controlla la coerenza'); go.id = 'proj-check'; go.disabled = st.texts < 1;
    var msg = el('div', 'progress'); msg.id = 'proj-msg';
    go.onclick = function () { go.disabled = true; check(p, mc.checked, function (t, cls) { msg.className = 'progress ' + (cls || ''); msg.textContent = t; }).then(function () { draw(); }, function (e) { go.disabled = false; msg.className = 'progress ko'; msg.textContent = 'Controllo non riuscito: ' + (mc.checked && Model ? Model.explain(e, Model.load().provider) : S.errText(e)); }); };
    acts.appendChild(go); cb.appendChild(acts); cb.appendChild(msg);
    if (report && report.id === p.id) cb.appendChild(drawReport(report));
    else if (p.coh) msg.textContent = 'Ultimo controllo il ' + S.fmtDate(p.coh.when) + ': ' + (p.coh.points ? S.plural(p.coh.points, 'punto da rivedere', 'punti da rivedere') : 'niente da segnalare') + '. Ripeti il controllo per rivedere il dettaglio.';
    root.appendChild(cb);

    var del = el('button', 'ghost small danger', 'Elimina il progetto'); del.title = 'Toglie il raggruppamento: testi, mappe e opere restano dove sono';
    del.onclick = function () { if (!window.confirm('Eliminare il progetto «' + p.name + '»? Testi, mappe e opere non vengono toccati.')) return; list.splice(list.indexOf(p), 1); openId = null; save(); draw(); };
    root.appendChild(del);
  }

  async function drawList() {
    root.appendChild(el('h1', null, 'Progetti'));
    root.appendChild(el('p', 'lead', 'Un libro, un saggio, un corso: i suoi testi, i materiali, le mappe e le fonti, con lo stato del lavoro.'));
    var acts = el('div', 'actions');
    var nw = el('button', null, 'Nuovo progetto'); nw.id = 'proj-new';
    nw.onclick = function () {
      var name = window.prompt('Titolo del progetto', '');
      if (!name || !name.trim()) return;
      var p = { id: 'p' + Date.now().toString(36), name: name.trim(), kind: 'libro', due: '', goal: 0, texts: [], extra: [], maps: [], works: [], created: Date.now() };
      list.push(p); openId = p.id; save(); draw();
    };
    acts.appendChild(nw); root.appendChild(acts);
    if (!list.length) { root.appendChild(el('p', 'empty', 'Nessun progetto ancora. Un progetto non sposta e non copia niente: è un modo di tenere insieme ciò che riguarda lo stesso lavoro.')); return; }
    var grid = el('div', 'proj-grid');
    for (var i = 0; i < list.length; i++) grid.appendChild(card(list[i], await status(list[i]), false));
    root.appendChild(grid);
  }

  // ------------------------------------------------------------------ coerenza
  async function check(p, useModel, say) {
    var chapters = p.texts.map(doc).filter(Boolean).map(function (d) { return { name: d.name, text: d.text, doc: d }; });
    if (!chapters.length) throw new Error('il progetto non ha testi');
    say('Lettura di ' + S.plural(chapters.length, 'testo', 'testi') + '…');
    await new Promise(function (r) { setTimeout(r, 30); });
    var quotes = K.repeatedQuotes(chapters);
    var passages = K.repeatedPassages(chapters, 12, quotes).slice(0, 60);
    var terms = K.definitions(chapters);
    var rep = { id: p.id, chapters: chapters, quotes: quotes, passages: passages, terms: terms, pairs: null, claims: null, model: false };
    if (useModel) {
      var cfg = Model.load();
      var cl = K.claims(chapters, chapters.length > 12 ? 6 : 10).slice(0, 140);
      rep.claims = cl; rep.model = true;
      if (cl.length > 1) {
        say((Model.isCloud(cfg) ? 'Al modello cloud vanno ' + cl.length + ' affermazioni. ' : '') + 'Il modello confronta le affermazioni dei capitoli…');
        var sys = 'Sei il revisore di coerenza di un manoscritto. Ricevi affermazioni numerate, ciascuna preceduta dal capitolo da cui viene. Indica soltanto le coppie di affermazioni che si contraddicono o sono in tensione reale tra loro: non le semplici differenze di argomento, non le ripetizioni. ' +
          'Una riga per coppia, in questa forma esatta: numero | numero | motivo in una frase. Al massimo dodici coppie, le più gravi per prime. Se non ce ne sono, scrivi soltanto: NESSUNA.';
        var body = cl.map(function (x) { return x.id + '. [' + chapters[x.ch].name + '] ' + x.text; }).join('\n');
        rep.pairs = K.parsePairs(await Model.chat(cfg, { system: sys, messages: [{ role: 'user', content: body }], maxTokens: 1400 }), cl.length);
      } else rep.pairs = [];
      if (terms.length) {
        say('Il modello confronta le definizioni…');
        var sys2 = 'Ricevi termini numerati, ciascuno con le frasi in cui l\'autore lo definisce in punti diversi dello stesso manoscritto. Per ogni termine di\' se le definizioni sono coerenti tra loro o se il termine è usato in sensi diversi. ' +
          'Una riga per termine, in questa forma esatta: numero | coerente oppure diverso | motivo in una frase.';
        var body2 = terms.slice(0, 30).map(function (t, i) { return (i + 1) + '. ' + t.term + '\n' + t.defs.map(function (d) { return '   - [' + chapters[d.ch].name + '] ' + d.text; }).join('\n'); }).join('\n');
        var judged = K.parseTerms(await Model.chat(cfg, { system: sys2, messages: [{ role: 'user', content: body2 }], maxTokens: 1200 }), terms.length);
        terms.forEach(function (t, i) { if (judged[i + 1]) t.judged = judged[i + 1]; });
      }
    }
    var termPoints = terms.filter(function (t) { return !t.judged || !t.judged.same; }).length;
    p.coh = { when: Date.now(), points: quotes.length + passages.length + termPoints + (rep.pairs ? rep.pairs.length : 0), quotes: quotes.length, passages: passages.length, terms: termPoints, pairs: rep.pairs ? rep.pairs.length : null };
    await save();
    report = rep;
    say('', '');
  }

  function drawReport(r) {
    var box = el('div', 'coh');
    function open(ch, pos, len) { return function () { S.openReader(r.chapters[ch].doc, [], pos, [{ pos: pos, len: len }]); }; }
    function where(w) { var b = el('button', 'ghost small', r.chapters[w.ch].name); b.title = 'Apri il passo'; b.onclick = open(w.ch, w.pos, w.len); return b; }
    function group(title, n, none) { var g = el('div', 'coh-group'); g.appendChild(el('h3', null, title + (n ? ' — ' + n : ''))); if (!n) g.appendChild(el('p', 'meta', none)); box.appendChild(g); return g; }
    function short(t, n) { t = t.replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n) + '…' : t; }

    if (r.model) {
      var g0 = group('Affermazioni in tensione', r.pairs.length, r.claims.length > 1 ? 'Il modello non ha trovato affermazioni che si contraddicono, tra le ' + r.claims.length + ' confrontate.' : 'Nei testi non ho trovato abbastanza affermazioni forti da confrontare.');
      r.pairs.forEach(function (pr) {
        var a = r.claims[pr.a - 1], b = r.claims[pr.b - 1], c = el('div', 'card coh-item');
        [a, b].forEach(function (x) { var row = el('div', 'coh-row'); row.appendChild(where(x)); row.appendChild(el('span', 'note-body', short(x.text, 420))); c.appendChild(row); });
        c.appendChild(el('div', 'meta', 'Secondo il modello: ' + pr.why));
        g0.appendChild(c);
      });
    }
    var g1 = group('Termini definiti in più punti', r.terms.length, 'Nessun termine è definito esplicitamente più di una volta («per X intendo…», «chiamo X…»).');
    r.terms.forEach(function (t) {
      var c = el('div', 'card coh-item');
      var hd = el('div', 'coh-term'); hd.appendChild(el('b', null, t.term));
      if (t.judged) hd.appendChild(el('span', 'st ' + (t.judged.same ? 'st-ok' : 'st-warn'), t.judged.same ? 'Definizioni coerenti' : 'Sensi diversi'));
      c.appendChild(hd);
      t.defs.forEach(function (d) { var row = el('div', 'coh-row'); row.appendChild(where(d)); row.appendChild(el('span', 'note-body', short(d.text, 360))); c.appendChild(row); });
      if (t.judged) c.appendChild(el('div', 'meta', 'Secondo il modello: ' + t.judged.why));
      g1.appendChild(c);
    });
    var g2 = group('Citazioni usate più volte', r.quotes.length, 'Nessuna citazione tra virgolette compare due volte.');
    r.quotes.forEach(function (q) {
      var c = el('div', 'card coh-item');
      c.appendChild(el('div', 'note-body', '«' + short(q.text, 360) + '»'));
      var row = el('div', 'coh-row'); row.appendChild(el('span', 'meta', q.where.length + ' volte:')); q.where.forEach(function (w) { row.appendChild(where(w)); }); c.appendChild(row);
      g2.appendChild(c);
    });
    var g3 = group('Passi tuoi che tornano uguali', r.passages.length, 'Nessun passo di almeno dodici parole si ripete tra i testi.');
    r.passages.forEach(function (x) {
      var c = el('div', 'card coh-item');
      c.appendChild(el('div', 'note-body', short(x.text, 360)));
      var row = el('div', 'coh-row'); row.appendChild(el('span', 'meta', x.words + ' parole di seguito, ' + x.where.length + ' volte:')); x.where.forEach(function (w) { row.appendChild(where(w)); }); c.appendChild(row);
      g3.appendChild(c);
    });
    if (!r.model) box.appendChild(el('p', 'meta', 'Le contraddizioni tra le tesi non si riconoscono dalla forma delle frasi: per cercarle serve il modello linguistico (la casella qui sopra).'));
    return box;
  }

  S.onShow.progetti = function () { maps = null; draw(); };
  S.onIndex.push(function () { wc = {}; if (!root.hidden && !report) draw(); });
  window.SociusProgetti = { today: today, load: load, open: function (id) { openId = id; S.showView('progetti'); } };
})();
