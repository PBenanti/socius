/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — citare verso Word: la nota a piè di pagina di una citazione ritrovata, composta nello stile scelto
   (da Zotero, quando è raggiungibile; altrimenti qui, in forma semplice), da copiare o scaricare come documento Word.
   Socius non scrive nel manoscritto: prepara ciò che si incolla. */
(function () {
  'use strict';

  var S = window.Socius, Core = window.SociusCore, M = window.SociusMappe, Z = window.SociusSchedario;
  if (!S || !Z) return;
  var el = S.el;
  var STYLES = [['chicago-note-bibliography', 'Chicago, in nota'], ['chicago-fullnote-bibliography', 'Chicago, nota completa'], ['chicago-author-date', 'Chicago, autore e anno'], ['apa', 'APA'], ['modern-language-association', 'MLA'], ['socius', 'Semplice, composta da Socius'], ['', 'Un altro stile di Zotero…']];
  var LS = 'socius.citare';
  function pref() { try { return JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch (e) { return {}; } }
  function setPref(p) { try { localStorage.setItem(LS, JSON.stringify(p)); } catch (e) { /* non conservato */ } }

  /* L'opera di Zotero a cui appartiene un testo indicizzato: dalla cartella dell'allegato, altrimenti dal nome del file. */
  var guessed = {};
  function workOf(doc) {
    var lib = Z.lib;
    if (!lib || !doc || !doc.path) return null;
    if (guessed[doc.key] !== undefined && guessed[doc.key].synced === lib.synced) return guessed[doc.key].work;
    var work = null, segs = doc.path.split('/');
    for (var i = 0; i < segs.length - 1 && !work; i++) if (/^[A-Z0-9]{8}$/.test(segs[i]) && lib.attach && lib.attach[segs[i]]) work = lib.attach[segs[i]];
    if (!work) {
      var name = Core.normalize(doc.name).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ');
      var best = 0;
      Object.keys(lib.works).forEach(function (k) {
        var w = lib.works[k]; if (w.type === 'attachment') return;
        var t = Core.normalize(w.title).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
        if (t.length < 10) return;
        var head = t.slice(0, 32).trim();
        if (name.indexOf(head) === -1) return;
        var score = head.length + (w.creators && name.indexOf(Core.normalize(w.creators.split(',')[0]).trim()) !== -1 ? 20 : 0) + (w.year && name.indexOf(w.year) !== -1 ? 5 : 0);
        if (score > best) { best = score; work = k; }
      });
    }
    guessed[doc.key] = { synced: lib.synced, work: work };
    return work;
  }

  // ------------------------------------------------------------------ comporre la nota
  /* Una nota è una sequenza di tratti { t, i }: testo e corsivo. */
  function localNote(w) {
    if (!w) return null;
    var f = w.full || {}, runs = [];
    var authors = (f.authors || []).filter(function (a) { return a.role !== 'editor'; });
    if (!authors.length) authors = f.authors || [];
    var names = authors.map(function (a) { return ((a.first ? a.first.split(/\s+/).map(function (p) { return p.charAt(0) + '.'; }).join(' ') + ' ' : '') + a.last).trim(); });
    var who = names.length > 3 ? names[0] + ' et al.' : names.join(', ');
    if (!who && w.creators) who = w.creators;
    var isPart = !!f.container && (w.type === 'journalArticle' || w.type === 'bookSection' || w.type === 'magazineArticle' || w.type === 'newspaperArticle');
    if (who) runs.push({ t: who + ', ' });
    if (isPart) {
      runs.push({ t: '«' + w.title + '», ' + (w.type === 'bookSection' ? 'in ' : '') });
      runs.push({ t: f.container, i: true });
      var tail = (f.volume ? ', ' + f.volume : '') + (f.issue ? ' (' + f.issue + ')' : '') + (w.type === 'bookSection' && f.publisher ? ', ' + f.publisher + (f.place ? ', ' + f.place : '') : '') + (w.year ? (w.type === 'bookSection' ? ' ' : ', ') + w.year : '');
      runs.push({ t: tail + '.' });
    } else {
      runs.push({ t: w.title, i: true });
      var pub = [f.publisher || (w.publication || ''), [f.place, w.year].filter(Boolean).join(' ')].filter(Boolean).join(', ');
      runs.push({ t: (pub ? ', ' + pub : '') + '.' });
    }
    return runs;
  }
  function htmlToRuns(html) {
    var d = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html'), out = [];
    (function rec(n, it) {
      n.childNodes.forEach(function (c) {
        if (c.nodeType === 3) { if (c.nodeValue) out.push({ t: c.nodeValue.replace(/\s+/g, ' '), i: it }); }
        else if (c.nodeType === 1) rec(c, it || /^(i|em)$/i.test(c.tagName) || /italic/.test(c.getAttribute('style') || ''));
      });
    })(d.body, false);
    while (out.length && !out[0].t.trim()) out.shift();
    while (out.length && !out[out.length - 1].t.trim()) out.pop();
    if (out.length) { out[0].t = out[0].t.replace(/^\s+/, ''); out[out.length - 1].t = out[out.length - 1].t.replace(/\s+$/, ''); }
    return out;
  }
  var cache = {};
  /* La nota come la compone Zotero nello stile indicato. Serve la rete e la chiave di Zotero. */
  async function zoteroNote(key, style) {
    var id = key + '|' + style;
    if (cache[id]) return cache[id];
    var lib = Z.lib, zk = Z.key();
    if (!lib || !zk) throw new Error('Zotero non è collegato');
    var r = await Z.zget('/users/' + lib.userID + '/items/' + key + '?include=citation&style=' + encodeURIComponent(style) + '&locale=it-IT', zk);
    var j = await r.json();
    var runs = htmlToRuns(j.citation || '');
    if (!runs.length) throw new Error('Zotero non ha restituito la citazione');
    cache[id] = runs;
    return runs;
  }
  /* Aggiunge la pagina in coda: dentro la parentesi per gli stili autore-anno, prima del punto finale per le note. */
  function withPage(runs, page) {
    runs = runs.map(function (r) { return { t: r.t, i: r.i }; });
    if (!runs.length) return runs;
    var last = runs[runs.length - 1];
    page = String(page || '').trim();
    if (!page) { if (!/[.)]$/.test(last.t)) last.t += '.'; return runs; }
    var loc = (/[-–,]/.test(page) ? 'pp. ' : 'p. ') + page;
    // solo quando tutta la citazione è tra parentesi, come negli stili autore-anno: «(Jonas 1990)» diventa «(Jonas 1990, p. 12)»
    if (/\)$/.test(last.t) && /^\(/.test(runs[0].t)) { last.t = last.t.slice(0, -1) + ', ' + loc + ')'; return runs; }
    last.t = last.t.replace(/[.\s]+$/, '');
    runs.push({ t: ', ' + loc + '.' });
    return runs;
  }
  function plain(runs) { return runs.map(function (r) { return r.t; }).join(''); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function html(runs) { return runs.map(function (r) { return r.i ? '<i>' + esc(r.t) + '</i>' : esc(r.t); }).join(''); }

  // ------------------------------------------------------------------ portare fuori
  /* Scrive negli appunti testo semplice e HTML così com'è (l'altra via del browser ripulisce l'HTML e toglie ciò che Word riconosce). */
  function copyBoth(text, htmlText) {
    var done = false;
    function on(ev) { ev.preventDefault(); ev.clipboardData.setData('text/plain', text); ev.clipboardData.setData('text/html', htmlText); done = true; }
    document.addEventListener('copy', on, true);
    try { document.execCommand('copy'); } catch (e) { /* si prova l'altra via */ }
    document.removeEventListener('copy', on, true);
    if (done) return Promise.resolve();
    if (navigator.clipboard && window.ClipboardItem) return navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([htmlText], { type: 'text/html' }) })]);
    return navigator.clipboard.writeText(text);
  }
  /* Citazione e nota nel linguaggio con cui Word scrive le note quando salva in HTML: incollando, Word dovrebbe farne una nota vera. */
  function wordHtml(quote, runs) {
    var ref = "<a style='mso-footnote-id:ftn1' href=\"#_ftn1\" name=\"_ftnref1\" title=\"\"><span class=MsoFootnoteReference><span style='mso-special-character:footnote'><![if !supportFootnotes]>[1]<![endif]></span></span></a>";
    var back = "<a style='mso-footnote-id:ftn1' href=\"#_ftnref1\" name=\"_ftn1\" title=\"\"><span class=MsoFootnoteReference><span style='mso-special-character:footnote'><![if !supportFootnotes]>[1]<![endif]></span></span></a>";
    return '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"></head><body><!--StartFragment-->' +
      '<p class=MsoNormal>«' + esc(quote) + '»' + ref + '</p>' +
      "<div style='mso-element:footnote-list'><![if !supportFootnotes]><br clear=all><hr align=left size=1 width=\"33%\"><![endif]><div style='mso-element:footnote' id=ftn1><p class=MsoFootnoteText>" + back + ' ' + html(runs) + '</p></div></div><!--EndFragment--></body></html>';
  }
  function docx(quote, runs) {
    return M.docxDraft(null, function (run, noteRef, para) { return [para(run('«' + quote + '»') + noteRef(runs))]; }).bytes;
  }
  function download(bytes, name) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }

  // ------------------------------------------------------------------ la finestra
  /* info: { quote, work (chiave di Zotero o null), page, name (come chiamare la fonte se non c'è l'opera), doc } */
  async function open(info) {
    if (!info) return;
    await Z.load();
    var d = document.getElementById('cite-dlg');
    if (!d) { d = document.createElement('dialog'); d.id = 'cite-dlg'; d.className = 'wide'; document.body.appendChild(d); }
    d.textContent = '';
    var lib = Z.lib, w = info.work && lib ? lib.works[info.work] : null;
    var p = pref();
    var form = el('form'); form.method = 'dialog';
    form.appendChild(el('h2', null, 'Nota per Word'));
    var q = el('div', 'note-body cite-quote', '«' + (info.quote.length > 420 ? info.quote.slice(0, 420) + '…' : info.quote) + '»'); form.appendChild(q);
    var row = el('div', 'cite-row');
    var ls = el('label', null, 'Stile'); var sel = el('select');
    STYLES.forEach(function (o) { var op = new Option(o[1], o[0]); sel.appendChild(op); });
    var custom = el('input'); custom.type = 'text'; custom.placeholder = 'nome dello stile su zotero.org/styles, per esempio: il-mulino'; custom.value = p.custom || ''; custom.dataset.nomic = '';
    sel.value = p.style != null && STYLES.some(function (o) { return o[0] === p.style; }) ? p.style : 'chicago-note-bibliography';
    if (!w || !Z.key()) sel.value = 'socius';
    ls.appendChild(sel); row.appendChild(ls);
    var lp = el('label', null, 'Pagina'); var pg = el('input'); pg.type = 'text'; pg.value = info.page || ''; pg.placeholder = 'es. 12 oppure 12-14'; pg.dataset.nomic = ''; lp.appendChild(pg); row.appendChild(lp);
    form.appendChild(row); form.appendChild(custom);
    var out = el('div', 'cite-note'); out.contentEditable = 'true'; out.spellcheck = false; out.title = 'La nota: puoi ritoccarla prima di copiarla'; form.appendChild(out);
    var st = el('div', 'progress'); form.appendChild(st);
    function say(t, cls) { st.className = 'progress ' + (cls || ''); st.textContent = t || ''; }
    var base = null;
    function current() { return htmlToRuns(out.innerHTML); }
    async function compose() {
      custom.hidden = sel.value !== '';
      var style = sel.value === '' ? custom.value.trim() : sel.value;
      setPref({ style: sel.value, custom: custom.value.trim() });
      base = null;
      if (!w) { base = [{ t: info.name || 'Fonte' }]; say(lib ? 'Questa fonte non è collegata a un\'opera di Zotero: la nota porta il nome del file. Ritoccala a mano.' : 'Zotero non è collegato: la nota porta il nome della fonte. Ritoccala a mano.', 'warnt'); }
      else if (style === 'socius' || !style) { base = localNote(w); say(style ? 'Nota composta da Socius in forma semplice (autore, titolo, editore, luogo e anno).' : 'Scrivi il nome dello stile.', ''); }
      else {
        say('Chiedo a Zotero la nota nello stile scelto…');
        try { base = await zoteroNote(info.work, style); say('Nota composta da Zotero nello stile «' + style + '».', 'ok'); }
        catch (e) { base = localNote(w); say('Zotero non ha risposto (' + (e instanceof TypeError ? 'rete assente' : S.errText(e)) + '): nota composta da Socius in forma semplice.', 'warnt'); }
      }
      out.innerHTML = html(withPage(base || [], pg.value));
    }
    sel.onchange = compose; custom.onchange = compose;
    pg.oninput = function () { if (base) out.innerHTML = html(withPage(base, pg.value)); };
    var acts = el('div', 'actions');
    var b1 = el('button', null, 'Copia la nota'); b1.type = 'button'; b1.title = 'Da incollare in una nota a piè di pagina che hai già aperto in Word';
    b1.onclick = function () { var r = current(); copyBoth(plain(r), '<span>' + html(r) + '</span>').then(function () { say('Nota copiata: incollala nella nota a piè di pagina.', 'ok'); }, function (e) { say('Copia non riuscita: ' + S.errText(e), 'ko'); }); };
    var b2 = el('button', 'ghost', 'Copia citazione e nota'); b2.type = 'button'; b2.title = 'La citazione tra caporali con la sua nota: incollata in Word dovrebbe diventare una nota a piè di pagina';
    b2.onclick = function () { var r = current(); copyBoth('«' + info.quote + '» [' + plain(r) + ']', wordHtml(info.quote, r)).then(function () { say('Copiate. In Word incolla con Ctrl V: se la nota non compare a piè di pagina, usa «Scarica in Word».', 'ok'); }, function (e) { say('Copia non riuscita: ' + S.errText(e), 'ko'); }); };
    var b3 = el('button', 'ghost', 'Scarica in Word'); b3.type = 'button'; b3.title = 'Un piccolo documento con la citazione e la sua nota vera: da lì la copi nel manoscritto con la nota attaccata';
    b3.onclick = function () { try { download(docx(info.quote, current()), 'citazione.docx'); say('Scaricato «citazione.docx»: aprilo, copia il capoverso e incollalo nel manoscritto; la nota lo segue.', 'ok'); } catch (e) { say('Non riuscito: ' + S.errText(e), 'ko'); } };
    var no = el('button', 'ghost', 'Chiudi'); no.type = 'button'; no.onclick = function () { d.close(); };
    [b1, b2, b3, no].forEach(function (b) { acts.appendChild(b); });
    form.appendChild(acts);
    form.appendChild(el('p', 'meta', 'Socius non scrive nel tuo manoscritto: prepara la nota, tu la incolli. La nota è testo normale, non un campo di Zotero: se cambi stile in Word, questa non cambia da sola.'));
    d.appendChild(form);
    d.showModal();
    compose();
  }

  // dal lettore: il brano scelto in un testo della biblioteca diventa citazione con nota
  if (S.readerActions) S.readerActions.push({
    label: 'Cita', title: 'Prepara per Word il brano scelto con la sua nota a piè di pagina',
    run: function (doc, range) {
      if (!range || !range.len) return 'Scegli un brano';
      var pg = S.pageAt(doc, range.pos);
      Z.load().then(function () { open({ quote: doc.text.substr(range.pos, range.len).replace(/\s+/g, ' ').trim(), work: workOf(doc), page: pg ? pg.label : '', name: doc.name, doc: doc }); });
      return '';
    }
  });

  window.SociusCitare = { open: open, workOf: workOf, localNote: localNote, withPage: withPage, plain: plain, _: { htmlToRuns: htmlToRuns, wordHtml: wordHtml, docx: docx } };
})();
