/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — Oggi: la pagina che si apre all'avvio. Che cosa scade, che cosa aspetta, da dove riprendere;
   e, finché serve, i passi per mettere in funzione l'app. Non conserva nulla di suo: legge dalle altre sezioni. */
(function () {
  'use strict';
  var S = window.Socius, V = window.SociusVault;
  if (!S || !document.getElementById('view-oggi')) return;
  var $ = function (id) { return document.getElementById(id); };
  var el = S.el;
  var root = $('view-oggi');
  var turn = 0;

  function go(view, anchor) {
    return function () {
      S.showView(view);
      if (anchor) setTimeout(function () { var n = $(anchor); if (n) n.scrollIntoView({ block: 'start' }); }, 60);
    };
  }
  function row(title, meta, onclick, cls) {
    var b = el('button', 'today-row' + (cls ? ' ' + cls : ''));
    b.appendChild(el('span', 'today-row-title', title));
    if (meta) b.appendChild(el('span', 'meta', meta));
    b.onclick = onclick;
    return b;
  }
  function block(title, more, onMore) {
    var s = el('section', 'today-block');
    var h = el('div', 'src-head');
    h.appendChild(el('h2', null, title));
    if (more) { var a = el('button', 'ghost small', more); a.onclick = onMore; h.appendChild(a); }
    s.appendChild(h);
    return s;
  }

  // ------------------------------------------------------------------ per cominciare
  async function steps() {
    var Model = window.SociusModel, Senso = window.SociusSenso, Voce = window.SociusDettatura;
    var cfg = Model ? Model.load() : null;
    var zot = null;
    try { zot = await S.kvGet('zotero'); } catch (e) { zot = null; }
    return [
      { name: 'Le cartelle dei tuoi testi', why: 'Word su OneDrive, note: Socius le legge e non le modifica.', done: S.state.sources.length > 0, must: true, label: 'Aggiungi', run: go('fonti') },
      { name: 'Il vault di Obsidian', why: 'Lì Socius scrive riflessioni, pezzi, scadenze e mappe, nella sola cartella Socius.', done: !!(V && V.name), must: true, label: 'Scegli', run: async function () { if (V && await V.choose()) draw(); } },
      { name: 'Il modello linguistico', why: 'Per le obiezioni del Contraddittore e le proposte delle mappe: LM Studio sul PC oppure un servizio con chiave.', done: !!(cfg && cfg[cfg.provider] && cfg[cfg.provider].model), must: true, label: 'Imposta', run: go('modello') },
      { name: 'Zotero', why: 'Per verificare le citazioni sulle tue evidenziazioni.', done: !!zot, label: 'Collega', run: go('schedario', 's-conn') },
      { name: 'La ricerca per significato', why: 'Ritrova un\'idea anche quando è scritta con altre parole.', done: !!(Senso && Senso.on), label: 'Attiva', run: go('modello', 'set-senso') },
      { name: 'La dettatura', why: 'Un microfono accanto a ogni campo, in più lingue.', done: !!(Voce && Voce.config.engine), label: 'Scegli', run: go('modello', 'set-voce') }
    ];
  }

  function startCard(list) {
    var missing = list.filter(function (s) { return !s.done; });
    var must = missing.filter(function (s) { return s.must; });
    var hidden = false;
    try { hidden = localStorage.getItem('socius.avvio') === 'nascosto'; } catch (e) { hidden = false; }
    if (!missing.length || (hidden && !must.length)) return null;
    var card = el('div', 'card today-start');
    var head = el('div', 'src-head');
    head.appendChild(el('h2', null, must.length ? 'Per cominciare' : 'Da completare, se vuoi'));
    var right = el('div', 'src-tools');
    right.appendChild(el('span', 'meta', (list.length - missing.length) + ' su ' + list.length));
    if (!must.length) {
      var hide = el('button', 'ghost small', 'Nascondi');
      hide.onclick = function () { try { localStorage.setItem('socius.avvio', 'nascosto'); } catch (e) { /* non conservato */ } card.remove(); };
      right.appendChild(hide);
    }
    head.appendChild(right);
    card.appendChild(head);
    list.forEach(function (s) {
      var r = el('div', 'start-row' + (s.done ? ' done' : ''));
      r.appendChild(el('span', 'start-mark', s.done ? '✓' : ''));
      var t = el('div', 'start-text');
      t.appendChild(el('div', 'start-name', s.name + (s.must ? '' : ' — facoltativo')));
      t.appendChild(el('div', 'meta', s.why));
      r.appendChild(t);
      if (!s.done) { var b = el('button', s.must ? 'small' : 'ghost small', s.label); b.onclick = s.run; r.appendChild(b); }
      card.appendChild(r);
    });
    return card;
  }

  // ------------------------------------------------------------------ dati dal vault
  async function vaultData() {
    var out = { state: 'none', due: [], inbox: [], pieces: [] };
    if (!V) return out;
    try { await V.load(); } catch (e) { return out; }
    if (!V.name) return out;
    if (!V.ready) { out.state = 'ask'; return out; }
    out.state = 'ready';
    var C = window.SociusCruscotto, O = window.SociusOfficina;
    try { if (C) out.due = (await C.collect()).filter(function (i) { return !i.done; }); } catch (e) { /* cartelle non ancora create */ }
    try { out.inbox = (await V.listNotes(await V.dir('inbox', false))).sort(function (a, b) { return b.mtime - a.mtime; }); } catch (e) { /* nessuna nota in arrivo */ }
    try {
      if (O) out.pieces = (await V.listNotes(await V.dir('pezzi', false))).filter(function (n) { return /\.md$/i.test(n.name); }).map(function (n) { var p = O.parse(n.name, n.text); p.mtime = n.mtime; return p; });
    } catch (e) { /* nessun pezzo */ }
    return out;
  }

  // ------------------------------------------------------------------ pagina
  async function draw() {
    var my = ++turn;
    var data = await vaultData();     // prima il vault: è qui che si rilegge quale cartella era stata scelta
    var projects = null;
    try { projects = window.SociusProgetti ? await window.SociusProgetti.today() : null; } catch (e) { projects = null; }
    var list = await steps();
    if (my !== turn) return;
    var C = window.SociusCruscotto, O = window.SociusOfficina;
    var keepQ = $('t-q') ? $('t-q').value : '';
    root.textContent = '';

    var now = new Date();
    var date = now.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
    root.appendChild(el('h1', null, date.charAt(0).toUpperCase() + date.slice(1)));
    var n = S.state.docs.length;
    root.appendChild(el('p', 'lead', n ? S.plural(n, 'testo', 'testi') + ' a portata di mano.' : 'Ancora nessun testo indicizzato.'));

    var bar = el('div', 'searchbar');
    var q = document.createElement('input'); q.type = 'search'; q.id = 't-q'; q.autocomplete = 'off'; q.spellcheck = false; q.value = keepQ;
    q.placeholder = 'Dove ne ho già scritto? Un tema, un nome, una formula';
    var find = el('button', null, 'Cerca');
    var search = function () { var v = q.value.trim(); if (!v) return; S.showView('memoria'); $('q').value = v; $('q').dispatchEvent(new Event('input')); };
    q.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') search(); });
    find.onclick = search;
    bar.appendChild(q); bar.appendChild(find);
    root.appendChild(bar);

    var acts = el('div', 'actions today-actions');
    [['Scrivi una riflessione', function () { S.showView('zibaldone'); setTimeout(function () { var t = $('z-text'); if (t && t.offsetParent) t.focus(); }, 250); }],
     ['Metti alla prova una tesi', function () { S.showView('contraddittore'); setTimeout(function () { $('c-text').focus(); }, 50); }],
     ['Nuova mappa', function () { S.showView('mappe'); setTimeout(function () { var b = $('m-new'); if (b && b.offsetParent) b.click(); }, 300); }],
     ['Controlla un testo nuovo', function () { S.showView('memoria'); if ($('rep-panel').hidden) $('rep-open').click(); }]
    ].forEach(function (a) { var b = el('button', 'ghost', a[0]); b.onclick = a[1]; acts.appendChild(b); });
    root.appendChild(acts);

    var start = startCard(list);
    var urgent = list.some(function (s) { return s.must && !s.done; });
    if (start && urgent) root.appendChild(start);        // finché manca l'essenziale sta in cima; poi scende in fondo

    if (data.state === 'ask') {
      var ask = el('div', 'card warn');
      ask.appendChild(document.createTextNode('Per vedere scadenze, note in arrivo e pezzi va riconfermato l\'accesso al vault «' + V.name + '». '));
      var rb = el('button', 'small', 'Riconferma l\'accesso');
      rb.onclick = async function () { await V.regrant(); draw(); };
      ask.appendChild(rb);
      root.appendChild(ask);
    }

    if (projects) root.appendChild(projects);

    var grid = el('div', 'today-grid');

    // scadenze
    var b1 = block('Scadenze', 'Tutte', go('cruscotto'));
    if (data.state !== 'ready') b1.appendChild(el('p', 'meta', 'Compaiono qui quando il vault è collegato.'));
    else {
      var near = data.due.map(function (i) { i.days = C.daysTo(i.due); return i; }).filter(function (i) { return i.days <= 14; }).sort(function (a, b) { return a.days - b.days; });
      if (!near.length) b1.appendChild(el('p', 'meta', data.due.length ? 'Niente nei prossimi quattordici giorni. ' + S.plural(data.due.length, 'scadenza aperta', 'scadenze aperte') + ' più avanti.' : 'Nessuna scadenza aperta.'));
      near.slice(0, 6).forEach(function (i) { b1.appendChild(row(i.title, C.when(i.days), go('cruscotto'), i.days < 0 ? 'late' : i.days <= 2 ? 'soon' : '')); });
      if (near.length > 6) b1.appendChild(el('p', 'meta', 'e altre ' + (near.length - 6) + '.'));
    }
    grid.appendChild(b1);

    // pezzi in lavorazione
    var b2 = block('In lavorazione', 'Officina', go('officina'));
    if (data.state !== 'ready') b2.appendChild(el('p', 'meta', 'I pezzi dell\'Officina compaiono qui quando il vault è collegato.'));
    else {
      var open = data.pieces.map(function (p) {
        var todo = O.STAGES.filter(function (s) { return p.stages[s.key] === 'da fare' || p.stages[s.key] === 'in corso'; });
        var doing = O.STAGES.filter(function (s) { return p.stages[s.key] === 'in corso'; });
        p.next = (doing[0] || todo[0] || {}).label || ''; p.doing = doing.length; p.todo = todo.length;
        return p;
      }).filter(function (p) { return p.todo; }).sort(function (a, b) { return (b.doing - a.doing) || (b.mtime - a.mtime); });
      if (!open.length) b2.appendChild(el('p', 'meta', data.pieces.length ? 'Tutti i pezzi sono completi.' : 'Nessun pezzo ancora.'));
      open.slice(0, 5).forEach(function (p) { b2.appendChild(row(p.title, (p.doing ? 'in corso: ' : 'manca: ') + p.next, go('officina'))); });
      if (open.length > 5) b2.appendChild(el('p', 'meta', 'e altri ' + (open.length - 5) + '.'));
    }
    grid.appendChild(b2);

    // da raccogliere
    var b3 = block('Da raccogliere', 'Zibaldone', go('zibaldone'));
    if (data.state !== 'ready') b3.appendChild(el('p', 'meta', 'Le note prese dal telefono compaiono qui quando il vault è collegato.'));
    else if (!data.inbox.length) b3.appendChild(el('p', 'meta', 'Nessuna nota in attesa in Socius/inbox.'));
    else {
      data.inbox.slice(0, 4).forEach(function (nt) { b3.appendChild(row(nt.name.replace(/\.(md|txt)$/i, ''), S.fmtDate(nt.mtime), go('zibaldone'))); });
      if (data.inbox.length > 4) b3.appendChild(el('p', 'meta', 'e altre ' + (data.inbox.length - 4) + '.'));
    }
    grid.appendChild(b3);

    // riprendi
    var b4 = block('Riprendi', '', null);
    var lastMap = '';
    try { lastMap = localStorage.getItem('socius.mappa') || ''; } catch (e) { lastMap = ''; }
    if (lastMap && data.state === 'ready') b4.appendChild(row(lastMap.replace(/\.canvas$/i, ''), 'mappa', go('mappe')));
    var recent = S.state.docs.filter(function (d) { return d.path.indexOf('Socius/') !== 0; }).sort(function (a, b) { return (b.mtime || 0) - (a.mtime || 0); }).slice(0, 6);
    recent.forEach(function (d) { b4.appendChild(row(d.name, S.fmtDate(d.mtime), function () { S.openReader(d, [], 0, []); })); });
    if (!recent.length && !lastMap) b4.appendChild(el('p', 'meta', 'Gli ultimi testi su cui hai lavorato compariranno qui.'));
    grid.appendChild(b4);

    root.appendChild(grid);
    if (start && !urgent) { start.classList.add('after'); root.appendChild(start); }
  }

  S.onShow.oggi = draw;
  S.onIndex.push(function () { if (!root.hidden) draw(); });
  window.SociusOggi = { draw: draw };
})();
