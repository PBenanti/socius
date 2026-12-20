/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — filo di lavoro: i calcoli pesanti lontano dall'interfaccia.
   Riceve { id, op, ... } e risponde { id, ok, result } oppure { id, progress }.
   I testi arrivano una volta sola per «corpo» (docs, fonti, grafo) e restano qui finché non cambiano. */
'use strict';
importScripts('core.js');
var Core = self.SociusCore;
var corpora = {};      // nome -> { sig, items: [{ text, canon? }], index: { 'n:k': indice } }
var mammothReady = false;

function corpus(name) {
  var c = corpora[name];
  if (!c) throw new Error('corpo «' + name + '» non caricato');
  return c;
}
function indexOf(c, n, k) {
  var key = n + ':' + k;
  return c.index[key] || (c.index[key] = Core.buildShingleIndex(c.items, { n: n, k: k }));
}

var OPS = {
  corpus: function (m) {
    corpora[m.name] = { sig: m.sig, items: m.texts.map(function (t) { return { text: t }; }), index: {} };
    return { count: m.texts.length };
  },
  has: function (m) { return !!(corpora[m.name] && corpora[m.name].sig === m.sig); },

  repeats: function (m, say) {
    var c = corpus(m.name);
    var sc = Core.repeatScanner(m.text, c.items, { index: indexOf(c, 5, 4) });
    var last = 0;
    while (!sc.done) { sc.step(4000); var now = Date.now(); if (now - last > 120) { say(sc.progress); last = now; } }
    var r = sc.results();
    return { totalWords: r.totalWords, coveredWords: r.coveredWords, groups: r.groups.map(function (g) {
      return { doc: c.items.indexOf(g.doc), words: g.words, runs: g.runs.map(function (x) { return { newStart: x.newStart, len: x.len, docWord: x.docWord, text: x.text }; }) };
    }) };
  },

  verify: function (m, say) {
    var c = corpus(m.name);
    var index = indexOf(c, 4, 2);
    var skip = m.skip;
    var out = [];
    for (var i = 0; i < m.quotes.length; i++) {
      var r = Core.verifyQuotes([m.quotes[i]], c.items, { index: index, skip: function (x) { return c.items[skip] === x; } })[0];
      out.push({ quote: r.quote, matches: r.matches.map(function (x) { return { source: c.items.indexOf(x.source), len: x.len, total: x.total, sourceWord: x.sourceWord, exact: x.exact }; }) });
      if (i % 5 === 0) say(i / m.quotes.length);
    }
    return out;
  },

  graph: function (m, say) {
    var c = corpus(m.name);
    var job = Core.graphJob(c.items);
    while (!job.done) { job.step(120); say(job.progress); }
    return job.result;
  },

  docx: function (m) {
    if (!mammothReady) { importScripts('vendor/mammoth.browser.min.js'); mammothReady = true; }
    return m.file.arrayBuffer().then(function (buf) { return self.mammoth.extractRawText({ arrayBuffer: buf }); }).then(function (r) { return r.value || ''; });
  },

  normalize: function (m) { return m.texts.map(Core.normalize); }
};

self.onmessage = function (ev) {
  var m = ev.data, id = m.id;
  var say = function (p) { self.postMessage({ id: id, progress: p }); };
  Promise.resolve().then(function () {
    if (!OPS[m.op]) throw new Error('operazione sconosciuta: ' + m.op);
    return OPS[m.op](m, say);
  }).then(function (result) { self.postMessage({ id: id, ok: true, result: result }); },
    function (e) { self.postMessage({ id: id, ok: false, error: (e && e.message) || String(e) }); });
};
