/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — Guida: il manuale dentro l'app, letto da docs/MANUALE.md, e la finestra delle informazioni.
   Un capitolo alla volta, con l'indice a fianco, la ricerca nel testo, le figure ingrandibili
   e, per i capitoli che descrivono una sezione, il pulsante che la apre di fianco. */
(function () {
  'use strict';

  var S = window.Socius, Core = window.SociusCore;
  if (!S || !document.getElementById('view-guida')) return;
  var $ = function (id) { return document.getElementById(id); };
  var el = S.el;
  var chapters = [];        // { title, slug, blocks: [nodo], subs: [{ title, node }], text }
  var cur = 0, loading = null;

  /* Quale sezione dell'app descrive un capitolo, riconosciuta dal titolo. */
  var VIEW_OF = [
    [/^memoria dell'opera/i, 'memoria'], [/^zibaldone/i, 'zibaldone'], [/^contraddittore/i, 'contraddittore'], [/^schedario/i, 'schedario'], [/^progetti/i, 'progetti'],
    [/^mappe/i, 'mappe'], [/^officina/i, 'officina'], [/^cruscotto/i, 'cruscotto'], [/^impostazioni/i, 'modello'],
    [/^primo avvio/i, 'fonti'], [/^grafo/i, 'grafo'], [/^come è fatta la finestra/i, 'oggi']
  ];
  function viewOf(title) { for (var i = 0; i < VIEW_OF.length; i++) if (VIEW_OF[i][0].test(title)) return VIEW_OF[i][1]; return ''; }
  function slug(t) { return Core.normalize(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

  /* Testo con **grassetto**, *corsivo*, `codice` e [collegamenti](indirizzo). */
  function inline(parent, text) {
    var re = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|\*([^*]+)\*/g, last = 0, m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)));
      if (m[1]) parent.appendChild(el('strong', null, m[1]));
      else if (m[2]) parent.appendChild(el('code', null, m[2]));
      else if (m[3]) {
        var a = el('a', null, m[3]);
        a.href = /^https?:\/\//.test(m[4]) ? m[4] : 'https://github.com/PBenanti/socius/blob/main/docs/' + m[4];
        a.target = '_blank'; a.rel = 'noopener';
        parent.appendChild(a);
      }
      else parent.appendChild(el('em', null, m[5]));
      last = m.index + m[0].length;
    }
    if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
  }

  function figure(alt, src) {
    var f = el('figure', 'shot');
    var b = el('button', 'shot-btn'); b.type = 'button'; b.title = 'Ingrandisci';
    var img = document.createElement('img');
    img.src = /^https?:/.test(src) ? src : 'docs/' + src;
    img.alt = alt; img.loading = 'lazy'; img.decoding = 'async';
    b.appendChild(img);
    b.onclick = function () { zoom(img.src, alt); };
    f.appendChild(b);
    if (alt) f.appendChild(el('figcaption', null, alt));
    return f;
  }

  /* Sottoinsieme di Markdown: titoli, capoversi, elenchi, blocchi di codice, figure, note a margine (righe con «>»).
     I titoli di secondo livello aprono un capitolo. */
  function parse(md) {
    var out = [];
    var ch = null;
    function open(title) { ch = { title: title, slug: slug(title), blocks: [], subs: [] }; out.push(ch); }
    var lines = md.replace(/\r/g, '').split('\n');
    var i = 0, list = null, listType = '', para = [], quote = [];
    function add(node) { if (!ch) open('Socius in breve'); ch.blocks.push(node); }
    function flushPara() { if (para.length) { var p = el('p'); inline(p, para.join(' ')); add(p); para = []; } }
    function flushQuote() { if (quote.length) { var q = el('aside', 'note'); inline(q, quote.join(' ')); add(q); quote = []; } }
    function flush() { flushPara(); flushQuote(); list = null; listType = ''; }
    while (i < lines.length) {
      var line = lines[i];
      if (/^```/.test(line)) {
        flush();
        var code = [];
        i++;
        while (i < lines.length && !/^```/.test(lines[i])) { code.push(lines[i]); i++; }
        add(el('pre', null, code.join('\n')));
        i++; continue;
      }
      var h = /^(#{1,3})\s+(.*)$/.exec(line);
      if (h) {
        flush();
        if (h[1].length === 1) { i++; continue; }                 // il titolo del manuale: lo dà già la sezione
        if (h[1].length === 2) { open(h[2]); i++; continue; }
        var h3 = el('h3'); inline(h3, h[2]);
        add(h3); ch.subs.push({ title: h[2], node: h3 });
        i++; continue;
      }
      var im = /^!\[([^\]]*)\]\(([^)\s]+)\)\s*$/.exec(line);
      if (im) { flush(); add(figure(im[1], im[2])); i++; continue; }
      var bq = /^>\s?(.*)$/.exec(line);
      if (bq) { flushPara(); list = null; quote.push(bq[1]); i++; continue; }
      var li = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(line);
      if (li) {
        flushPara(); flushQuote();
        var type = /\d/.test(li[2]) ? 'ol' : 'ul';
        if (!list || listType !== type) { list = el(type); listType = type; add(list); }
        var item = el('li');
        inline(item, li[3]);
        list.appendChild(item);
        i++; continue;
      }
      if (!line.trim()) { flush(); i++; continue; }
      flushQuote(); list = null; listType = '';
      para.push(line.trim());
      i++;
    }
    flush();
    out.forEach(function (c) { c.view = viewOf(c.title); });
    return out;
  }

  // ------------------------------------------------------------------ indice
  function drawToc() {
    var toc = $('g-toc'), sel = $('g-sel');
    toc.textContent = ''; sel.textContent = '';
    chapters.forEach(function (c, i) {
      var b = el('button', 'g-ch' + (i === cur ? ' on' : ''), c.title);
      b.onclick = function () { $('g-q').value = ''; show(i); };
      toc.appendChild(b);
      sel.appendChild(new Option(c.title, String(i)));
      if (i === cur && c.subs.length) {
        var sub = el('div', 'g-subs');
        c.subs.forEach(function (s) {
          var a = el('button', 'g-sub', s.title);
          a.onclick = function () { s.node.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
          sub.appendChild(a);
        });
        toc.appendChild(sub);
      }
    });
    sel.value = String(cur);
  }

  // ------------------------------------------------------------------ capitolo
  function openSection(view, beside) {
    if (view === 'grafo') { if (S.openGraph) S.openGraph(); return; }
    if (beside) S.setLayout('guida', view, 0.46); else S.showView(view);
  }

  function show(i, target) {
    cur = Math.max(0, Math.min(chapters.length - 1, i));
    var c = chapters[cur], body = $('g-body');
    body.textContent = '';
    var head = el('div', 'g-head');
    head.appendChild(el('h1', null, c.title));
    if (c.view) {
      var tools = el('div', 'g-open');
      if (c.view === 'grafo') { var g = el('button', 'small', 'Apri il grafo'); g.onclick = function () { openSection('grafo'); }; tools.appendChild(g); }
      else if (c.view !== 'oggi') {
        var side = el('button', 'small', 'Prova di fianco'); side.title = 'Apre la sezione accanto alla guida, per seguirla passo per passo';
        side.onclick = function () { openSection(c.view, true); };
        var go = el('button', 'ghost small', 'Vai alla sezione'); go.onclick = function () { openSection(c.view, false); };
        tools.appendChild(side); tools.appendChild(go);
      }
      head.appendChild(tools);
    }
    body.appendChild(head);
    c.blocks.forEach(function (n) { body.appendChild(n); });

    var foot = el('div', 'g-foot');
    if (cur > 0) { var p = el('button', 'ghost', '‹ ' + chapters[cur - 1].title); p.onclick = function () { show(cur - 1); }; foot.appendChild(p); } else foot.appendChild(el('span'));
    if (cur < chapters.length - 1) { var n2 = el('button', 'ghost', chapters[cur + 1].title + ' ›'); n2.onclick = function () { show(cur + 1); }; foot.appendChild(n2); }
    body.appendChild(foot);
    drawToc();
    var scroller = $('view-guida').closest('main.split') ? $('view-guida') : document.querySelector('main');
    if (target && body.contains(target)) {
      target.scrollIntoView({ block: 'center' });
      target.classList.add('g-hit');
      setTimeout(function () { target.classList.remove('g-hit'); }, 2200);
    } else if (scroller) scroller.scrollTop = 0;
  }

  // ------------------------------------------------------------------ ricerca nella guida
  function search(raw) {
    var words = Core.normalize(raw).split(/\s+/).filter(function (w) { return w.length > 1; });
    if (!words.length) { show(cur); return; }
    var body = $('g-body');
    body.textContent = '';
    var hits = [];
    chapters.forEach(function (c, ci) {
      var units = [];
      c.blocks.forEach(function (n) {
        if (n.tagName === 'UL' || n.tagName === 'OL') Array.prototype.forEach.call(n.children, function (li) { units.push(li); });
        else units.push(n);
      });
      units.forEach(function (n) {
        var text = n.tagName === 'FIGURE' ? (n.querySelector('figcaption') || {}).textContent || '' : n.textContent;
        var norm = Core.normalize(text + ' ' + (n.tagName === 'H3' ? c.title : ''));
        if (words.every(function (w) { return norm.indexOf(w) !== -1; })) hits.push({ ci: ci, node: n, text: text, head: n.tagName === 'H3' });
      });
      if (words.every(function (w) { return Core.normalize(c.title).indexOf(w) !== -1; })) hits.unshift({ ci: ci, node: null, text: '', head: true });
    });
    var headBox = el('div', 'g-head');
    headBox.appendChild(el('h1', null, hits.length ? S.plural(hits.length, 'punto', 'punti') + ' della guida' : 'Niente nella guida'));
    body.appendChild(headBox);
    if (!hits.length) { body.appendChild(el('p', 'meta', 'Nessun capoverso contiene tutte le parole cercate. Prova con una sola parola, o cerca nei tuoi testi dalla Memoria dell\'opera.')); return; }
    hits.slice(0, 60).forEach(function (h) {
      var b = el('button', 'g-res');
      b.appendChild(el('span', 'g-res-ch', chapters[h.ci].title));
      var t = el('span', 'g-res-text');
      if (!h.node) t.textContent = 'Apri il capitolo';
      else {
        var norm = Core.normalize(h.text), at = norm.indexOf(words[0]);
        var from = Math.max(0, at - 70), to = Math.min(h.text.length, at + 170);
        var piece = (from ? '…' : '') + h.text.slice(from, to) + (to < h.text.length ? '…' : '');
        var pn = Core.normalize(piece), marks = [];
        words.forEach(function (w) { var k = pn.indexOf(w); while (k !== -1) { marks.push([k, k + w.length]); k = pn.indexOf(w, k + w.length); } });
        marks.sort(function (a, b2) { return a[0] - b2[0]; });
        var pos = 0;
        marks.forEach(function (m) { if (m[0] < pos) return; t.appendChild(document.createTextNode(piece.slice(pos, m[0]))); t.appendChild(el('mark', null, piece.slice(m[0], m[1]))); pos = m[1]; });
        t.appendChild(document.createTextNode(piece.slice(pos)));
      }
      b.appendChild(t);
      b.onclick = function () { $('g-q').value = ''; show(h.ci, h.node); };
      body.appendChild(b);
    });
    Array.prototype.forEach.call(document.querySelectorAll('#g-toc .g-ch'), function (n) { n.classList.remove('on'); });
  }

  // ------------------------------------------------------------------ figure ingrandite
  function zoom(src, alt) {
    var d = $('g-zoom');
    d.textContent = '';
    var img = document.createElement('img'); img.src = src; img.alt = alt;
    d.appendChild(img);
    if (alt) d.appendChild(el('p', 'meta', alt));
    d.onclick = function () { d.close(); };
    d.showModal();
  }

  // ------------------------------------------------------------------ caricamento
  function load() {
    if (chapters.length) return Promise.resolve();
    if (loading) return loading;
    var body = $('g-body');
    loading = fetch('docs/MANUALE.md').then(function (r) {
      if (!r.ok) throw new Error('risposta ' + r.status);
      return r.text();
    }).then(function (md) {
      chapters = parse(md);
      loading = null;
      show(0);
    }, function (e) {
      loading = null;
      body.textContent = '';
      body.appendChild(el('p', 'ko', 'Il manuale non è disponibile in questo momento (' + S.errText(e) + '). Si trova anche su GitHub, nella cartella docs del repository.'));
    });
    return loading;
  }

  /* Apre la guida al capitolo che descrive una sezione; con due sezioni affiancate la apre nell'altra metà. */
  function help(view) {
    var beside = S.layout.b ? 'other' : null;
    if (!view || view === 'guida') { S.showView('guida', beside); return; }
    S.showView('guida', beside);
    load().then(function () {
      for (var i = 0; i < chapters.length; i++) if (chapters[i].view === view) { $('g-q').value = ''; show(i); return; }
    });
  }

  var qTimer = null;
  $('g-q').addEventListener('input', function () { var v = this.value; clearTimeout(qTimer); qTimer = setTimeout(function () { if (chapters.length) search(v); }, 140); });
  $('g-q').addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && this.value) { ev.stopPropagation(); this.value = ''; show(cur); } });
  $('g-sel').onchange = function () { $('g-q').value = ''; show(Number(this.value)); };
  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'F1') return;
    ev.preventDefault();
    help(S.layout[S.layout.focus]);
  });

  S.onShow.guida = load;
  S.help = help;
  window.SociusGuida = { help: help, get chapters() { return chapters; }, show: show };

  // finestra delle informazioni
  var about = $('about');
  $('about-version').textContent = 'Versione ' + (S.version || '');
  function openAbout() { if (!about.open) about.showModal(); }
  $('brand').onclick = function () { S.showView('oggi'); };
  $('version').onclick = openAbout;
  $('g-about').onclick = openAbout;
  $('about-guide').onclick = function () { about.close(); S.showView('guida'); };
})();
