/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — Zibaldone: cattura delle riflessioni, collegamenti proposti e confermati,
   scrittura delle note in Socius/zibaldone dentro il vault di Obsidian.
   È l'unica parte dell'app che scrive su disco, e soltanto nella cartella Socius/. */
(function () {
  'use strict';

  var S = window.Socius, Core = window.SociusCore, V = window.SociusVault;
  if (!S || !V || !document.getElementById('view-zibaldone')) return;
  var $ = function (id) { return document.getElementById(id); };
  var el = S.el;

  var pending = null;     // { text, origin: 'socius' | 'inbox', inboxName }

  // ------------------------------------------------------------------ utilità
  function pad(n) { return String(n).padStart(2, '0'); }
  function stamp(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function stripFront(text) { return text.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trim(); }
  function titleOf(text) {
    var line = (stripFront(text).split(/\r?\n/).filter(function (l) { return l.trim(); })[0] || 'Riflessione').replace(/^#+\s*/, '').trim();
    if (line.length > 60) line = line.slice(0, 60).replace(/\s+\S*$/, '');
    return line;
  }
  function safeName(s) {
    return s.replace(/[\\\/:*?"<>|#^\[\]]/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 70) || 'Riflessione';
  }
  function msg(cls, text) { var m = $('z-msg'); m.className = 'progress ' + (cls || ''); m.textContent = text || ''; }

  async function dirs(create) {
    return { inbox: await V.dir('inbox', create), zib: await V.dir('zibaldone', create) };
  }
  var exists = V.exists, listNotes = V.listNotes;

  function renderSetup() {
    var blocked = V.setupCard($('z-setup'), 'Per usare lo Zibaldone indica il vault di Obsidian. Socius chiede il permesso di scrittura e scrive soltanto nella cartella Socius, che crea al suo interno. Non tocca nient\'altro.', refresh);
    $('z-main').hidden = blocked;
    return blocked;
  }

  // ------------------------------------------------------------------ elenco
  async function refresh() {
    if (renderSetup()) return;
    var d;
    try { d = await dirs(true); }
    catch (e) { msg('ko', 'Cartella Socius non raggiungibile: ' + S.errText(e)); return; }

    var inbox = await listNotes(d.inbox);
    inbox.sort(function (a, b) { return a.mtime - b.mtime; });
    var ib = $('z-inbox');
    ib.textContent = '';
    if (!inbox.length) ib.appendChild(el('p', 'meta', 'Nessuna nota in attesa.'));
    inbox.forEach(function (n) {
      var card = el('div', 'card');
      var head = el('div', 'src-head');
      head.appendChild(el('span', 'src-name', n.name.replace(/\.(md|txt)$/i, '')));
      var b = el('button', 'small', 'Raccogli');
      b.onclick = function () { propose({ text: n.text, origin: 'inbox', inboxName: n.name }); };
      head.appendChild(b);
      card.appendChild(head);
      card.appendChild(el('div', 'meta', S.fmtDate(n.mtime)));
      var body = stripFront(n.text);
      card.appendChild(el('div', 'note-body', body.length > 500 ? body.slice(0, 500) + '…' : body));
      ib.appendChild(card);
    });

    var notes = await listNotes(d.zib);
    notes.sort(function (a, b) { return a.name < b.name ? 1 : -1; });
    var list = $('z-list');
    list.textContent = '';
    if (!notes.length) list.appendChild(el('p', 'meta', 'Ancora nessuna riflessione raccolta.'));
    notes.slice(0, 40).forEach(function (n) {
      var card = el('div', 'card');
      card.appendChild(el('div', 'src-name', n.name.replace(/\.md$/i, '')));
      var body = stripFront(n.text);
      card.appendChild(el('div', 'note-body', body.length > 700 ? body.slice(0, 700) + '…' : body));
      list.appendChild(card);
    });
    if (notes.length > 40) list.appendChild(el('p', 'meta', 'Sono mostrate le 40 più recenti su ' + notes.length + '. Le altre sono nel vault.'));
  }

  // ------------------------------------------------------------------ proposta dei collegamenti
  function candidates(text) {
    var docs = S.state.docs.filter(function (d) { return d.path.indexOf('Socius/inbox/') === -1; });
    return Core.related(stripFront(text), docs, { max: 8 });
  }

  async function propose(p) {
    pending = p;
    msg('', '');
    var box = $('z-proposal');
    box.textContent = '';
    box.hidden = false;
    box.appendChild(el('h2', null, 'Collegamenti proposti'));

    var lab = el('label', 'meta', 'Titolo della nota');
    var title = el('input', 'z-title');
    title.type = 'text';
    title.id = 'z-title';
    title.value = p.origin === 'inbox' ? p.inboxName.replace(/\.(md|txt)$/i, '') : titleOf(p.text);
    lab.appendChild(title);
    box.appendChild(lab);

    var rel = [];
    try { rel = candidates(p.text); } catch (e) { rel = []; }
    var Senso = window.SociusSenso, bySense = false;
    if (Senso && Senso.usable) {
      rel = await Senso.merge(rel, stripFront(p.text), { docs: S.state.docs.filter(function (d) { return d.path.indexOf('Socius/inbox/') === -1; }), byDoc: true, max: 6, perDoc: 1, total: 12 });
      bySense = rel.some(function (r) { return r.senso; });
      if (pending !== p) return;
    }
    pending.rel = rel;
    if (!S.state.docs.length) box.appendChild(el('p', 'meta', 'Nessun testo indicizzato: aggiungi le fonti per ricevere proposte di collegamento.'));
    else if (!rel.length) box.appendChild(el('p', 'meta', 'Nessun testo indicizzato ha abbastanza termini in comune con questa riflessione.'));
    else box.appendChild(el('p', 'meta', (bySense ? 'Scelti per termini rari in comune e, dove indicato, per significato.' : 'Scelti per termini rari in comune, non per significato.') + ' Spunta quelli pertinenti: solo questi vengono scritti nella nota.'));

    rel.forEach(function (r, i) {
      var row = el('label', 'prop');
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.dataset.i = i;
      row.appendChild(cb);
      var info = el('div');
      var src = S.sourceById(r.doc.sourceId);
      var head = el('div');
      if (src) head.appendChild(el('span', 'pill', src.label));
      head.appendChild(document.createTextNode(r.doc.name));
      info.appendChild(head);
      info.appendChild(el('div', 'meta', r.senso ? 'Vicino per significato.' : 'In comune: ' + r.shared.join(', ')));
      row.appendChild(info);
      box.appendChild(row);
    });

    var actions = el('div', 'actions');
    var ok = el('button', null, 'Salva nello zibaldone');
    ok.onclick = saveNote;
    var no = el('button', 'ghost', 'Annulla');
    no.onclick = function () { pending = null; box.hidden = true; };
    actions.appendChild(ok); actions.appendChild(no);
    box.appendChild(actions);
    box.scrollIntoView({ block: 'nearest' });
  }

  function linkLine(doc) {
    var src = S.sourceById(doc.sourceId);
    if (src && src.kind === 'note' && doc.ext === 'md') return '- [[' + doc.name + ']]';
    return '- Opera: «' + doc.name + '» (' + (src ? src.label + ' · ' : '') + doc.path + ')';
  }

  async function saveNote() {
    if (!pending) return;
    var p = pending;
    var now = new Date();
    var chosen = [];
    Array.prototype.forEach.call($('z-proposal').querySelectorAll('input[type=checkbox]:checked'), function (cb) { chosen.push(p.rel[Number(cb.dataset.i)].doc); });
    var title = safeName($('z-title').value || titleOf(p.text));
    var body = stripFront(p.text);
    var content = '---\ndata: ' + stamp(now) + 'T' + pad(now.getHours()) + ':' + pad(now.getMinutes()) + '\norigine: ' + p.origin + '\n---\n\n' + body + '\n';
    if (chosen.length) content += '\n## Collegamenti\n\n' + chosen.map(linkLine).join('\n') + '\n';

    try {
      var d = await dirs(true);
      var baseName = stamp(now) + ' ' + pad(now.getHours()) + pad(now.getMinutes()) + ' ' + title;
      var name = baseName + '.md';
      var k = 2;
      while (await exists(d.zib, name)) { name = baseName + ' ' + k + '.md'; k++; }
      // la nota viene riletta dopo la scrittura, prima di togliere l'originale dall'inbox
      await V.writeNote(d.zib, name, content);
      if (p.origin === 'inbox') await d.inbox.removeEntry(p.inboxName);
      pending = null;
      $('z-proposal').hidden = true;
      if (p.origin === 'socius') $('z-text').value = '';
      msg('ok', 'Salvata: Socius/zibaldone/' + name + (chosen.length ? ' — ' + S.plural(chosen.length, 'collegamento', 'collegamenti') : ''));
      await refresh();
      S.reindexAll(true);
    } catch (e) {
      msg('ko', 'Nota non salvata: ' + S.errText(e));
    }
  }

  // ------------------------------------------------------------------ avvio
  $('z-propose').onclick = function () {
    var text = $('z-text').value.trim();
    if (!text) { msg('warnt', 'Scrivi prima la riflessione.'); return; }
    propose({ text: text, origin: 'socius' });
  };

  S.onShow.zibaldone = function () {
    V.load().then(refresh);
  };
})();
