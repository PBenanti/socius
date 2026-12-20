/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — azioni sul testo scelto. Ovunque si legga (un testo a margine, una risposta, una nota, la guida),
   scegliere un brano fa comparire le stesse azioni: alla mappa, allo zibaldone, cerca, metti alla prova, copia. */
(function () {
  'use strict';
  var S = window.Socius;
  if (!S) return;
  var $ = function (id) { return document.getElementById(id); };
  var el = S.el;
  var ZONES = '.reader-body, .answer, .guide, .note-body, .side-pass-text, #c-passages, #c-used, #s-results';
  var bar = el('div', 'selbar'); bar.hidden = true; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Azioni sul testo scelto');
  var picked = null;     // { text, reader: { doc, pos, len, text } | null }

  function current() {
    var sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    var r = sel.getRangeAt(0);
    var node = r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentNode;
    if (!node || !node.closest || !node.closest(ZONES)) return null;
    var text = sel.toString().replace(/\s+\n/g, '\n').trim();
    if (text.length < 3) return null;
    return { text: text, rect: r.getBoundingClientRect(), reader: S.readerSelection() };
  }

  function flash(b, t) { var old = b.textContent; b.textContent = t; setTimeout(function () { b.textContent = old; hide(); }, 1300); }
  function hide() { bar.hidden = true; picked = null; }

  var ACTIONS = [
    { label: 'Alla mappa', title: 'Aggiunge il brano al nodo scelto della mappa aperta', run: function (p, b) {
      var UI = window.SociusMappeUI;
      if (!UI) return;
      flash(b, p.reader ? UI.addQuote(p.reader.doc, p.reader, '') : UI.addQuote(null, null, p.text));
    } },
    { label: 'Allo zibaldone', title: 'Porta il brano in una nuova riflessione', run: function (p) {
      S.showView('zibaldone', 'other');
      var t = $('z-text');
      var quote = '«' + p.text + '»' + (p.reader ? ' — ' + p.reader.doc.name : '');
      t.value = (t.value.trim() ? t.value.replace(/\s+$/, '') + '\n\n' : '') + quote + '\n\n';
      t.dispatchEvent(new Event('input', { bubbles: true }));
      setTimeout(function () { if (t.offsetParent) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }, 200);
      hide();
    } },
    { label: 'Cerca nei testi', title: 'Cerca dove altro ne hai scritto', run: function (p) {
      var Senso = window.SociusSenso, bySense = !!(Senso && Senso.on);
      S.showView('memoria', 'other');
      var mode = document.querySelector('#q-mode button[data-mode=' + (bySense ? 'senso' : 'parole') + ']');
      if (mode && !mode.classList.contains('on')) mode.click();
      var words = p.text.split(/\s+/);
      $('q').value = bySense ? p.text.slice(0, 600) : (words.length > 1 ? '«' + words.slice(0, 12).join(' ') + '»' : p.text);
      $('q').dispatchEvent(new Event('input'));
      hide();
    } },
    { label: 'Metti alla prova', title: 'Porta il brano nel Contraddittore', run: function (p) {
      S.showView('contraddittore', 'other');
      $('c-text').value = p.text;
      setTimeout(function () { $('c-text').focus(); }, 60);
      hide();
    } },
    { label: 'Copia', title: 'Copia il brano', run: function (p, b) {
      (navigator.clipboard ? navigator.clipboard.writeText(p.text) : Promise.reject()).then(function () { flash(b, 'Copiato'); }, function () { document.execCommand('copy'); flash(b, 'Copiato'); });
    } }
  ];
  ACTIONS.forEach(function (a) {
    var b = el('button', null, a.label); b.type = 'button'; b.title = a.title;
    b.onclick = function () { if (picked) a.run(picked, b); };
    bar.appendChild(b);
  });
  bar.addEventListener('pointerdown', function (ev) { ev.preventDefault(); });   // la scelta del testo resta
  document.body.appendChild(bar);

  function show() {
    var c = current();
    if (!c) { hide(); return; }
    picked = c;
    bar.hidden = false;
    var w = bar.offsetWidth, h = bar.offsetHeight;
    var x = Math.max(8, Math.min(window.innerWidth - w - 8, c.rect.left + c.rect.width / 2 - w / 2));
    var y = c.rect.top - h - 8;
    if (y < 8) y = Math.min(window.innerHeight - h - 8, c.rect.bottom + 8);
    bar.style.left = x + 'px'; bar.style.top = y + 'px';
  }

  var timer = null;
  function later() { clearTimeout(timer); timer = setTimeout(show, 30); }
  document.addEventListener('mouseup', function (ev) { if (!bar.contains(ev.target)) later(); });
  document.addEventListener('keyup', function (ev) { if (ev.shiftKey || ev.key === 'Shift') later(); });
  document.addEventListener('pointerdown', function (ev) { if (!bar.hidden && !bar.contains(ev.target)) hide(); });
  document.addEventListener('scroll', function () { if (!bar.hidden) hide(); }, true);
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !bar.hidden) hide(); });
})();
