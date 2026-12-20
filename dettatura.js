/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — dettatura. Un microfono accanto al campo in cui si scrive; il testo entra dove sta il cursore.
   Due motori, scelti da chi usa l'app:
   - «browser»: il riconoscimento vocale di Edge o Chrome, immediato; l'audio passa dal servizio vocale del produttore del browser;
   - «locale»: Whisper su questo computer, in più lingue e con riconoscimento della lingua; l'audio non esce dal PC. */
(function () {
  'use strict';
  var S = window.Socius, Modelli = window.SociusModelli;
  if (!S) return;
  var $ = function (id) { return document.getElementById(id); };
  var el = S.el;

  var KEY = 'socius.dettatura';
  // codice, nome, sigla per il browser, nome per Whisper
  var LANGS = [
    ['auto', 'Riconosci la lingua', null, null],
    ['it', 'Italiano', 'it-IT', 'italian'], ['en', 'English', 'en-US', 'english'], ['fr', 'Français', 'fr-FR', 'french'],
    ['de', 'Deutsch', 'de-DE', 'german'], ['es', 'Español', 'es-ES', 'spanish'], ['pt', 'Português', 'pt-PT', 'portuguese'],
    ['la', 'Latina', null, 'latin']
  ];
  var MODELS = [
    ['onnx-community/whisper-base', 'Leggero — avvio rapido, qualche errore in più'],
    ['onnx-community/whisper-small', 'Medio — più accurato, più pesante'],
    ['onnx-community/whisper-large-v3-turbo', 'Grande — il più accurato; serve una buona scheda grafica']
  ];
  var cfg = load();
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  function load() {
    var c = {};
    try { c = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { c = {}; }
    return { engine: c.engine === 'browser' || c.engine === 'locale' ? c.engine : '', lang: c.lang || 'it', model: c.model || MODELS[0][0], device: c.device || 'auto', commands: !!c.commands };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* preferenza non conservata */ } }
  function lang(code) { return LANGS.filter(function (l) { return l[0] === code; })[0] || LANGS[1]; }
  function langsFor(engine) { return LANGS.filter(function (l) { return engine === 'locale' ? true : !!l[2]; }); }

  // ------------------------------------------------------------------ il campo in cui si detta
  var target = null;          // campo che riceve il testo
  var active = null;          // sessione in corso: { stop() }
  var chip, btn, sel, live;

  function eligible(n) {
    if (!n || n.nodeType !== 1 || n.closest('[data-nomic]') || n.closest('.mic') || n.closest('dialog')) return false;
    if (n.isContentEditable) return true;
    if (n.tagName === 'TEXTAREA') return !n.readOnly && !n.disabled;
    if (n.tagName === 'INPUT') return /^(text|search|)$/.test(n.getAttribute('type') || '') && !n.readOnly && !n.disabled;
    return false;
  }

  function place() {
    if (!target || !document.contains(target)) { chip.hidden = true; return; }
    var r = target.getBoundingClientRect();
    if (!target.offsetParent && !active) { chip.hidden = true; return; }
    if (r.width < 150 || r.bottom < 0 || r.top > window.innerHeight) { chip.hidden = !active; return; }
    chip.hidden = false;
    var w = chip.offsetWidth || 60;
    var one = target.tagName === 'INPUT' || r.height < 60;
    chip.style.left = Math.max(4, Math.min(window.innerWidth - w - 4, r.right - w - (one ? 6 : 16))) + 'px';
    chip.style.top = Math.max(4, Math.min(window.innerHeight - 34, one ? r.top + (r.height - 28) / 2 : r.bottom - 38)) + 'px';
  }

  function glue(before, t) {
    t = t.replace(/\s+/g, ' ').trim();
    if (!t) return '';
    if (!before || /[.!?…]\s*$/.test(before) || /\n\s*$/.test(before)) t = t.charAt(0).toUpperCase() + t.slice(1);
    if (before && !/[\s(«“"'’\[]$/.test(before) && !/^[.,;:!?»)\]]/.test(t)) t = ' ' + t;
    return t;
  }

  /* Punteggiatura detta a voce, per il motore del browser (Whisper la mette da sé). */
  var COMMANDS = [
    [/\s*\b(punto e virgola|semicolon)\b/gi, ';'], [/\s*\b(due punti|colon)\b/gi, ':'],
    [/\s*\b(punto interrogativo|question mark)\b/gi, '?'], [/\s*\b(punto esclamativo|exclamation mark)\b/gi, '!'],
    [/\s*\b(nuovo paragrafo|new paragraph)\b\s*/gi, '\n\n'], [/\s*\b(a capo|new line)\b\s*/gi, '\n'],
    [/\b(apri virgolette|aperte virgolette|open quote)\b\s*/gi, '«'], [/\s*\b(chiudi virgolette|chiuse virgolette|close quote)\b/gi, '»'],
    [/\s*\b(virgola|comma)\b/gi, ','], [/\s*\b(punto fermo|full stop)\b/gi, '.']
  ];
  function applyCommands(t) {
    COMMANDS.forEach(function (c) { t = t.replace(c[0], c[1]); });
    return t;
  }

  var captureCb = null, captureState = null, starting = false;
  function insert(text) {
    if (captureCb) { if (cfg.engine === 'browser' && cfg.commands) text = applyCommands(text); captureCb(text); return; }
    var f = target;
    if (!f || !document.contains(f)) return;
    if (cfg.engine === 'browser' && cfg.commands) text = applyCommands(text);
    var keepBreaks = /\n/.test(text);
    if (f.isContentEditable) {
      f.focus();
      var selc = window.getSelection();
      var before = '';
      if (selc && selc.rangeCount && f.contains(selc.anchorNode)) { var rr = selc.getRangeAt(0).cloneRange(); rr.setStart(f, 0); before = rr.toString(); }
      else before = f.textContent;
      var t1 = keepBreaks ? text : glue(before, text);
      if (t1) document.execCommand('insertText', false, t1);
      return;
    }
    var a = f.selectionStart == null ? f.value.length : f.selectionStart, b = f.selectionEnd == null ? a : f.selectionEnd;
    var t2 = keepBreaks ? text.replace(/^ +/, '') : glue(f.value.slice(0, a), text);
    if (!t2) return;
    f.setRangeText(t2, a, b, 'end');
    f.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function say(t, cls) {
    if (captureState) { captureState(t || '', cls || ''); return; }
    live.textContent = t || '';
    live.className = 'mic-live' + (cls ? ' ' + cls : '');
    live.hidden = !t;
    place();
  }
  function setOn(on) {
    chip.classList.toggle('on', !!on);
    btn.title = on ? 'Ferma la dettatura (Ctrl M)' : 'Detta (Ctrl M)';
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  function fail(t) {
    active = null; setOn(false);
    if (captureState) { var cs = captureState; captureCb = null; captureState = null; cs(t, 'ko'); return; }
    say(t, 'ko');
    setTimeout(function () { if (!active) say(''); }, 6000);
  }

  // ------------------------------------------------------------------ motore del browser
  function startBrowser() {
    if (!SR) { fail('Questo browser non ha il riconoscimento vocale: scegli la dettatura locale nelle impostazioni.'); return; }
    var l = lang(cfg.lang);
    if (!l[2]) { l = lang('it'); }
    var rec = new SR(), stopped = false, got = false;
    rec.lang = l[2]; rec.continuous = true; rec.interimResults = true;
    rec.onresult = function (e) {
      var interim = '';
      for (var i = e.resultIndex; i < e.results.length; i++) {
        var r = e.results[i];
        if (r.isFinal) { got = true; insert(r[0].transcript); } else interim += r[0].transcript;
      }
      say(interim ? '… ' + interim.slice(-70) : 'In ascolto · ' + l[1]);
    };
    rec.onerror = function (e) {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      stopped = true;
      var why = { 'not-allowed': 'Microfono non consentito: controlla il permesso del sito.', 'service-not-allowed': 'Il browser non consente il riconoscimento vocale su questa pagina.', 'network': 'Il servizio vocale del browser non risponde: serve la rete, oppure usa la dettatura locale.', 'audio-capture': 'Nessun microfono trovato.', 'language-not-supported': 'Lingua non disponibile nel riconoscimento del browser.' }[e.error] || ('Dettatura interrotta: ' + e.error);
      fail(why);
    };
    rec.onend = function () {
      if (stopped) return;
      try { rec.start(); } catch (e) { stopped = true; fail('Dettatura interrotta.'); }      // il browser si ferma dopo una pausa: si riparte
    };
    try { rec.start(); } catch (e) { fail('La dettatura non è partita: ' + S.errText(e)); return; }
    active = { stop: function () { stopped = true; try { rec.stop(); } catch (e) { /* già ferma */ } active = null; setOn(false); say(''); } };
    setOn(true); say('In ascolto · ' + l[1]);
  }

  // ------------------------------------------------------------------ motore locale (Whisper)
  var asr = null, asrKey = '', asrLoading = null, asrInfo = null;
  function ensureAsr(progress) {
    var key = cfg.model + '|' + cfg.device;
    if (asr && asrKey === key) return Promise.resolve(asr);
    if (asrLoading && asrKey === key) return asrLoading;
    if (asr) { asr.close(); asr = null; }
    if (!Modelli) return Promise.reject(new Error('modelli locali non disponibili in questo browser'));
    var m = Modelli.open();
    asrKey = key;
    asrLoading = m.call('load', { task: 'asr', model: cfg.model, device: cfg.device }, progress)
      .then(function (info) { asr = m; asrInfo = info; asrLoading = null; renderSettings(); return m; },
        function (e) { m.close(); asrLoading = null; asrKey = ''; throw e; });
    return asrLoading;
  }

  var TAP = 'class T extends AudioWorkletProcessor{process(i){var c=i[0]&&i[0][0];if(c)this.port.postMessage(c.slice(0));return true}}registerProcessor("socius-tap",T)';

  async function startLocal() {
    var l = lang(cfg.lang);
    var session = { stopped: false };
    active = { stop: function () { session.stopped = true; if (session.finish) session.finish(); else { active = null; setOn(false); say(''); } } };
    setOn(true);
    try {
      say('Avvio del modello vocale…');
      var m = await ensureAsr(function (p) { if (p && p.total) say('Scaricamento del modello: ' + Math.round(p.loaded / 1048576) + ' di ' + Math.round(p.total / 1048576) + ' MB'); });
      if (session.stopped) { active = null; setOn(false); say(''); return; }
      var stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      var ctx = new AudioContext({ sampleRate: 16000 });
      var url = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' }));
      await ctx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      var src = ctx.createMediaStreamSource(stream);
      var node = new AudioWorkletNode(ctx, 'socius-tap');
      src.connect(node);
      var rate = ctx.sampleRate;
      var buf = [], len = 0, speech = 0, quiet = 0, noise = 0.004, pendingJobs = 0, t0 = Date.now();

      var flush = function () {
        if (speech < rate * 0.35) { buf = buf.slice(-12); len = buf.reduce(function (a, c) { return a + c.length; }, 0); speech = 0; quiet = 0; return; }
        var audio = new Float32Array(len), o = 0;
        buf.forEach(function (c) { audio.set(c, o); o += c.length; });
        buf = []; len = 0; speech = 0; quiet = 0;
        pendingJobs++;
        say('Trascrizione…');
        m.call('asr', { audio: audio, language: l[0] === 'auto' ? 'auto' : l[3] }, null, [audio.buffer]).then(function (r) {
          pendingJobs--;
          var t = (r.text || '').replace(/\[[^\]]*\]|\([^)]*(musica|music|silenzio|applausi)[^)]*\)/gi, '').trim();
          if (t) insert(t);
          if (!session.stopped) say('In ascolto · ' + l[1]); else if (!pendingJobs) say('');
        }, function (e) { pendingJobs--; if (!session.stopped) say('Trascrizione non riuscita: ' + S.errText(e), 'ko'); else fail('Trascrizione non riuscita: ' + S.errText(e)); });
      };

      node.port.onmessage = function (ev) {
        var c = ev.data, s = 0;
        for (var i = 0; i < c.length; i++) s += c[i] * c[i];
        var rms = Math.sqrt(s / c.length);
        var loud = rms > Math.max(0.012, noise * 3.2);
        if (!loud) noise = noise * 0.98 + rms * 0.02;
        buf.push(c); len += c.length;
        if (loud) { speech += c.length; quiet = 0; } else quiet += c.length;
        if (!speech && buf.length > 24) { len -= buf[0].length; buf.shift(); }     // prima della voce si tiene solo un attimo di silenzio
        if ((speech > rate * 0.6 && quiet > rate * 0.75) || len > rate * 25) flush();
        if (!pendingJobs && !session.stopped && speech) { var sec = Math.floor((Date.now() - t0) / 1000); live.textContent = 'In ascolto · ' + l[1] + ' · ' + Math.floor(sec / 60) + ':' + ('0' + sec % 60).slice(-2); }
      };
      session.finish = function () {
        try { node.disconnect(); src.disconnect(); stream.getTracks().forEach(function (t) { t.stop(); }); ctx.close(); } catch (e) { /* già chiuso */ }
        active = null; setOn(false);
        flush();
        if (!pendingJobs) say('');
      };
      if (session.stopped) { session.finish(); return; }
      say('In ascolto · ' + l[1]);
    } catch (e) {
      var why = e && e.name === 'NotAllowedError' ? 'Microfono non consentito: controlla il permesso del sito.' : e && e.name === 'NotFoundError' ? 'Nessun microfono trovato.' : 'La dettatura locale non è partita: ' + S.errText(e);
      fail(why);
    }
  }

  // ------------------------------------------------------------------ avvio e arresto
  function toggle() {
    if (active) { active.stop(); return; }
    if (!target || !document.contains(target)) { var a = document.activeElement; if (eligible(a)) target = a; }
    if (!target) return;
    if (!cfg.engine) { choose(function () { toggle(); }); return; }
    target.focus();
    if (cfg.engine === 'locale') startLocal(); else startBrowser();
  }

  /* La prima volta si sceglie il motore, sapendo dove va la voce. */
  function choose(then) {
    var d = $('voce-dlg');
    Array.prototype.forEach.call(d.querySelectorAll('input[name=voce-engine]'), function (r) { r.checked = r.value === (cfg.engine || 'locale'); r.disabled = r.value === 'browser' && !SR; });
    d.returnValue = '';
    d.onclose = function () {
      if (d.returnValue !== 'ok') return;
      var r = d.querySelector('input[name=voce-engine]:checked');
      cfg.engine = r ? r.value : 'locale';
      if (cfg.engine === 'browser' && !lang(cfg.lang)[2]) cfg.lang = 'it';
      save(); fillLangs(); renderSettings();
      if (then) then();
    };
    d.showModal();
  }

  function fillLangs() {
    sel.textContent = '';
    langsFor(cfg.engine || 'locale').forEach(function (l) { var o = new Option(l[0] === 'auto' ? 'Auto' : l[0].toUpperCase(), l[0]); o.title = l[1]; sel.appendChild(o); });
    if (!Array.prototype.some.call(sel.options, function (o) { return o.value === cfg.lang; })) { cfg.lang = 'it'; save(); }
    sel.value = cfg.lang;
  }

  function build() {
    chip = el('div', 'mic'); chip.hidden = true;
    btn = el('button', 'mic-btn'); btn.type = 'button'; btn.title = 'Detta (Ctrl M)'; btn.setAttribute('aria-label', 'Dettatura'); btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0"/><path d="M12 18v3"/></svg>';
    sel = document.createElement('select'); sel.className = 'mic-lang'; sel.title = 'Lingua della dettatura'; sel.setAttribute('aria-label', 'Lingua della dettatura');
    live = el('span', 'mic-live'); live.hidden = true; live.setAttribute('aria-live', 'polite');
    chip.appendChild(live); chip.appendChild(sel); chip.appendChild(btn);
    document.body.appendChild(chip);
    fillLangs();
    btn.addEventListener('pointerdown', function (ev) { ev.preventDefault(); });     // il cursore resta nel campo
    btn.onclick = toggle;
    sel.onchange = function () {
      cfg.lang = sel.value; save(); renderSettings();
      var was = active;
      if (was) { was.stop(); setTimeout(toggle, 250); } else if (target) target.focus();
    };
    var watch = typeof ResizeObserver === 'function' ? new ResizeObserver(function () { if (!chip.hidden) place(); }) : null;   // il campo cambia misura quando si apre il margine
    document.addEventListener('focusin', function (ev) {
      if (chip.contains(ev.target)) return;
      if (eligible(ev.target)) { if (active && ev.target !== target) active.stop(); target = ev.target; if (watch) { watch.disconnect(); watch.observe(target); } place(); }
      else if (!active) { chip.hidden = true; if (!ev.target.closest || !ev.target.closest('dialog')) target = null; }
    });
    document.addEventListener('focusout', function () {
      setTimeout(function () { var a = document.activeElement; if (!active && a !== target && !chip.contains(a)) chip.hidden = true; }, 0);
    });
    if (S.onLayout) S.onLayout.push(function () { setTimeout(function () { if (!chip.hidden) place(); }, 0); });
    window.addEventListener('scroll', function () { if (!chip.hidden) place(); }, true);
    window.addEventListener('resize', function () { if (!chip.hidden) place(); });
    document.addEventListener('keydown', function (ev) {
      if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && !ev.shiftKey && ev.key.toLowerCase() === 'm') { ev.preventDefault(); toggle(); }
      else if (ev.key === 'Escape' && active) { ev.preventDefault(); ev.stopPropagation(); active.stop(); }
    }, true);
  }

  // ------------------------------------------------------------------ impostazioni
  function renderSettings() {
    var box = $('set-voce');
    if (!box) return;
    if (document.activeElement && document.activeElement.id === 'vc-model') return;
    box.textContent = '';
    box.appendChild(el('h2', null, 'Dettatura'));
    box.appendChild(el('p', 'meta', 'Un microfono compare accanto al campo in cui stai scrivendo; Ctrl M lo accende e lo spegne, Esc lo ferma. Il testo entra dove sta il cursore.'));
    var form = el('div', 'form');
    [['locale', 'Sul computer — Whisper', 'la voce non lascia il PC; più lingue e riconoscimento automatico della lingua; scarica un modello la prima volta e trascrive a ogni pausa'],
     ['browser', 'Del browser — immediata', SR ? 'le parole compaiono mentre parli; l\'audio passa dal servizio vocale di chi produce il browser (Microsoft per Edge, Google per Chrome)' : 'non disponibile in questo browser']].forEach(function (o) {
      var lab = el('label', 'radio');
      var r = document.createElement('input'); r.type = 'radio'; r.name = 'vc-engine'; r.value = o[0]; r.checked = cfg.engine === o[0]; r.disabled = o[0] === 'browser' && !SR;
      r.onchange = function () { if (active) active.stop(); cfg.engine = o[0]; if (cfg.engine === 'browser' && !lang(cfg.lang)[2]) cfg.lang = 'it'; save(); fillLangs(); renderSettings(); };
      lab.appendChild(r); lab.appendChild(document.createTextNode(' ' + o[1] + ' ')); lab.appendChild(el('span', 'meta', o[2]));
      form.appendChild(lab);
    });
    var l1 = el('label', null, 'Lingua');
    var ls = document.createElement('select'); ls.id = 'vc-lang';
    langsFor(cfg.engine || 'locale').forEach(function (l) { ls.appendChild(new Option(l[1], l[0])); });
    ls.value = cfg.lang;
    ls.onchange = function () { cfg.lang = ls.value; save(); fillLangs(); };
    l1.appendChild(ls); form.appendChild(l1);
    if (cfg.engine !== 'browser') {
      var l2 = el('label', null, 'Modello vocale');
      var ms = document.createElement('select'); ms.id = 'vc-size';
      MODELS.forEach(function (o) { ms.appendChild(new Option(o[1], o[0])); });
      var custom = !MODELS.some(function (o) { return o[0] === cfg.model; });
      if (custom) ms.appendChild(new Option('Altro: ' + cfg.model, cfg.model));
      ms.value = cfg.model;
      ms.onchange = function () { cfg.model = ms.value; save(); renderSettings(); };
      l2.appendChild(ms);
      var mi = document.createElement('input'); mi.type = 'text'; mi.id = 'vc-model'; mi.spellcheck = false; mi.value = cfg.model; mi.dataset.nomic = '1';
      mi.onchange = function () { cfg.model = mi.value.trim() || MODELS[0][0]; save(); renderSettings(); };
      l2.appendChild(mi);
      l2.appendChild(el('span', 'meta', 'Nome del modello su huggingface.co. I pesi, da qualche decina a diverse centinaia di MB, si scaricano una volta e restano nel browser.'));
      form.appendChild(l2);
      var st = el('div', 'meta');
      st.id = 'vc-state';
      st.textContent = asr && asrInfo ? 'Modello pronto su ' + (asrInfo.device === 'webgpu' ? 'scheda grafica' : 'processore') + '.' : 'Il modello si avvia alla prima dettatura.';
      form.appendChild(st);
      var act = el('div', 'actions');
      var pre = el('button', 'ghost', 'Scarica e prepara ora'); pre.id = 'vc-prep';
      pre.onclick = function () {
        st.className = 'meta'; st.textContent = 'Avvio…';
        ensureAsr(function (p) { if (p && p.total) st.textContent = 'Scaricati ' + Math.round(p.loaded / 1048576) + ' di ' + Math.round(p.total / 1048576) + ' MB'; })
          .then(function () { /* renderSettings ridisegna lo stato */ }, function (e) { st.className = 'meta ko'; st.textContent = 'Il modello non è partito: ' + S.errText(e); });
      };
      act.appendChild(pre); form.appendChild(act);
    } else {
      var lc = el('label', 'chk');
      var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = cfg.commands; cb.id = 'vc-commands';
      cb.onchange = function () { cfg.commands = cb.checked; save(); };
      lc.appendChild(cb); lc.appendChild(document.createTextNode(' Punteggiatura a voce: «virgola», «punto fermo», «due punti», «punto interrogativo», «a capo», «nuovo paragrafo», «apri virgolette», «chiudi virgolette»'));
      form.appendChild(lc);
    }
    if (!cfg.engine) form.appendChild(el('div', 'meta warnt', 'Nessun motore scelto: verrà chiesto alla prima dettatura.'));
    box.appendChild(form);
  }

  build();
  renderSettings();
  /* Dettatura non legata a un campo: ogni frase riconosciuta va a `onText` (serve a dettare una mappa). */
  function capture(onText, onState) {
    if (active) active.stop();
    var go = function () {
      captureCb = onText; captureState = onState || null; starting = true;
      setTimeout(function () { starting = false; }, 1500);
      if (cfg.engine === 'locale') startLocal(); else startBrowser();
    };
    if (!cfg.engine) choose(go); else go();
  }
  function stopCapture() { var a = active; captureCb = null; captureState = null; if (a) a.stop(); }

  window.SociusDettatura = { capture: capture, stopCapture: stopCapture, get starting() { return starting; }, toggle: toggle, get active() { return !!active; }, get config() { return cfg; }, insert: insert, _target: function (n) { target = n; } };
})();
