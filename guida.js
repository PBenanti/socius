/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — Guida: il manuale dentro l'app (letto da docs/MANUALE.md) e la finestra delle informazioni. */
(function () {
  'use strict';

  var S = window.Socius;
  if (!S || !document.getElementById('view-guida')) return;
  var $ = function (id) { return document.getElementById(id); };
  var el = S.el;
  var loaded = false;

  /* Testo con **grassetto**, `codice` e [collegamenti](indirizzo). */
  function inline(parent, text) {
    var re = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|\*([^*]+)\*/g, last = 0, m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)));
      if (m[1]) parent.appendChild(el('strong', null, m[1]));
      else if (m[2]) parent.appendChild(el('code', null, m[2]));
      else if (m[3]) {
        var a = el('a', null, m[3]);
        if (/^https?:\/\//.test(m[4])) { a.href = m[4]; a.target = '_blank'; a.rel = 'noopener'; }
        else a.href = 'https://github.com/PBenanti/socius/blob/main/docs/' + m[4];
        if (!/^https?:\/\//.test(m[4])) { a.target = '_blank'; a.rel = 'noopener'; }
        parent.appendChild(a);
      }
      else parent.appendChild(el('em', null, m[5]));
      last = m.index + m[0].length;
    }
    if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
  }

  /* Sottoinsieme di Markdown: titoli, capoversi, elenchi puntati e numerati, blocchi di codice. */
  function render(md, body, toc) {
    body.textContent = ''; toc.textContent = '';
    var lines = md.replace(/\r/g, '').split('\n');
    var i = 0, list = null, listType = '', para = [], n = 0;
    function flushPara() { if (para.length) { var p = el('p'); inline(p, para.join(' ')); body.appendChild(p); para = []; } }
    function flushList() { list = null; listType = ''; }
    while (i < lines.length) {
      var line = lines[i];
      if (/^```/.test(line)) {
        flushPara(); flushList();
        var code = [];
        i++;
        while (i < lines.length && !/^```/.test(lines[i])) { code.push(lines[i]); i++; }
        body.appendChild(el('pre', null, code.join('\n')));
        i++; continue;
      }
      var h = /^(#{1,3})\s+(.*)$/.exec(line);
      if (h) {
        flushPara(); flushList();
        var level = h[1].length;
        var head = el('h' + (level === 1 ? 1 : level), level === 2 ? 'sect' : null);
        inline(head, h[2]);
        if (level === 2) {
          head.id = 'g-' + (++n);
          var b = el('button', 'ref', h[2]);
          (function (target) { b.onclick = function () { target.scrollIntoView({ behavior: 'smooth', block: 'start' }); }; })(head);
          toc.appendChild(b);
        }
        body.appendChild(head);
        i++; continue;
      }
      var li = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(line);
      if (li) {
        flushPara();
        var type = /\d/.test(li[2]) ? 'ol' : 'ul';
        if (!list || listType !== type) { list = el(type); listType = type; body.appendChild(list); }
        var item = el('li');
        inline(item, li[3]);
        list.appendChild(item);
        i++; continue;
      }
      if (!line.trim()) { flushPara(); flushList(); i++; continue; }
      flushList();
      para.push(line.trim());
      i++;
    }
    flushPara();
  }

  async function load() {
    if (loaded) return;
    var body = $('g-body');
    try {
      var r = await fetch('docs/MANUALE.md');
      if (!r.ok) throw new Error('risposta ' + r.status);
      render(await r.text(), body, $('g-toc'));
      loaded = true;
    } catch (e) {
      body.textContent = '';
      body.appendChild(el('p', 'ko', 'Il manuale non è disponibile in questo momento (' + S.errText(e) + '). Si trova anche su GitHub, nella cartella docs del repository.'));
    }
  }

  S.onShow.guida = load;

  // finestra delle informazioni
  var about = $('about');
  $('about-version').textContent = 'Versione ' + (S.version || '');
  function openAbout() { if (!about.open) about.showModal(); }
  $('brand').onclick = function () { S.showView('oggi'); };
  $('version').onclick = openAbout;
  $('g-about').onclick = openAbout;
  $('about-guide').onclick = function () { about.close(); S.showView('guida'); };
})();
