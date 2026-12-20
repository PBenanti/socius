/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — fili di lavoro: un filo per i calcoli (ripetizioni, citazioni, grafo) e alcuni per leggere i file Word.
   Se il browser non li concede, ogni chiamata fallisce e chi chiama ripiega sul calcolo nella pagina. */
(function () {
  'use strict';
  var seq = 0;

  function Thread() {
    var self = this;
    this.w = new Worker('lavoro-worker.js');
    this.wait = {};
    this.load = 0;
    this.dead = false;
    this.w.onmessage = function (ev) {
      var m = ev.data, p = self.wait[m.id];
      if (!p) return;
      if (m.progress !== undefined) { if (p.progress) p.progress(m.progress); return; }
      delete self.wait[m.id]; self.load--;
      if (m.ok) p.res(m.result); else p.rej(new Error(m.error));
    };
    this.w.onerror = function (e) {
      self.dead = true;
      Object.keys(self.wait).forEach(function (id) { self.wait[id].rej(new Error('filo di lavoro interrotto' + (e && e.message ? ': ' + e.message : ''))); });
      self.wait = {};
    };
  }
  Thread.prototype.call = function (msg, progress) {
    var self = this;
    if (this.dead) return Promise.reject(new Error('filo di lavoro non disponibile'));
    return new Promise(function (res, rej) {
      msg.id = ++seq;
      self.wait[msg.id] = { res: res, rej: rej, progress: progress };
      self.load++;
      self.w.postMessage(msg);
    });
  };

  var ok = typeof Worker === 'function';
  var calc = null, readers = [];
  var cores = Math.max(1, navigator.hardwareConcurrency || 2);
  var nReaders = Math.max(1, Math.min(4, cores - 1));
  var sigs = {};

  function calcThread() {
    if (!ok) throw new Error('fili di lavoro non disponibili');
    if (!calc || calc.dead) { calc = new Thread(); sigs = {}; }
    return calc;
  }

  /* Manda al filo un corpo di testi, solo se è cambiato dall'ultima volta. */
  async function setCorpus(name, sig, texts) {
    var t = calcThread();
    if (sigs[name] === sig) return;
    await t.call({ op: 'corpus', name: name, sig: sig, texts: texts() });
    sigs[name] = sig;
  }

  async function run(op, msg, progress) {
    msg = msg || {}; msg.op = op;
    return calcThread().call(msg, progress);
  }

  /* Legge un file Word in uno dei fili di lettura: più file insieme, uno per filo. */
  function docx(file) {
    if (!ok) return Promise.reject(new Error('fili di lavoro non disponibili'));
    while (readers.length < nReaders) readers.push(new Thread());
    readers = readers.map(function (t) { return t.dead ? new Thread() : t; });
    var best = readers.reduce(function (a, b) { return b.load < a.load ? b : a; });
    return best.call({ op: 'docx', file: file });
  }

  window.SociusLavoro = { get ok() { return ok; }, cores: cores, readers: nReaders, setCorpus: setCorpus, run: run, docx: docx, disable: function () { ok = false; } };
})();
