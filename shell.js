/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — cornice dell'app: tema, tavolozza dei comandi, larghezza del margine, scorciatoie da tastiera. */
(function () {
  'use strict';

  var S = window.Socius, Core = window.SociusCore;
  if (!S) return;
  var $ = function (id) { return document.getElementById(id); };
  var el = S.el;

  $('version').textContent = 'Versione ' + S.version;

  // ------------------------------------------------------------------ tema
  var THEMES = ['auto', 'light', 'dark'];
  var THEME_NAME = { auto: 'Tema: come il sistema', light: 'Tema: chiaro', dark: 'Tema: scuro' };
  function getTheme() { try { var t = localStorage.getItem('socius.theme'); return THEMES.indexOf(t) !== -1 ? t : 'auto'; } catch (e) { return 'auto'; } }
  function applyTheme(t) {
    if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('socius.theme', t); } catch (e) { /* preferenza non conservata */ }
    $('theme').textContent = THEME_NAME[t];
  }
  function nextTheme() { applyTheme(THEMES[(THEMES.indexOf(getTheme()) + 1) % THEMES.length]); }
  $('theme').onclick = nextTheme;
  applyTheme(getTheme());

  // ------------------------------------------------------------------ larghezza del margine
  try { var saved = Number(localStorage.getItem('socius.dock')); if (saved >= 340) document.documentElement.style.setProperty('--dock-w', saved + 'px'); } catch (e) { /* larghezza predefinita */ }
  var grip = $('dock-grip');
  grip.addEventListener('pointerdown', function (ev) {
    grip.setPointerCapture(ev.pointerId);
    grip.classList.add('drag');
    var w = 0;
    function move(e) {
      w = Math.max(340, Math.min(Math.round(window.innerWidth * 0.72), window.innerWidth - e.clientX));
      document.documentElement.style.setProperty('--dock-w', w + 'px');
    }
    function up() {
      grip.classList.remove('drag');
      grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up);
      if (w) { try { localStorage.setItem('socius.dock', String(w)); } catch (e) { /* non conservata */ } }
    }
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
    grip.addEventListener('pointercancel', up);
  });

  // ------------------------------------------------------------------ disposizioni: due sezioni affiancate
  var PRESETS = [
    { name: 'Scrittura', a: 'zibaldone', b: 'memoria', hint: 'Zibaldone e Memoria dell\'opera' },
    { name: 'Verifica', a: 'schedario', b: 'memoria', hint: 'Schedario e Memoria dell\'opera' },
    { name: 'Studio', a: 'mappe', b: 'contraddittore', hint: 'Mappe e Contraddittore' }
  ];
  function customs() { try { var v = JSON.parse(localStorage.getItem('socius.disposizioni') || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function saveCustoms(list) { try { localStorage.setItem('socius.disposizioni', JSON.stringify(list)); } catch (e) { /* non conservate */ } }
  function viewName(v) { var t = document.querySelector('.tab[data-view="' + v + '"]'); return t ? t.title : v; }
  var lsel = $('layout-sel');
  function fillLayouts() {
    lsel.textContent = '';
    lsel.appendChild(new Option(S.layout.b ? viewName(S.layout.a) + ' | ' + viewName(S.layout.b) : 'Disposizione', ''));
    if (S.layout.b) lsel.appendChild(new Option('Torna a una sola sezione', 'one'));
    var g1 = document.createElement('optgroup'); g1.label = 'Affiancate';
    PRESETS.forEach(function (p, i) { g1.appendChild(new Option(p.name + ' — ' + p.hint, 'p' + i)); });
    customs().forEach(function (c, i) { g1.appendChild(new Option(c.name + ' — ' + viewName(c.a) + ' e ' + viewName(c.b), 'c' + i)); });
    lsel.appendChild(g1);
    var g2 = document.createElement('optgroup'); g2.label = 'Le tue';
    if (S.layout.b) g2.appendChild(new Option('Salva questa disposizione…', 'save'));
    customs().forEach(function (c, i) { g2.appendChild(new Option('Dimentica «' + c.name + '»', 'd' + i)); });
    if (g2.children.length) lsel.appendChild(g2);
    lsel.value = '';
  }
  function pickLayout(v) {
    if (v === 'one') S.closeSplit();
    else if (v[0] === 'p') { var p = PRESETS[Number(v.slice(1))]; S.setLayout(p.a, p.b, 0.5); }
    else if (v[0] === 'c') { var c = customs()[Number(v.slice(1))]; if (c) S.setLayout(c.a, c.b, c.ratio); }
    else if (v[0] === 'd') { var l = customs(); l.splice(Number(v.slice(1)), 1); saveCustoms(l); }
    else if (v === 'save' && S.layout.b) {
      var name = (window.prompt('Nome della disposizione', viewName(S.layout.a) + ' e ' + viewName(S.layout.b)) || '').trim();
      if (name) { var all = customs().filter(function (x) { return x.name !== name; }); all.push({ name: name, a: S.layout.a, b: S.layout.b, ratio: S.layout.ratio }); saveCustoms(all); }
    }
    fillLayouts();
  }
  lsel.onchange = function () { var v = lsel.value; if (v) pickLayout(v); };
  S.onLayout.push(fillLayouts);
  fillLayouts();

  // ------------------------------------------------------------------ tavolozza dei comandi
  var pal = $('palette'), input = $('pal-q'), list = $('pal-list');
  var items = [], sel = 0;
  var VIEWS = Array.prototype.map.call(document.querySelectorAll('.tab'), function (t) { return { name: t.title, view: t.dataset.view }; });
  var ACTIONS = [
    { name: 'Scrivi una riflessione', hint: 'Zibaldone', run: function () { S.showView('zibaldone'); setTimeout(function () { var t = $('z-text'); if (t && t.offsetParent) t.focus(); }, 250); } },
    { name: 'Controlla un testo nuovo', hint: 'Memoria dell\'opera', run: function () { S.showView('memoria'); if ($('rep-panel').hidden) $('rep-open').click(); } },
    { name: 'Metti alla prova una tesi', hint: 'Contraddittore', run: function () { S.showView('contraddittore'); setTimeout(function () { $('c-text').focus(); }, 50); } },
    { name: 'Verifica le citazioni di un manoscritto', hint: 'Schedario', run: function () { S.showView('schedario'); } },
    { name: 'Aggiungi una scadenza', hint: 'Cruscotto', run: function () { S.showView('cruscotto'); } },
    { name: 'Apri le mappe', hint: 'idee, concetti, argomenti', run: function () { S.showView('mappe'); } },
    { name: 'Apri il grafo', hint: 'in una seconda finestra', run: function () { if (S.openGraph) S.openGraph(); } },
    { name: 'Detta nel campo in cui stai scrivendo', hint: 'Ctrl M', run: function () { if (window.SociusDettatura) setTimeout(window.SociusDettatura.toggle, 80); } },
    { name: 'Cerca per significato', hint: 'Memoria dell\'opera', run: function () { S.showView('memoria'); var b = document.querySelector('#q-mode button[data-mode=senso]'); if (b) b.click(); } },
    { name: 'Guida a questa sezione', hint: 'F1', run: function () { if (S.help) S.help(S.layout[S.layout.focus]); } },
    { name: 'Torna a una sola sezione', hint: 'chiude l\'affiancamento', run: function () { S.closeSplit(); } },
    { name: 'Cambia tema', hint: 'chiaro, scuro, come il sistema', run: nextTheme },
    { name: 'Informazioni e licenza', hint: '', run: function () { $('g-about').click(); } },
    { name: 'Verifiche tecniche', hint: 'pagina di servizio', run: function () { location.href = 'verifiche.html?da=' + S.layout[S.layout.focus]; } }
  ];

  function build() {
    var raw = input.value.trim();
    var q = Core.normalize(raw);
    var words = q.split(/\s+/).filter(Boolean);
    var hit = function (name) { var n = Core.normalize(name); return words.every(function (w) { return n.indexOf(w) !== -1; }); };
    items = [];
    if (raw.length >= 2) items.push({ label: 'Cerca «' + raw + '» nei tuoi testi', hint: 'Memoria dell\'opera', run: function () { S.showView('memoria'); $('q').value = raw; $('q').dispatchEvent(new Event('input')); } });
    VIEWS.forEach(function (v) { if (hit(v.name)) items.push({ label: v.name, hint: 'sezione', run: function () { S.showView(v.view); } }); });
    ACTIONS.forEach(function (a) { if (hit(a.name + ' ' + a.hint)) items.push({ label: a.name, hint: a.hint, run: a.run }); });
    if (words.length) {
      PRESETS.concat(customs()).forEach(function (p) { if (hit('disposizione affianca ' + p.name + ' ' + (p.hint || ''))) items.push({ label: 'Disposizione «' + p.name + '»', hint: p.hint || viewName(p.a) + ' e ' + viewName(p.b), run: function () { S.setLayout(p.a, p.b, p.ratio || 0.5); } }); });
      VIEWS.forEach(function (v) { if (hit('affianca di fianco ' + v.name)) items.push({ label: 'Affianca: ' + v.name, hint: 'apre la sezione a destra', run: function () { S.showView(v.view, 'b'); } }); });
    }
    if (words.length && q.length >= 2) {
      S.state.docs.filter(function (d) { return d.path.indexOf('Socius/inbox/') === -1 && words.every(function (w) { return d.nameNorm.indexOf(w) !== -1; }); })
        .sort(function (a, b) { return (b.mtime || 0) - (a.mtime || 0); }).slice(0, 8)
        .forEach(function (d) { var src = S.sourceById(d.sourceId); items.push({ label: d.name, hint: (src ? src.label + ', ' : '') + S.fmtDate(d.mtime), run: function () { S.openReader(d, [], 0, []); } }); });
    }
    sel = 0;
    render();
  }

  function render() {
    list.textContent = '';
    if (!items.length) { list.appendChild(el('div', 'pal-foot', 'Nessuna sezione e nessun documento con questo nome.')); return; }
    items.forEach(function (it, i) {
      var b = el('button', 'pal-item' + (i === sel ? ' sel' : ''));
      b.appendChild(el('span', 'pal-name', it.label));
      if (it.hint) b.appendChild(el('span', 'meta', it.hint));
      b.onclick = function () { choose(i); };
      b.onmousemove = function () { if (sel !== i) { sel = i; mark(); } };
      list.appendChild(b);
    });
  }
  function mark() {
    Array.prototype.forEach.call(list.children, function (n, i) { n.classList.toggle('sel', i === sel); });
    if (list.children[sel]) list.children[sel].scrollIntoView({ block: 'nearest' });
  }
  function choose(i) { var it = items[i]; if (!it) return; pal.close(); it.run(); }
  function openPalette() { if (pal.open) return; input.value = ''; build(); pal.showModal(); input.focus(); }

  input.addEventListener('input', build);
  input.addEventListener('keydown', function (ev) {
    if (ev.key === 'ArrowDown') { ev.preventDefault(); if (items.length) { sel = (sel + 1) % items.length; mark(); } }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); if (items.length) { sel = (sel - 1 + items.length) % items.length; mark(); } }
    else if (ev.key === 'Enter') { ev.preventDefault(); choose(sel); }
  });
  pal.addEventListener('click', function (ev) { if (ev.target === pal) pal.close(); });
  $('pal-open').onclick = openPalette;

  // ------------------------------------------------------------------ tastiera
  document.addEventListener('keydown', function (ev) {
    if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && ev.key.toLowerCase() === 'k') { ev.preventDefault(); openPalette(); return; }
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test((ev.target && ev.target.tagName) || '') || (ev.target && ev.target.isContentEditable);
    if (ev.key === '/' && !typing && !document.querySelector('dialog[open]')) { ev.preventDefault(); S.showView('memoria'); $('q').select(); return; }
    if (ev.key === 'Escape' && !typing && !document.querySelector('dialog[open]')) S.closeReader();
  });
})();
