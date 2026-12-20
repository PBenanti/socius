/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — accesso ai modelli locali (incorporamenti, voce) e ricognizione dell'hardware.
   Ogni modello vive in un filo proprio; le chiamate allo stesso filo sono messe in fila, una alla volta. */
(function () {
  'use strict';
  var seq = 0;

  function open() {
    var w = new Worker('modelli-worker.js', { type: 'module' });
    var wait = {}, chain = Promise.resolve(), dead = null;
    w.onmessage = function (ev) {
      var m = ev.data, p = wait[m.id];
      if (!p) return;
      if (m.progress !== undefined) { if (p.progress) p.progress(m.progress); return; }
      delete wait[m.id];
      if (m.ok) p.res(m.result); else p.rej(new Error(m.error));
    };
    w.onerror = function (e) {
      dead = new Error('il filo dei modelli non è partito' + (e && e.message ? ': ' + e.message : ''));
      Object.keys(wait).forEach(function (id) { wait[id].rej(dead); });
      wait = {};
    };
    function send(op, msg, progress, transfer) {
      if (dead) return Promise.reject(dead);
      return new Promise(function (res, rej) {
        msg = msg || {}; msg.op = op; msg.id = ++seq;
        wait[msg.id] = { res: res, rej: rej, progress: progress };
        w.postMessage(msg, transfer || []);
      });
    }
    return {
      /* in fila: il modello esegue una richiesta alla volta */
      call: function (op, msg, progress, transfer) {
        var run = chain.then(function () { return send(op, msg, progress, transfer); });
        chain = run.catch(function () { /* l'errore va a chi ha chiamato */ });
        return run;
      },
      close: function () { dead = new Error('modello chiuso'); try { w.terminate(); } catch (e) { /* già chiuso */ } }
    };
  }

  /* Che cosa offre questo computer: fili, memoria, scheda grafica, microfono. */
  async function probe() {
    var out = { cores: navigator.hardwareConcurrency || 0, memory: navigator.deviceMemory || 0, workers: typeof Worker === 'function', webgpu: false, gpu: '', f16: false, simulated: false, webgl: '', speech: !!(window.SpeechRecognition || window.webkitSpeechRecognition), mic: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) };
    try {
      if (navigator.gpu) {
        var a = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
        if (a) {
          var i = a.info || {};
          out.simulated = !!(i.isFallbackAdapter || a.isFallbackAdapter);
          out.webgpu = !out.simulated;
          out.gpu = [i.vendor, i.architecture, i.description || i.device].filter(Boolean).join(' ');
          out.f16 = a.features.has('shader-f16');
        }
      }
    } catch (e) { /* senza WebGPU */ }
    try {
      var c = document.createElement('canvas');
      var gl = c.getContext('webgl2') || c.getContext('webgl');
      if (gl) { var ext = gl.getExtension('WEBGL_debug_renderer_info'); out.webgl = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'disponibile'; }
    } catch (e) { /* senza WebGL */ }
    return out;
  }

  function describe(h) {
    var lines = [];
    lines.push('Processore: ' + (h.cores ? h.cores + ' fili logici' : 'non dichiarato') + (h.memory ? ', memoria dichiarata almeno ' + h.memory + ' GB' : '') + '.');
    lines.push('Calcoli in secondo piano: ' + (h.workers ? 'attivi' : 'non disponibili in questo browser') + '.');
    if (h.webgpu) lines.push('Scheda grafica per il calcolo (WebGPU): ' + (h.gpu || 'presente') + (h.f16 ? ', con mezza precisione' : '') + '.');
    else if (h.simulated) lines.push('WebGPU c\'è, ma su una scheda simulata dal processore: i modelli useranno il processore.');
    else lines.push('WebGPU non disponibile: i modelli useranno il processore, più lentamente.');
    lines.push('Grafica (WebGL): ' + (h.webgl || 'non disponibile') + '.');
    lines.push('Microfono: ' + (h.mic ? 'raggiungibile' : 'non raggiungibile') + '; riconoscimento vocale del browser: ' + (h.speech ? 'presente' : 'assente') + '.');
    return lines;
  }

  window.SociusModelli = { open: open, probe: probe, describe: describe };

  // riquadro «Questo computer» nelle impostazioni
  var hw = document.getElementById('set-hw');
  if (hw) probe().then(function (h) {
    var t = document.createElement('h2'); t.textContent = 'Questo computer'; hw.appendChild(t);
    var L = window.SociusLavoro;
    describe(h).concat(L && L.ok ? ['Lettura dei file Word: ' + L.readers + (L.readers === 1 ? ' filo' : ' fili') + ' in parallelo; ripetizioni, citazioni e grafo in un filo a parte.'] : []).forEach(function (line) {
      var p = document.createElement('div'); p.className = 'meta'; p.textContent = line; hw.appendChild(p);
    });
    var a = document.createElement('p'); a.className = 'hint';
    a.innerHTML = 'Per misurare la velocità reale dei modelli su questo computer: <a href="verifiche.html?da=modello">pagina delle verifiche</a>, prova 6.';
    hw.appendChild(a);
  });
})();
