/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — modello linguistico: locale (LM Studio) oppure API cloud.
   Espone SociusModel.chat() per le funzioni che useranno il modello
   e gestisce la sezione «Modello». La configurazione resta in questo browser. */
(function () {
  'use strict';

  var KEY = 'socius.model';
  var DEFAULTS = {
    provider: 'lmstudio',
    lmstudio: { url: 'http://localhost:1234/v1', key: '', model: '' },
    anthropic: { url: 'https://api.anthropic.com/v1', key: '', model: '' },
    openai: { url: 'https://api.openai.com/v1', key: '', model: '' }
  };
  var LABEL = { lmstudio: 'Locale — LM Studio', anthropic: 'Cloud — Anthropic (Claude)', openai: 'Cloud — servizio compatibile OpenAI' };

  function load() {
    var cfg = JSON.parse(JSON.stringify(DEFAULTS));
    try {
      var saved = JSON.parse(localStorage.getItem(KEY) || '{}');
      if (saved.provider && cfg[saved.provider]) cfg.provider = saved.provider;
      ['lmstudio', 'anthropic', 'openai'].forEach(function (p) { if (saved[p]) Object.assign(cfg[p], saved[p]); });
    } catch (e) { /* configurazione illeggibile: si riparte dai valori iniziali */ }
    return cfg;
  }
  function save(cfg) { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* archivio non disponibile */ } }

  function base(c) { return (c.url || '').trim().replace(/\/+$/, ''); }
  function timeout(ms) { var a = new AbortController(); setTimeout(function () { a.abort(); }, ms); return a.signal; }

  function headers(provider, c) {
    var h = { 'Content-Type': 'application/json' };
    if (provider === 'anthropic') {
      h['x-api-key'] = c.key;
      h['anthropic-version'] = '2023-06-01';
      h['anthropic-dangerous-direct-browser-access'] = 'true';
    } else if (c.key) {
      h['Authorization'] = 'Bearer ' + c.key;
    }
    return h;
  }

  async function fail(r) {
    var detail = '';
    try { var j = await r.json(); detail = (j.error && (j.error.message || j.error)) || j.message || ''; } catch (e) { /* risposta senza dettagli */ }
    var msg = 'risposta ' + r.status;
    if (r.status === 401 || r.status === 403) msg = 'chiave rifiutata (' + r.status + ')';
    if (r.status === 404) msg = 'indirizzo o modello non trovato (404)';
    if (r.status === 429) msg = 'limite di richieste o credito esaurito (429)';
    throw new Error(msg + (detail ? ': ' + String(detail).slice(0, 160) : ''));
  }

  function explain(e, provider) {
    if (e && e.name === 'AbortError') return 'tempo scaduto';
    if (e instanceof TypeError) return provider === 'lmstudio'
      ? 'server non raggiungibile: avvia il server di LM Studio e attiva CORS nelle sue impostazioni'
      : 'servizio non raggiungibile dal browser (rete assente o servizio che non accetta chiamate dirette)';
    return (e && e.message) || String(e);
  }

  async function listModels(cfg, provider) {
    provider = provider || cfg.provider;
    var c = cfg[provider];
    if (provider !== 'lmstudio' && !c.key) throw new Error('manca la chiave API');
    var r = await fetch(base(c) + '/models' + (provider === 'anthropic' ? '?limit=100' : ''), { headers: headers(provider, c), signal: timeout(15000) });
    if (!r.ok) await fail(r);
    var j = await r.json();
    return (j.data || []).map(function (m) { return m.id; }).filter(Boolean);
  }

  /* req: { system, messages: [{ role: 'user' | 'assistant', content }], maxTokens, temperature } → testo della risposta */
  async function chat(cfg, req, provider) {
    provider = provider || cfg.provider;
    var c = cfg[provider];
    if (!c.model) throw new Error('nessun modello scelto');
    if (provider !== 'lmstudio' && !c.key) throw new Error('manca la chiave API');
    var body, url;
    if (provider === 'anthropic') {
      url = base(c) + '/messages';
      body = { model: c.model, max_tokens: req.maxTokens || 1024, messages: req.messages };
      if (req.system) body.system = req.system;
    } else {
      url = base(c) + '/chat/completions';
      var msgs = req.system ? [{ role: 'system', content: req.system }].concat(req.messages) : req.messages;
      body = { model: c.model, messages: msgs, max_tokens: req.maxTokens || 1024 };
    }
    if (typeof req.temperature === 'number') body.temperature = req.temperature;
    var r = await fetch(url, { method: 'POST', headers: headers(provider, c), body: JSON.stringify(body), signal: timeout(req.timeoutMs || 180000) });
    if (!r.ok) await fail(r);
    var j = await r.json();
    if (provider === 'anthropic') {
      return (j.content || []).filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('');
    }
    return (((j.choices || [])[0] || {}).message || {}).content || '';
  }

  function isCloud(cfg) { return cfg.provider !== 'lmstudio'; }
  function describe(cfg) {
    var c = cfg[cfg.provider];
    return LABEL[cfg.provider] + (c.model ? ' · ' + c.model : ' · nessun modello scelto');
  }

  var api = { load: load, save: save, listModels: listModels, chat: chat, isCloud: isCloud, describe: describe, explain: explain };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  window.SociusModel = api;

  // ------------------------------------------------------------------ scheda «Modello»
  function $(id) { return document.getElementById(id); }
  if (!$('view-modello')) return;

  var cfg = load();

  function current() { return document.querySelector('input[name=provider]:checked').value; }

  function fillForm() {
    var p = cfg.provider;
    Array.prototype.forEach.call(document.querySelectorAll('input[name=provider]'), function (r) { r.checked = (r.value === p); });
    var c = cfg[p];
    $('m-url').value = c.url;
    $('m-key').value = c.key;
    $('m-key-row').hidden = (p === 'lmstudio');
    $('m-url-row').hidden = (p === 'anthropic');
    $('m-key-hint').textContent = p === 'anthropic' ? 'Si crea su console.anthropic.com, alla voce API keys.' : 'La chiave del servizio scelto. Lascia vuoto se non serve.';
    setModels(c.model ? [c.model] : [], c.model);
    $('m-cloud').hidden = (p === 'lmstudio');
    $('m-local').hidden = (p !== 'lmstudio');
    $('m-active').textContent = describe(cfg);
    $('m-out').textContent = '';
  }

  function setModels(list, selected) {
    var sel = $('m-model');
    sel.textContent = '';
    if (!list.length) sel.appendChild(new Option('— premi «Carica i modelli» —', ''));
    list.forEach(function (id) { sel.appendChild(new Option(id, id)); });
    if (selected && list.indexOf(selected) !== -1) sel.value = selected;
  }

  function readForm() {
    var p = current();
    cfg.provider = p;
    cfg[p].url = $('m-url').value.trim() || DEFAULTS[p].url;
    cfg[p].key = $('m-key').value.trim();
    cfg[p].model = $('m-model').value;
    save(cfg);
    $('m-active').textContent = describe(cfg);
  }

  function out(cls, text) { var o = $('m-out'); o.className = 'progress ' + (cls || ''); o.textContent = text; }

  Array.prototype.forEach.call(document.querySelectorAll('input[name=provider]'), function (r) {
    r.onchange = function () { cfg.provider = current(); save(cfg); fillForm(); };
  });
  ['m-url', 'm-key'].forEach(function (id) { $(id).onchange = readForm; });
  $('m-model').onchange = readForm;

  $('m-list').onclick = async function () {
    readForm();
    out('', 'Richiesta dell\'elenco dei modelli…');
    try {
      var list = await listModels(cfg);
      if (!list.length) { out('warnt', 'Il servizio risponde, ma non elenca alcun modello' + (cfg.provider === 'lmstudio' ? ': caricane uno in LM Studio.' : '.')); return; }
      var keep = cfg[cfg.provider].model;
      setModels(list, keep);
      if (!keep || list.indexOf(keep) === -1) $('m-model').value = list[0];
      readForm();
      out('ok', list.length + (list.length === 1 ? ' modello disponibile.' : ' modelli disponibili.') + ' Scegline uno e premi «Prova».');
    } catch (e) { out('ko', 'Non riuscito: ' + explain(e, cfg.provider)); }
  };

  $('m-test').onclick = async function () {
    readForm();
    out('', 'Prova in corso…');
    var t0 = performance.now();
    try {
      var text = await chat(cfg, { messages: [{ role: 'user', content: 'Rispondi con una sola parola: pronto.' }], maxTokens: 20, timeoutMs: 90000 });
      var secs = ((performance.now() - t0) / 1000).toFixed(1);
      out('ok', 'Il modello risponde in ' + secs + ' s: ' + (text || '(risposta vuota)').trim().slice(0, 80));
    } catch (e) { out('ko', 'Non riuscito: ' + explain(e, cfg.provider)); }
  };

  $('m-forget').onclick = function () {
    var p = current();
    cfg[p].key = '';
    save(cfg);
    fillForm();
    out('', 'Chiave cancellata da questo browser.');
  };

  fillForm();
})();
