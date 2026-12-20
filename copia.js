/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — copia di sicurezza e trasferimento: ciò che vive nell'archivio del browser (impostazioni, indice dei testi,
   biblioteca di Zotero, stati dello Schedario, progetti, mappe tenute nel browser) in un solo file, da riportare
   su un altro computer o dopo aver cancellato i dati del sito. Le cartelle non si possono portare: si ricollegano. */
(function () {
  'use strict';

  var S = window.Socius;
  if (!S) return;
  var el = S.el;
  var view = document.getElementById('view-modello');
  if (!view) return;

  function isHandle(v) { return !!v && typeof v === 'object' && typeof v.kind === 'string' && typeof v.queryPermission === 'function'; }
  function stripKeys(o) {
    if (!o || typeof o !== 'object') return o;
    if (Array.isArray(o)) return o.map(stripKeys);
    var out = {};
    Object.keys(o).forEach(function (k) { if (/^(key|apiKey|api_key|token)$/i.test(k)) return; out[k] = stripKeys(o[k]); });
    return out;
  }

  /* Raccoglie la copia. opts: { docs, keys } */
  async function collect(opts) {
    var out = { socius: 1, version: S.version, when: Date.now(), local: {}, kv: {}, handles: {}, sources: [], docs: [] };
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k.indexOf('socius.') !== 0) continue;
      var v = localStorage.getItem(k);
      if (!opts.keys) {
        if (k === 'socius.zotero') continue;
        try { var parsed = JSON.parse(v); if (parsed && typeof parsed === 'object') v = JSON.stringify(stripKeys(parsed)); } catch (e) { /* non è JSON: resta com'è */ }
      }
      out.local[k] = v;
    }
    var keys = await S.kvKeys();
    for (var j = 0; j < keys.length; j++) {
      var val = await S.kvGet(keys[j]);
      if (isHandle(val)) { out.handles[keys[j]] = val.name; continue; }     // le cartelle non si portano: si ricollegano
      if (val != null) out.kv[keys[j]] = val;
    }
    out.sources = S.state.sources.map(function (s) { return { id: s.id, label: s.label, kind: s.kind, folder: s.folder, stats: s.stats || null, skip: s.skip || {} }; });
    if (opts.docs) out.docs = S.state.docs.map(function (d) { var o = { key: d.key, sourceId: d.sourceId, path: d.path, name: d.name, ext: d.ext, mtime: d.mtime, size: d.size, text: d.text }; if (d.pages) o.pages = d.pages; return o; });
    return out;
  }
  async function pack(obj) {
    var raw = new Blob([JSON.stringify(obj)]);
    if (typeof CompressionStream !== 'function') return raw;
    return new Response(raw.stream().pipeThrough(new CompressionStream('gzip'))).blob();
  }
  async function unpack(file) {
    var buf = new Uint8Array(await file.arrayBuffer()), text;
    if (buf[0] === 0x1f && buf[1] === 0x8b) {
      if (typeof DecompressionStream !== 'function') throw new Error('questo browser non sa aprire la copia compressa');
      text = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    } else text = new TextDecoder().decode(buf);
    var obj;
    try { obj = JSON.parse(text); } catch (e) { throw new Error('il file non è una copia di Socius'); }
    if (!obj || obj.socius !== 1 || !obj.local || !obj.kv) throw new Error('il file non è una copia di Socius');
    return obj;
  }
  /* Riporta la copia in questo browser. Le fonti che qui non ci sono arrivano senza cartella: vanno ricollegate. */
  async function restore(obj, say) {
    Object.keys(obj.local).forEach(function (k) { if (k.indexOf('socius.') === 0) { try { localStorage.setItem(k, obj.local[k]); } catch (e) { /* archivio pieno */ } } });
    var keys = Object.keys(obj.kv);
    for (var i = 0; i < keys.length; i++) await S.kvSet(keys[i], obj.kv[keys[i]]);
    var have = {}, added = {};
    S.state.sources.forEach(function (s) { have[s.id] = true; });
    for (var j = 0; j < (obj.sources || []).length; j++) {
      var s = obj.sources[j];
      if (have[s.id]) continue;
      await S.store.put('sources', { id: s.id, label: s.label, kind: s.kind, folder: s.folder, handle: null, stats: s.stats || null, skip: s.skip || {} });
      added[s.id] = true;
    }
    var docs = (obj.docs || []).filter(function (d) { return added[d.sourceId]; }), n = 0;
    for (var d = 0; d < docs.length; d++) {
      await S.store.put('docs', docs[d]);
      if (++n % 100 === 0) say('Testi riportati: ' + n + ' di ' + docs.length + '…');
    }
    return { sources: Object.keys(added).length, docs: docs.length, kv: keys.length };
  }

  // ------------------------------------------------------------------ il riquadro nelle Impostazioni
  view.appendChild(el('h2', 'sect', 'Copia di sicurezza e trasferimento'));
  view.appendChild(el('p', 'hint', 'Per cambiare computer o browser senza ricostruire tutto, e per non perdere il lavoro se i dati del sito vengono cancellati.'));
  var card = el('div', 'card'); card.id = 'copia-card';
  card.appendChild(el('p', null, 'La copia è un solo file con ciò che Socius tiene nel browser: impostazioni, fonti e indice dei testi, biblioteca di Zotero, stati dello Schedario, progetti, mappe tenute nel browser. Le cartelle e il vault non ci sono: restano dove sono, e sul nuovo computer basta indicarle di nuovo.'));
  var l1 = el('label', 'chk'), c1 = el('input'); c1.type = 'checkbox'; c1.checked = true; c1.id = 'copia-docs';
  l1.appendChild(c1); l1.appendChild(document.createTextNode(' Includi l\'indice dei testi ')); l1.appendChild(el('span', 'meta', '— il file è più grande, ma sul nuovo computer i testi non vanno riletti'));
  var l2 = el('label', 'chk'), c2 = el('input'); c2.type = 'checkbox'; c2.id = 'copia-keys';
  l2.appendChild(c2); l2.appendChild(document.createTextNode(' Includi le chiavi (modello cloud, Zotero) ')); l2.appendChild(el('span', 'meta', '— solo se il file resta in mani tue: chi lo apre legge le chiavi'));
  card.appendChild(l1); card.appendChild(l2);
  var acts = el('div', 'actions');
  var out = el('button', null, 'Scarica la copia'); out.id = 'copia-out';
  var inp = el('input'); inp.type = 'file'; inp.accept = '.socius,.gz,.json'; inp.hidden = true; inp.id = 'copia-file';
  var back = el('button', 'ghost', 'Ripristina da una copia…'); back.id = 'copia-in';
  var msg = el('div', 'progress'); msg.id = 'copia-msg';
  function say(t, cls) { msg.className = 'progress ' + (cls || ''); msg.textContent = t; }
  out.onclick = async function () {
    out.disabled = true; say('Preparazione della copia…');
    try {
      var obj = await collect({ docs: c1.checked, keys: c2.checked });
      var blob = await pack(obj);
      var day = new Date().toISOString().slice(0, 10);
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'socius-copia-' + day + '.socius';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      try { localStorage.setItem('socius.copia', String(Date.now())); } catch (e) { /* non conservato */ }
      say('Copia scaricata (' + (blob.size / 1048576).toFixed(1).replace('.', ',') + ' MB): ' + S.plural(obj.sources.length, 'fonte', 'fonti') + ', ' + S.plural(obj.docs.length, 'testo', 'testi') + (c2.checked ? ', chiavi comprese' : ', senza le chiavi') + '.', 'ok');
    } catch (e) { say('Copia non riuscita: ' + S.errText(e), 'ko'); }
    out.disabled = false;
  };
  back.onclick = function () { inp.click(); };
  inp.onchange = async function () {
    var f = inp.files[0]; inp.value = '';
    if (!f) return;
    try {
      say('Lettura della copia…');
      var obj = await unpack(f);
      var txt = 'Ripristinare la copia del ' + S.fmtDate(obj.when) + ' (Socius ' + obj.version + ')?\n\n' +
        '• ' + S.plural((obj.sources || []).length, 'fonte', 'fonti') + ' e ' + S.plural((obj.docs || []).length, 'testo', 'testi') + ' dell\'indice\n' +
        '• impostazioni, Zotero, Schedario, progetti e mappe del browser: quelli della copia prendono il posto di quelli presenti qui\n' +
        '• le fonti già presenti in questo browser restano come sono\n\nAlla fine la pagina si ricarica.';
      if (!window.confirm(txt)) { say(''); return; }
      var r = await restore(obj, say);
      say('Copia ripristinata: ' + S.plural(r.sources, 'fonte', 'fonti') + ' da ricollegare, ' + S.plural(r.docs, 'testo', 'testi') + '. Ricarico…', 'ok');
      setTimeout(function () { location.hash = r.sources ? 'fonti' : ''; location.reload(); }, 900);
    } catch (e) { say('Ripristino non riuscito: ' + S.errText(e), 'ko'); }
  };
  acts.appendChild(out); acts.appendChild(back); acts.appendChild(inp);
  card.appendChild(acts); card.appendChild(msg);
  var last = 0; try { last = Number(localStorage.getItem('socius.copia')) || 0; } catch (e) { last = 0; }
  if (last) say('Ultima copia scaricata il ' + S.fmtDate(last) + '.');
  view.appendChild(card);

  window.SociusCopia = { collect: collect, restore: restore, unpack: unpack };
})();
