/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — Cruscotto: tutte le scadenze in una vista.
   Tre provenienze: le note in Socius/scadenze (create da qui), i pezzi dell'Officina con una scadenza
   e le note del vault indicizzate che hanno «scadenza: AAAA-MM-GG» nell'intestazione. */
(function () {
  'use strict';

  var S = window.Socius, V = window.SociusVault;
  if (!S || !V || !document.getElementById('view-cruscotto')) return;
  var $ = function (id) { return document.getElementById(id); };
  var el = S.el;
  var TYPES = ['consegna', 'prefazione', 'intervento', 'tesi', 'altro'];
  var DONE = { 'fatta': 1, 'fatto': 1, 'completata': 1, 'completato': 1, 'chiusa': 1, 'chiuso': 1 };
  var STAGES = (window.SociusOfficina && window.SociusOfficina.STAGES) || [];

  var items = [];

  function msg(cls, text) { var m = $('d-msg'); m.className = 'progress ' + (cls || ''); m.textContent = text || ''; }
  function isDate(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v); }
  function toDate(v) { var p = v.split('-'); return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])); }
  function daysTo(v) {
    var now = new Date(); var t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((toDate(v) - t0) / 86400000);
  }
  function when(n) {
    if (n === 0) return 'oggi';
    if (n === 1) return 'domani';
    if (n === -1) return 'scaduta ieri';
    return n > 0 ? 'tra ' + n + ' giorni' : 'scaduta da ' + (-n) + ' giorni';
  }
  function fmt(v) { return toDate(v).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); }

  // ------------------------------------------------------------------ raccolta
  async function collect() {
    var out = [];
    // 1. note dedicate
    var d = await V.dir('scadenze', true);
    (await V.listNotes(d)).forEach(function (n) {
      if (!/\.md$/i.test(n.name)) return;
      var f = V.front(n.text);
      var due = f.get('scadenza');
      if (!isDate(due)) return;
      out.push({ origin: 'scadenza', file: n.name, front: f, title: f.get('titolo') || n.name.replace(/\.md$/i, ''), due: due, type: f.get('tipo') || 'altro', project: f.get('progetto'), done: !!DONE[f.get('stato').toLowerCase()] });
    });
    // 2. pezzi dell'Officina
    try {
      var pz = await V.dir('pezzi', false);
      (await V.listNotes(pz)).forEach(function (n) {
        var f = V.front(n.text);
        var due = f.get('scadenza');
        if (!isDate(due)) return;
        var open = STAGES.filter(function (s) { var v = f.get(s.key).toLowerCase(); return v === '' || v === 'da fare' || v === 'in corso'; }).map(function (s) { return s.label; });
        out.push({ origin: 'pezzo', title: f.get('titolo') || n.name.replace(/\.md$/i, ''), due: due, type: 'pezzo', project: '', done: !open.length, detail: open.length ? 'Manca: ' + open.join(', ') : '' });
      });
    } catch (e) { /* nessun pezzo ancora */ }
    // 3. note di progetto indicizzate
    S.state.docs.forEach(function (doc) {
      if (doc.ext !== 'md' || doc.path.indexOf('Socius/') === 0 || doc.text.slice(0, 4).replace('\uFEFF', '').indexOf('---') !== 0) return;
      var f = V.front(doc.text);
      var due = f.get('scadenza');
      if (!isDate(due)) return;
      out.push({ origin: 'nota', doc: doc, title: f.get('titolo') || doc.name, due: due, type: f.get('tipo') || 'nota', project: f.get('progetto'), done: !!DONE[f.get('stato').toLowerCase()] });
    });
    return out;
  }

  // ------------------------------------------------------------------ vista
  function render() {
    var box = $('d-list');
    box.textContent = '';
    var showDone = $('d-done').checked;
    var list = items.filter(function (i) { return showDone || !i.done; }).sort(function (a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : a.title.localeCompare(b.title, 'it'); });
    var open = items.filter(function (i) { return !i.done; });
    var late = open.filter(function (i) { return daysTo(i.due) < 0; }).length;
    var week = open.filter(function (i) { var n = daysTo(i.due); return n >= 0 && n <= 7; }).length;
    $('d-summary').textContent = open.length ? S.plural(open.length, 'scadenza aperta', 'scadenze aperte') + ': ' + late + ' in ritardo, ' + week + ' entro sette giorni.' : 'Nessuna scadenza aperta.';

    var projects = {};
    items.forEach(function (i) { if (i.project) projects[i.project] = 1; });
    var dl = $('d-projects'); dl.textContent = '';
    Object.keys(projects).sort().forEach(function (p) { var o = document.createElement('option'); o.value = p; dl.appendChild(o); });

    var groups = [
      { title: 'In ritardo', cls: 'ko', test: function (n) { return n < 0; } },
      { title: 'Entro sette giorni', cls: 'warnt', test: function (n) { return n >= 0 && n <= 7; } },
      { title: 'Entro trenta giorni', cls: '', test: function (n) { return n > 7 && n <= 30; } },
      { title: 'Più avanti', cls: '', test: function (n) { return n > 30; } }
    ];
    groups.forEach(function (g) {
      var rows = list.filter(function (i) { return g.test(daysTo(i.due)); });
      if (!rows.length) return;
      box.appendChild(el('h2', 'sect ' + g.cls, g.title));
      rows.forEach(function (i) {
        var n = daysTo(i.due);
        var card = el('div', 'card due' + (i.done ? ' is-done' : ''));
        var head = el('div', 'src-head');
        var left = el('div');
        left.appendChild(el('span', 'pill', i.type));
        left.appendChild(el('span', 'src-name', i.title));
        head.appendChild(left);
        var tools = el('div', 'src-tools');
        if (i.origin === 'scadenza') {
          var date = document.createElement('input');
          date.type = 'date'; date.className = 'small'; date.value = i.due; date.title = 'Sposta la scadenza';
          date.onchange = function () { if (isDate(date.value)) update(i, 'scadenza', date.value); };
          tools.appendChild(date);
          var b = el('button', 'ghost small', i.done ? 'Riapri' : 'Fatta');
          b.onclick = function () { update(i, 'stato', i.done ? 'aperta' : 'fatta'); };
          tools.appendChild(b);
        } else if (i.origin === 'pezzo') {
          var o = el('button', 'ghost small', 'Apri l\'Officina');
          o.onclick = function () { S.showView('officina'); };
          tools.appendChild(o);
        } else {
          var r = el('button', 'ghost small', 'Apri la nota');
          r.onclick = function () { S.openReader(i.doc, [], 0, []); };
          tools.appendChild(r);
        }
        head.appendChild(tools);
        card.appendChild(head);
        var line = fmt(i.due) + ' — ' + (i.done ? 'fatta' : when(n)) + (i.project ? ' · ' + i.project : '') + (i.detail ? ' · ' + i.detail : '');
        card.appendChild(el('div', 'meta ' + (i.done ? '' : n < 0 ? 'ko' : n <= 7 ? 'warnt' : ''), line));
        box.appendChild(card);
      });
    });
  }

  async function update(item, key, value) {
    try {
      V.setField(item.front.fields, key, value);
      var d = await V.dir('scadenze', true);
      await V.writeNote(d, item.file, V.frontText(item.front.fields, item.front.body));
      msg('', '');
      await refresh();
    } catch (e) { msg('ko', 'Non salvato: ' + S.errText(e)); }
  }

  async function refresh() {
    var blocked = V.setupCard($('d-setup'), 'Per usare il Cruscotto indica il vault di Obsidian. Le scadenze sono note nella cartella Socius/scadenze: Socius scrive soltanto dentro Socius.', refresh);
    $('d-main').hidden = blocked;
    if (blocked) return;
    try { items = await collect(); render(); }
    catch (e) { msg('ko', 'Scadenze non leggibili: ' + S.errText(e)); }
  }

  async function add() {
    var title = $('d-title').value.trim(), due = $('d-date').value;
    if (!title) { msg('warnt', 'Scrivi che cosa scade.'); return; }
    if (!isDate(due)) { msg('warnt', 'Indica la data.'); return; }
    try {
      var d = await V.dir('scadenze', true);
      var base = due + ' ' + V.safeName(title), name = base + '.md', k = 2;
      while (await V.exists(d, name)) { name = base + ' ' + k + '.md'; k++; }
      var fields = [];
      V.setField(fields, 'tipo', $('d-type').value);
      V.setField(fields, 'titolo', title);
      V.setField(fields, 'scadenza', due);
      V.setField(fields, 'progetto', $('d-project').value.trim());
      V.setField(fields, 'stato', 'aperta');
      await V.writeNote(d, name, V.frontText(fields, '\n'));
      $('d-title').value = ''; $('d-date').value = ''; $('d-project').value = ''; $('d-type').selectedIndex = 0;
      msg('ok', 'Aggiunta: Socius/scadenze/' + name);
      await refresh();
    } catch (e) { msg('ko', 'Scadenza non creata: ' + S.errText(e)); }
  }

  var sel = $('d-type');
  TYPES.forEach(function (t) { sel.appendChild(new Option(t, t)); });
  $('d-add').onclick = add;
  $('d-done').onchange = render;
  S.onShow.cruscotto = function () { V.load().then(refresh); };
  window.SociusCruscotto = { collect: collect, daysTo: daysTo, when: when };
})();
