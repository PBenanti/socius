/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — vault di Obsidian: la cartella in cui l'app scrive, condivisa da Zibaldone e Officina.
   L'app scrive soltanto dentro Socius/. */
(function () {
  'use strict';
  var S = window.Socius;
  if (!S) return;
  var handle = null, perm = 'prompt', loaded = false;

  async function load() {
    if (!loaded) {
      loaded = true;
      try { handle = (await S.kvGet('vault')) || null; } catch (e) { handle = null; }
    }
    if (handle) { try { perm = await handle.queryPermission({ mode: 'readwrite' }); } catch (e) { perm = 'denied'; } }
  }

  async function choose() {
    var h;
    try { h = await window.showDirectoryPicker({ mode: 'readwrite' }); }
    catch (e) { return false; }
    var isVault = true;
    try { await h.getDirectoryHandle('.obsidian'); } catch (e) { isVault = false; }
    if (!isVault && !window.confirm('«' + h.name + '» non sembra un vault di Obsidian (manca la cartella .obsidian). Usarla comunque?')) return false;
    handle = h; perm = 'granted'; loaded = true;
    await S.kvSet('vault', h);
    return true;
  }

  async function regrant() {
    try { perm = await handle.requestPermission({ mode: 'readwrite' }); } catch (e) { perm = 'denied'; }
    return perm === 'granted';
  }

  /* Sottocartella di Socius/ nel vault. */
  async function dir(name, create) {
    var root = await handle.getDirectoryHandle('Socius', { create: !!create });
    return root.getDirectoryHandle(name, { create: !!create });
  }

  /* Se il vault non è pronto, riempie `box` con la richiesta adatta e restituisce true. */
  function setupCard(box, intro, onReady) {
    box.textContent = '';
    if (!S.canPick) { box.hidden = false; box.appendChild(S.el('p', null, 'Questo browser non può scrivere nelle cartelle del disco. Usa Edge o Chrome su Windows.')); return true; }
    if (!handle) {
      box.hidden = false;
      box.appendChild(S.el('p', null, intro));
      var b = S.el('button', null, 'Scegli il vault di Obsidian');
      b.onclick = async function () { if (await choose()) onReady(); };
      box.appendChild(b);
      return true;
    }
    if (perm !== 'granted') {
      box.hidden = false;
      box.appendChild(S.el('p', null, 'L\'accesso in scrittura al vault «' + handle.name + '» va riconfermato.'));
      var r = S.el('button', null, 'Riconferma l\'accesso');
      r.onclick = async function () { await regrant(); onReady(); };
      box.appendChild(r);
      return true;
    }
    box.hidden = true;
    return false;
  }

  async function listNotes(d) {
    var out = [];
    for await (var entry of d.values()) {
      if (entry.kind !== 'file' || !/\.(md|txt)$/i.test(entry.name) || entry.name[0] === '.') continue;
      try { var f = await entry.getFile(); out.push({ name: entry.name, mtime: f.lastModified, text: await f.text() }); }
      catch (e) { /* file non leggibile: si salta */ }
    }
    return out;
  }

  /* File di una cartella il cui nome soddisfa `re`, con il loro testo. */
  async function listFiles(d, re) {
    var out = [];
    for await (var entry of d.values()) {
      if (entry.kind !== 'file' || !re.test(entry.name) || entry.name[0] === '.') continue;
      try { var f = await entry.getFile(); out.push({ name: entry.name, mtime: f.lastModified, text: await f.text() }); }
      catch (e) { /* file non leggibile: si salta */ }
    }
    return out;
  }

  async function writeNote(d, name, content) {
    var fh = await d.getFileHandle(name, { create: true });
    var w = await fh.createWritable();
    await w.write(content);
    await w.close();
    var check = await (await fh.getFile()).text();
    if (check !== content) throw new Error('la nota scritta non coincide con il testo');
  }

  async function exists(d, name) { try { await d.getFileHandle(name); return true; } catch (e) { return false; } }

  function safeName(s) {
    return s.replace(/[\\\/:*?"<>|#^\[\]]/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 70) || 'Senza titolo';
  }

  /* Intestazione di una nota: righe «chiave: valore» tra due righe di tre trattini.
     front() restituisce { fields: [[chiave, valore]], body, get(chiave) }; le righe non riconosciute sono conservate. */
  function unquote(v) {
    if (v.length >= 2 && v[0] === '"' && v[v.length - 1] === '"') return v.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    if (v.length >= 2 && v[0] === "'" && v[v.length - 1] === "'") return v.slice(1, -1).replace(/''/g, "'");
    return v;
  }
  function quote(v) {
    if (/^[\p{L}\p{N}][^:#"'\[\]{}|>&*!%@`]*$/u.test(v) && !/\s$/.test(v)) return v;
    return '"' + v.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  }
  function front(text) {
    var m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
    var fields = [], body = text;
    if (m) {
      body = text.slice(m[0].length);
      m[1].split(/\r?\n/).forEach(function (line) {
        var k = /^([^:#\s][^:]*):\s*(.*)$/.exec(line);
        if (k) fields.push([k[1].trim(), unquote(k[2].trim())]); else if (line.trim()) fields.push([null, line]);
      });
    }
    return { has: !!m, fields: fields, body: body, get: function (key) { for (var i = 0; i < fields.length; i++) if (fields[i][0] === key) return fields[i][1]; return ''; } };
  }
  function setField(fields, key, value) {
    for (var i = 0; i < fields.length; i++) if (fields[i][0] === key) { if (value === null || value === '') fields.splice(i, 1); else fields[i][1] = value; return; }
    if (value !== null && value !== '') fields.push([key, value]);
  }
  function frontText(fields, body) {
    var head = fields.map(function (f) { return f[0] === null ? f[1] : f[0] + ': ' + quote(f[1]); }).join('\n');
    return '---\n' + head + '\n---\n' + String(body || '').replace(/^\r?\n*/, '\n');
  }

  window.SociusVault = { front: front, setField: setField, frontText: frontText,  load: load, choose: choose, regrant: regrant, dir: dir, setupCard: setupCard, listNotes: listNotes, listFiles: listFiles, writeNote: writeNote, exists: exists, safeName: safeName,
    get name() { return handle ? handle.name : ''; },
    get ready() { return !!handle && perm === 'granted'; } };
})();
