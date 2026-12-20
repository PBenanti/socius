/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — ricerca per significato.
   Ogni testo è diviso in passi; un modello locale trasforma ogni passo in un vettore; cercare vuol dire trovare
   i vettori più vicini a quello della domanda. I vettori restano nell'archivio del browser, su questo computer. */
(function () {
  'use strict';
  var S = window.Socius, Core = window.SociusCore, Modelli = window.SociusModelli;
  if (!S || !Modelli) return;
  var $ = function (id) { return document.getElementById(id); };
  var el = S.el;

  var KEY = 'socius.senso';
  var DEF = { on: false, model: 'Xenova/multilingual-e5-small', device: 'auto' };
  var cfg = load();
  var st = { phase: 'off', info: null, error: '', done: 0, total: 0, passages: 0, speed: 0, dl: null, working: false };
  var vec = new Map();          // chiave del documento -> { key, sig, model, dim, pos, len, vecs }
  var model = null, loading = null, jobRun = 0, listeners = [];

  function load() {
    var c = {};
    try { c = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { c = {}; }
    return { on: !!c.on, model: c.model || DEF.model, device: c.device || DEF.device };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* preferenza non conservata */ } }
  function changed() { listeners.forEach(function (fn) { try { fn(st); } catch (e) { /* un ascoltatore in errore non ferma gli altri */ } }); render(); }
  function sigOf(d) { return (d.mtime || 0) + ':' + (d.size || 0); }
  function prefix(kind) { return /e5/i.test(cfg.model) ? (kind === 'q' ? 'query: ' : 'passage: ') : ''; }
  function fresh(d) { var v = vec.get(d.key); return !!(v && v.sig === sigOf(d) && v.model === cfg.model); }
  function mb(n) { return (n / 1048576).toFixed(0) + ' MB'; }

  // ------------------------------------------------------------------ modello
  function ensureModel() {
    if (model && st.phase === 'ready') return Promise.resolve(model);
    if (loading) return loading;
    st.phase = 'loading'; st.error = ''; st.dl = null; changed();
    var m = Modelli.open();
    loading = m.call('load', { task: 'embed', model: cfg.model, device: cfg.device }, function (p) { st.dl = p; render(); })
      .then(function (info) { model = m; st.info = info; st.phase = 'ready'; loading = null; changed(); return m; },
        function (e) { m.close(); model = null; loading = null; st.phase = 'error'; st.error = S.errText(e); changed(); throw e; });
    return loading;
  }

  async function embed(texts, kind) {
    var m = await ensureModel();
    var p = prefix(kind);
    return m.call('embed', { texts: texts.map(function (t) { return p + t; }) });
  }

  // ------------------------------------------------------------------ vettori dei testi
  async function loadVectors() {
    try {
      var rows = await S.store.getAll('vec');
      rows.forEach(function (r) { if (r.model === cfg.model) vec.set(r.key, r); });
    } catch (e) { /* archivio dei vettori non leggibile: si ricalcola */ }
  }

  function pending() { return S.state.docs.filter(function (d) { return d.text && d.text.trim().length > 40 && !fresh(d); }).sort(function (a, b) { return (b.mtime || 0) - (a.mtime || 0); }); }
  function count() {
    var n = 0, p = 0;
    S.state.docs.forEach(function (d) { if (fresh(d)) { n++; p += vec.get(d.key).pos.length; } });
    st.done = n; st.passages = p;
    st.total = S.state.docs.filter(function (d) { return d.text && d.text.trim().length > 40; }).length;
  }

  /* Calcola i vettori dei testi che non li hanno ancora, un documento alla volta. Si può interrompere e riprendere. */
  async function work() {
    var run = ++jobRun;
    if (!cfg.on) return;
    try { await ensureModel(); } catch (e) { return; }
    // i vettori dei testi tolti dall'indice non servono più
    var gone = [];
    vec.forEach(function (v, k) { if (!S.state.byKey.has(k)) gone.push(k); });
    for (var g = 0; g < gone.length; g++) { vec.delete(gone[g]); try { await S.store.del('vec', gone[g]); } catch (e) { /* resta un residuo innocuo */ } }
    var list = pending();
    count(); st.working = list.length > 0; changed();
    var batch = st.info && st.info.device === 'webgpu' ? 16 : 6;
    var t0 = Date.now(), made = 0;
    for (var i = 0; i < list.length; i++) {
      if (run !== jobRun || !cfg.on) return;
      var d = list[i];
      if (!S.state.byKey.has(d.key)) continue;
      var parts = Core.chunks(d.text, 700, 1200);
      if (!parts.length) continue;
      var dim = 0, all = null;
      try {
        for (var a = 0; a < parts.length; a += batch) {
          if (run !== jobRun || !cfg.on) return;
          var slice = parts.slice(a, a + batch);
          var out = await embed(slice.map(function (c) { return d.text.substr(c.pos, c.len); }), 'p');
          if (!all) { dim = out.dim; all = new Int8Array(parts.length * dim); }
          for (var x = 0; x < out.vecs.length; x++) all[a * dim + x] = Math.max(-127, Math.min(127, Math.round(out.vecs[x] * 127)));
          made += slice.length;
          st.speed = made / Math.max(0.5, (Date.now() - t0) / 1000);
        }
      } catch (e) { st.error = 'Calcolo interrotto su «' + d.name + '»: ' + S.errText(e); st.working = false; changed(); return; }
      var row = { key: d.key, sig: sigOf(d), model: cfg.model, dim: dim, pos: Int32Array.from(parts.map(function (c) { return c.pos; })), len: Int32Array.from(parts.map(function (c) { return c.len; })), vecs: all };
      vec.set(d.key, row);
      try { await S.store.put('vec', row); } catch (e) { /* resta in memoria per questa sessione */ }
      count(); changed();
    }
    if (run === jobRun) { st.working = false; count(); changed(); }
  }

  // ------------------------------------------------------------------ ricerca
  /* I passi più vicini per significato a un testo. Restituisce [{ doc, pos, len, text, score, senso: true }]. */
  async function search(text, opts) {
    opts = opts || {};
    if (!cfg.on) throw new Error('la ricerca per significato non è attiva');
    var q = (text || '').trim().slice(0, 2000);
    if (!q) return [];
    var out = await embed([q], 'q');
    var qv = out.vecs, dim = out.dim;
    var docs = opts.docs || S.state.docs;
    var max = opts.max || 10, perDoc = opts.perDoc || 3;
    var found = [];
    var sum = 0, sq = 0, cnt = 0;
    docs.forEach(function (d) {
      var v = vec.get(d.key);
      if (!v || v.model !== cfg.model || v.dim !== dim || v.sig !== sigOf(d)) return;
      var local = [];
      var n = v.pos.length, V = v.vecs;
      for (var i = 0; i < n; i++) {
        var s = 0, o = i * dim;
        for (var j = 0; j < dim; j++) s += qv[j] * V[o + j];
        s /= 127; sum += s; sq += s * s; cnt++;
        local.push({ i: i, score: s });
      }
      local.sort(function (a, b) { return b.score - a.score; });
      local.slice(0, perDoc).forEach(function (h) { found.push({ doc: d, pos: v.pos[h.i], len: v.len[h.i], score: h.score }); });
    });
    found.sort(function (a, b) { return b.score - a.score; });
    // quanto un passo si stacca dalla media di tutti i passi: serve a non proporre vicinanze deboli
    var mean = cnt ? sum / cnt : 0, sd = cnt ? Math.sqrt(Math.max(1e-9, sq / cnt - mean * mean)) : 1;
    found.forEach(function (h) { h.z = (h.score - mean) / sd; });
    return found.slice(0, max).map(function (h) { h.text = h.doc.text.substr(h.pos, h.len); h.senso = true; h.shared = []; return h; });
  }

  /* Aggiunge ai passi trovati per parole quelli vicini per significato, senza doppioni. Se la ricerca non è pronta, lascia tutto com'è. */
  async function merge(lexical, text, opts) {
    opts = opts || {};
    if (!usable()) return lexical;
    var sem;
    try { sem = await search(text, { docs: opts.docs, max: opts.max || 8, perDoc: opts.perDoc || 2 }); } catch (e) { return lexical; }
    var out = lexical.slice();
    sem.forEach(function (p) {
      if (p.z < 2) return;          // solo i passi nettamente più vicini degli altri
      var dup = out.some(function (o) { return o.doc === p.doc && (opts.byDoc || (o.pos < p.pos + p.len && p.pos < o.pos + o.len)); });
      if (!dup && out.length < (opts.total || 12)) out.push(p);
    });
    return out;
  }
  function usable() { return cfg.on && st.phase === 'ready' && st.passages > 0; }

  // ------------------------------------------------------------------ Memoria dell'opera: cerca per significato
  var askId = 0;
  function memoria(q, box, opts) {
    var my = ++askId;
    box.textContent = '';
    if (!cfg.on) {
      var p = el('p', 'empty', 'La ricerca per significato trova i passi che parlano della stessa cosa anche con altre parole. Va attivata una volta: scarica un modello che poi lavora su questo computer. ');
      var b = el('button', 'small', 'Apri le impostazioni'); b.onclick = function () { S.showView('modello'); var c = $('set-senso'); if (c) c.scrollIntoView({ block: 'start' }); };
      p.appendChild(b); box.appendChild(p); return;
    }
    if (st.phase === 'error') { box.appendChild(el('p', 'empty', 'Il modello non è partito: ' + st.error)); return; }
    if (!q.trim()) { box.appendChild(el('p', 'empty', 'Scrivi una domanda, una tesi o un\'idea, con parole tue: Socius cerca i passi che ne parlano, anche se usano termini diversi o un\'altra lingua.')); return; }
    box.appendChild(el('p', 'empty', st.phase === 'ready' ? 'Ricerca…' : 'Avvio del modello…'));
    search(q, { docs: opts && opts.sourceId ? S.state.docs.filter(function (d) { return d.sourceId === opts.sourceId; }) : null, max: 30, perDoc: 3 }).then(function (found) {
      if (my !== askId) return;
      box.textContent = '';
      var part = st.done < st.total ? ' Sono pronti ' + st.done + ' testi su ' + st.total + ': gli altri arrivano man mano.' : '';
      if (!found.length) { box.appendChild(el('div', 'summary', 'Nessun passo ancora confrontabile.' + part)); return; }
      box.appendChild(el('div', 'summary', S.plural(found.length, 'passo vicino', 'passi più vicini') + ' per significato, dal più affine.' + part));
      found.forEach(function (h) {
        var d = h.doc, src = S.sourceById(d.sourceId);
        var card = el('div', 'res');
        card.appendChild(el('div', 'res-title', d.name));
        var meta = el('div', 'res-meta');
        if (src) meta.appendChild(el('span', 'pill', src.label));
        meta.appendChild(document.createTextNode(S.fmtDate(d.mtime) + ' · affinità ' + Math.round(h.score * 100) + ' su 100 · ' + d.path));
        card.appendChild(meta);
        card.appendChild(el('div', 'snip', h.text.length > 420 ? h.text.slice(0, 420) + '…' : h.text));
        card.onclick = function () { S.openReader(d, [], h.pos, [{ pos: h.pos, len: h.len }]); card.classList.add('open'); };
        box.appendChild(card);
      });
    }, function (e) {
      if (my !== askId) return;
      box.textContent = '';
      box.appendChild(el('p', 'empty', 'Ricerca non riuscita: ' + S.errText(e)));
    });
  }

  // ------------------------------------------------------------------ impostazioni
  function render() {
    var box = $('set-senso');
    if (!box) return;
    var keep = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id : '';
    if (keep === 'sn-model') return;         // non si ridisegna mentre si scrive il nome del modello
    box.textContent = '';
    box.appendChild(el('h2', null, 'Ricerca per significato'));
    box.appendChild(el('p', 'meta', 'Trova i passi che parlano della stessa cosa anche con parole diverse o in un\'altra lingua. Alla prima attivazione Socius scarica un modello da huggingface.co (tra 100 e 250 MB circa, secondo il dispositivo) e lo conserva nel browser; da lì in poi il calcolo avviene su questo computer e i tuoi testi non vengono inviati.'));
    var line = el('div', 'meta');
    if (!cfg.on) line.textContent = 'Non attiva.';
    else if (st.phase === 'loading') line.textContent = 'Avvio del modello' + (st.dl && st.dl.total ? ': scaricati ' + mb(st.dl.loaded) + ' di ' + mb(st.dl.total) : '…');
    else if (st.phase === 'error') { line.className = 'meta ko'; line.textContent = 'Il modello non è partito: ' + st.error; }
    else if (st.phase === 'ready') {
      line.className = 'meta ok';
      line.textContent = 'Attiva su ' + (st.info.device === 'webgpu' ? 'scheda grafica' + (st.info.gpu ? ' (' + st.info.gpu + ')' : '') : 'processore') + '. ' +
        (st.working ? 'Preparazione dei testi: ' + st.done + ' su ' + st.total + (st.speed ? ', circa ' + st.speed.toFixed(st.speed < 10 ? 1 : 0) + ' passi al secondo' : '') + '.' : st.done + ' testi su ' + st.total + ' pronti, ' + st.passages.toLocaleString('it-IT') + ' passi.');
    }
    box.appendChild(line);
    if (st.info && st.info.note) box.appendChild(el('div', 'meta warnt', st.info.note));
    if (cfg.on && st.phase !== 'error' && st.error) box.appendChild(el('div', 'meta warnt', st.error));

    var form = el('div', 'form');
    var l1 = el('label', null, 'Dove calcolare');
    var dev = document.createElement('select'); dev.id = 'sn-device';
    [['auto', 'Automatico: scheda grafica se c\'è'], ['webgpu', 'Scheda grafica (WebGPU)'], ['wasm', 'Processore']].forEach(function (o) { dev.appendChild(new Option(o[1], o[0])); });
    dev.value = cfg.device;
    dev.onchange = function () { cfg.device = dev.value; save(); if (cfg.on) restart(); };
    l1.appendChild(dev); form.appendChild(l1);
    var l2 = el('label', null, 'Modello');
    var mi = document.createElement('input'); mi.type = 'text'; mi.id = 'sn-model'; mi.spellcheck = false; mi.value = cfg.model; mi.dataset.nomic = '1';
    mi.onchange = function () { var v = mi.value.trim() || DEF.model; if (v === cfg.model) return; cfg.model = v; save(); vec.clear(); loadVectors().then(function () { if (cfg.on) restart(); else { count(); render(); } }); };
    l2.appendChild(mi);
    l2.appendChild(el('span', 'meta', 'Predefinito: ' + DEF.model + ', multilingue. Cambiandolo i vettori vanno ricalcolati.'));
    form.appendChild(l2);
    var act = el('div', 'actions');
    var on = el('button', null, cfg.on ? 'Sospendi' : 'Attiva'); on.id = 'sn-on';
    on.onclick = function () { cfg.on = !cfg.on; save(); if (cfg.on) work(); else { jobRun++; st.working = false; st.phase = model ? 'ready' : 'off'; changed(); } };
    act.appendChild(on);
    if (st.phase === 'error') { var re = el('button', 'ghost', 'Riprova'); re.onclick = restart; act.appendChild(re); }
    var wipe = el('button', 'ghost', 'Cancella i vettori'); wipe.id = 'sn-wipe';
    wipe.onclick = async function () {
      if (!window.confirm('Cancellare i vettori calcolati? I testi non vengono toccati; alla prossima attivazione andranno ricalcolati.')) return;
      jobRun++; cfg.on = false; save();
      var keys = Array.from(vec.keys());
      vec.clear();
      for (var i = 0; i < keys.length; i++) { try { await S.store.del('vec', keys[i]); } catch (e) { /* residuo innocuo */ } }
      st.working = false; count(); changed();
    };
    act.appendChild(wipe);
    form.appendChild(act);
    box.appendChild(form);
    if (keep && $(keep)) $(keep).focus();
  }

  function restart() {
    jobRun++;
    if (model) { model.close(); model = null; }
    loading = null; st.phase = 'off'; st.info = null; st.error = '';
    work();
  }

  window.SociusSenso = {
    get on() { return cfg.on; }, get usable() { return usable(); }, state: st,
    search: search, merge: merge, memoria: memoria, onChange: function (fn) { listeners.push(fn); },
    enable: function () { if (!cfg.on) { cfg.on = true; save(); work(); } }
  };

  loadVectors().then(function () {
    count(); render();
    if (cfg.on) setTimeout(work, 1500);
  });
  S.onIndex.push(function () { count(); if (cfg.on) work(); else render(); });
})();
