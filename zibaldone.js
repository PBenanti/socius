/* Socius — Zibaldone: cattura delle riflessioni, collegamenti proposti e confermati,
   scrittura delle note in Socius/zibaldone dentro il vault di Obsidian.
   È l'unica parte dell'app che scrive su disco, e soltanto nella cartella Socius/. */
(function () {
  'use strict';

  var S = window.Socius, Core = window.SociusCore;
  if (!S || !document.getElementById('view-zibaldone')) return;
  var $ = function (id) { return document.getElementById(id); };
  var el = S.el;

  var vault = null;       // cartella del vault, con permesso di scrittura
  var perm = 'prompt';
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
    var root = await vault.getDirectoryHandle('Socius', { create: create });
    return {
      inbox: await root.getDirectoryHandle('inbox', { create: create }),
      zib: await root.getDirectoryHandle('zibaldone', { create: create })
    };
  }
  async function exists(dir, name) {
    try { await dir.getFileHandle(name); return true; } catch (e) { return false; }
  }
  async function listNotes(dir) {
    var out = [];
    for await (var entry of dir.values()) {
      if (entry.kind !== 'file' || !/\.(md|txt)$/i.test(entry.name) || entry.name[0] === '.') continue;
      try { var f = await entry.getFile(); out.push({ name: entry.name, mtime: f.lastModified, text: await f.text() }); }
      catch (e) { /* file non leggibile: si salta */ }
    }
    return out;
  }

  // ------------------------------------------------------------------ vault
  async function chooseVault() {
    var handle;
    try { handle = await window.showDirectoryPicker({ mode: 'readwrite' }); }
    catch (e) { return; }
    var isVault = true;
    try { await handle.getDirectoryHandle('.obsidian'); } catch (e) { isVault = false; }
    if (!isVault && !window.confirm('«' + handle.name + '» non sembra un vault di Obsidian (manca la cartella .obsidian). Usarla comunque?')) return;
    vault = handle;
    perm = 'granted';
    await S.kvSet('vault', handle);
    try { await dirs(true); } catch (e) { msg('ko', 'Impossibile creare la cartella Socius: ' + S.errText(e)); }
    refresh();
  }

  async function regrant() {
    try { perm = await vault.requestPermission({ mode: 'readwrite' }); } catch (e) { perm = 'denied'; }
    refresh();
  }

  function renderSetup() {
    var box = $('z-setup');
    box.textContent = '';
    if (!S.canPick) { box.hidden = false; $('z-main').hidden = true; box.appendChild(el('p', null, 'Questo browser non può scrivere nelle cartelle del disco. Usa Edge o Chrome su Windows.')); return true; }
    if (!vault) {
      box.hidden = false; $('z-main').hidden = true;
      box.appendChild(el('p', null, 'Per usare lo Zibaldone indica il vault di Obsidian. Socius chiede il permesso di scrittura e crea al suo interno la cartella Socius, con le sottocartelle inbox e zibaldone. Non tocca nient\'altro.'));
      var b = el('button', null, 'Scegli il vault di Obsidian');
      b.onclick = chooseVault;
      box.appendChild(b);
      return true;
    }
    if (perm !== 'granted') {
      box.hidden = false; $('z-main').hidden = true;
      box.appendChild(el('p', null, 'L\'accesso in scrittura al vault «' + vault.name + '» va riconfermato.'));
      var r = el('button', null, 'Riconferma l\'accesso');
      r.onclick = regrant;
      box.appendChild(r);
      return true;
    }
    box.hidden = true; $('z-main').hidden = false;
    return false;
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

  function propose(p) {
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
    pending.rel = rel;
    if (!S.state.docs.length) box.appendChild(el('p', 'meta', 'Nessun testo indicizzato: aggiungi le fonti per ricevere proposte di collegamento.'));
    else if (!rel.length) box.appendChild(el('p', 'meta', 'Nessun testo indicizzato ha abbastanza termini in comune con questa riflessione.'));
    else box.appendChild(el('p', 'meta', 'Scelti per termini rari in comune, non per significato. Spunta quelli pertinenti: solo questi vengono scritti nella nota.'));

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
      info.appendChild(el('div', 'meta', 'In comune: ' + r.shared.join(', ')));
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
      var fh = await d.zib.getFileHandle(name, { create: true });
      var w = await fh.createWritable();
      await w.write(content);
      await w.close();
      // controllo: la nota deve essere rileggibile prima di togliere l'originale dall'inbox
      var check = await (await fh.getFile()).text();
      if (check !== content) throw new Error('la nota scritta non coincide con il testo');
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
    (async function () {
      if (vault) { try { perm = await vault.queryPermission({ mode: 'readwrite' }); } catch (e) { perm = 'denied'; } }
      refresh();
    })();
  };

  (async function () {
    try { vault = (await S.kvGet('vault')) || null; } catch (e) { vault = null; }
  })();
})();
