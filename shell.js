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
    { name: 'Cambia tema', hint: 'chiaro, scuro, come il sistema', run: nextTheme },
    { name: 'Informazioni e licenza', hint: '', run: function () { $('brand').click(); } }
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
