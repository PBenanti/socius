/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — Officina: lo stato di ogni pezzo lungo la filiera.
   Ogni pezzo è una nota Markdown in Socius/pezzi nel vault: le tappe stanno nell'intestazione della nota,
   il resto della nota è libero e si scrive in Obsidian. */
(function () {
  'use strict';

  var S = window.Socius, Core = window.SociusCore, V = window.SociusVault;
  if (!S || !V || !document.getElementById('view-officina')) return;
  var $ = function (id) { return document.getElementById(id); };
  var el = S.el;

  var STAGES = [
    { key: 'idea', label: 'Idea' },
    { key: 'op-ed', label: 'Op-ed' },
    { key: 'substack', label: 'Substack' },
    { key: 'podcast', label: 'Podcast' },
    { key: 'podcast-en', label: 'Podcast EN' },
    { key: 'linkedin', label: 'LinkedIn' }
  ];
  var STATES = ['da fare', 'in corso', 'fatto', 'non previsto'];
  var CLS = { 'da fare': 'sg-todo', 'in corso': 'sg-doing', 'fatto': 'sg-done', 'non previsto': 'sg-skip' };

  var pieces = [];

  function msg(cls, text) { var m = $('o-msg'); m.className = 'progress ' + (cls || ''); m.textContent = text || ''; }
  function pad(n) { return String(n).padStart(2, '0'); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  // ------------------------------------------------------------------ nota ↔ pezzo
  /* Intestazione semplice: righe «chiave: valore» tra due righe di tre trattini. Le chiavi sconosciute sono conservate. */
  function parse(name, text) {
    var m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
    var fields = [], body = text;
    if (m) {
      body = text.slice(m[0].length);
      m[1].split(/\r?\n/).forEach(function (line) {
        var k = /^([^:#\s][^:]*):\s*(.*)$/.exec(line);
        if (k) fields.push([k[1].trim(), unquote(k[2].trim())]); else if (line.trim()) fields.push([null, line]);
      });
    }
    var get = function (key) { for (var i = 0; i < fields.length; i++) if (fields[i][0] === key) return fields[i][1]; return ''; };
    var stages = {};
    STAGES.forEach(function (s) { var v = get(s.key).toLowerCase(); stages[s.key] = STATES.indexOf(v) !== -1 ? v : 'da fare'; });
    return { file: name, fields: fields, body: body, title: get('titolo') || name.replace(/\.md$/i, ''), created: get('creato'), due: /^\d{4}-\d{2}-\d{2}$/.test(get('scadenza')) ? get('scadenza') : '', stages: stages };
  }

  /* I valori con due punti o altri segni di YAML vanno tra virgolette, altrimenti Obsidian non legge l'intestazione. */
  function unquote(v) {
    if (v.length >= 2 && v[0] === '"' && v[v.length - 1] === '"') return v.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    return v;
  }
  function quote(v) {
    if (/^[\p{L}\p{N}][^:#"'\[\]{}|>&*!%@`]*$/u.test(v) && !/\s$/.test(v)) return v;
    return '"' + v.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  }

  function serialize(p) {
    var set = function (key, value) {
      for (var i = 0; i < p.fields.length; i++) if (p.fields[i][0] === key) { if (value === null) p.fields.splice(i, 1); else p.fields[i][1] = value; return; }
      if (value !== null) p.fields.push([key, value]);
    };
    set('tipo', 'pezzo');
    set('titolo', p.title);
    if (p.created) set('creato', p.created);
    set('scadenza', p.due || null);
    STAGES.forEach(function (s) { set(s.key, p.stages[s.key]); });
    var head = p.fields.map(function (f) { return f[0] === null ? f[1] : f[0] + ': ' + quote(f[1]); }).join('\n');
    return '---\n' + head + '\n---\n' + (p.body.replace(/^\r?\n*/, '\n'));
  }

  async function save(p) {
    var d = await V.dir('pezzi', true);
    await V.writeNote(d, p.file, serialize(p));
  }

  // ------------------------------------------------------------------ versioni esistenti
  /* File indicizzati il cui nome contiene le parole del titolo: sono le versioni del pezzo già sul disco. */
  function versions(p) {
    var words = (Core.normalize(p.title).match(/[\p{L}\p{N}]+/gu) || []).filter(function (w) { return w.length >= 4; });
    if (!words.length) return [];
    var need = Math.max(Math.min(2, words.length), Math.ceil(words.length * 0.6));
    return S.state.docs.filter(function (d) {
      if (d.path.indexOf('Socius/') === 0) return false;
      var n = 0;
      for (var i = 0; i < words.length; i++) if (d.nameNorm.indexOf(words[i]) !== -1) n++;
      return n >= need;
    }).sort(function (a, b) { return (b.mtime || 0) - (a.mtime || 0); }).slice(0, 6);
  }

  // ------------------------------------------------------------------ vista
  function missing(p) { return STAGES.filter(function (s) { return p.stages[s.key] === 'da fare' || p.stages[s.key] === 'in corso'; }); }

  function render() {
    var box = $('o-list');
    box.textContent = '';
    var hideDone = $('o-hide').checked;
    var list = pieces.slice().sort(function (a, b) {
      var ma = missing(a).length ? 0 : 1, mb = missing(b).length ? 0 : 1;
      if (ma !== mb) return ma - mb;
      if ((a.due || '9') !== (b.due || '9')) return (a.due || '9') < (b.due || '9') ? -1 : 1;
      return (b.created || '') < (a.created || '') ? -1 : 1;
    });
    var open = pieces.filter(function (p) { return missing(p).length; }).length;
    $('o-summary').textContent = pieces.length ? S.plural(pieces.length, 'pezzo', 'pezzi') + ', ' + open + (open === 1 ? ' aperto' : ' aperti') + '.' : 'Nessun pezzo. Aggiungi il primo qui sopra.';

    list.forEach(function (p) {
      var miss = missing(p);
      if (hideDone && !miss.length) return;
      var card = el('div', 'card pezzo');
      var head = el('div', 'src-head');
      head.appendChild(el('span', 'src-name', p.title));
      var due = document.createElement('input');
      due.type = 'date'; due.className = 'small'; due.value = p.due; due.title = 'Scadenza';
      due.onchange = async function () {
        p.due = due.value;
        try { await save(p); msg('', ''); } catch (e) { msg('ko', 'Non salvato: ' + S.errText(e)); }
        render();
      };
      head.appendChild(due);
      card.appendChild(head);

      var row = el('div', 'stages');
      STAGES.forEach(function (s) {
        var st = p.stages[s.key];
        var chip = el('button', 'stage ' + CLS[st], s.label);
        chip.title = s.label + ': ' + st + ' — premi per cambiare';
        chip.onclick = async function () {
          var before = p.stages[s.key];
          p.stages[s.key] = STATES[(STATES.indexOf(before) + 1) % STATES.length];
          try { await save(p); msg('', ''); }
          catch (e) { p.stages[s.key] = before; msg('ko', 'Non salvato: ' + S.errText(e)); }
          render();
        };
        row.appendChild(chip);
      });
      card.appendChild(row);

      var doing = miss.filter(function (s) { return p.stages[s.key] === 'in corso'; }).map(function (s) { return s.label; });
      var todo = miss.filter(function (s) { return p.stages[s.key] === 'da fare'; }).map(function (s) { return s.label; });
      var line = !miss.length ? 'Filiera completa.' : (doing.length ? 'In corso: ' + doing.join(', ') + '. ' : '') + (todo.length ? 'Manca: ' + todo.join(', ') + '.' : '');
      card.appendChild(el('div', 'meta', line + (p.created ? ' Creato il ' + S.fmtDate(new Date(p.created + 'T12:00').getTime()) + '.' : '')));

      var vs = versions(p);
      if (vs.length) {
        var vbox = el('div', 'versions');
        vbox.appendChild(el('span', 'meta', 'File con questo titolo: '));
        vs.forEach(function (d) {
          var src = S.sourceById(d.sourceId);
          var b = el('button', 'ref', d.name + '.' + d.ext);
          b.title = (src ? src.label + ' · ' : '') + d.path + ' · ' + S.fmtDate(d.mtime);
          b.onclick = function () { S.openReader(d, [], 0, []); };
          vbox.appendChild(b);
        });
        card.appendChild(vbox);
      }
      var note = p.body.trim();
      if (note) card.appendChild(el('div', 'note-body', note.length > 300 ? note.slice(0, 300) + '…' : note));
      box.appendChild(card);
    });
  }

  async function refresh() {
    var blocked = V.setupCard($('o-setup'), 'Per usare l\'Officina indica il vault di Obsidian. Ogni pezzo è una nota nella cartella Socius/pezzi: Socius scrive soltanto dentro Socius.', refresh);
    $('o-main').hidden = blocked;
    if (blocked) return;
    try {
      var d = await V.dir('pezzi', true);
      var notes = await V.listNotes(d);
      pieces = notes.filter(function (n) { return /\.md$/i.test(n.name); }).map(function (n) { return parse(n.name, n.text); });
      render();
    } catch (e) { msg('ko', 'Cartella Socius/pezzi non raggiungibile: ' + S.errText(e)); }
  }

  /* Crea un pezzo nuovo; `body` è il corpo della nota. Restituisce il nome del file. */
  async function create(title, body, fixedName) {
    var name = fixedName;
    if (!name) {
      await V.load();
      if (!V.ready) throw new Error('il vault non è accessibile');
      var d = await V.dir('pezzi', true);
      var base = V.safeName(title), k = 2;
      name = base + '.md';
      while (await V.exists(d, name)) { name = base + ' ' + k + '.md'; k++; }
    }
    var p = { file: name, fields: [], body: '\n' + (body ? body.replace(/\s+$/, '') + '\n' : ''), title: title, created: today(), due: '', stages: {} };
    STAGES.forEach(function (s) { p.stages[s.key] = 'da fare'; });
    p.stages.idea = 'fatto';
    await save(p);
    return name;
  }

  async function add() {
    var title = $('o-title').value.trim();
    if (!title) { msg('warnt', 'Scrivi il titolo o il tema del pezzo.'); return; }
    try {
      var d = await V.dir('pezzi', true);
      var base = V.safeName(title), name = base + '.md', k = 2;
      while (await V.exists(d, name)) { name = base + ' ' + k + '.md'; k++; }
      await create(title, '', name);
      $('o-title').value = '';
      msg('ok', 'Creato: Socius/pezzi/' + name);
      await refresh();
    } catch (e) { msg('ko', 'Pezzo non creato: ' + S.errText(e)); }
  }

  $('o-add').onclick = add;
  $('o-title').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') add(); });
  $('o-hide').onchange = render;
  S.onShow.officina = function () { V.load().then(refresh); };

  window.SociusOfficina = { parse: parse, serialize: serialize, versions: versions, create: create, STAGES: STAGES };
})();
