var C = require('../core.js');
var assert = require('assert');
var n = C.normalize('L’Algorètica È Già QUI\u00A0ok');
assert.strictEqual(n, "l'algoretica e gia qui ok");
assert.strictEqual(n.length, 'L’Algorètica È Già QUI\u00A0ok'.length);
assert.deepStrictEqual(C.parseQuery('Tecnica «condizione umana» "Günther Anders" a'), ['tecnica', 'condizione umana', 'gunther anders']);
function doc(key, name, text, mtime) { return { key: key, name: name, text: text, norm: C.normalize(text), mtime: mtime, sourceId: 's1' }; }
var docs = [
  doc('a', 'Saggio sulla tecnica', 'La tecnica non è neutrale.\nL’algoretica nasce per questo: governare la tecnica.', 3),
  doc('b', 'Appunti', 'Nota breve sull’ALGORETICA e sulla politica.', 5),
  doc('c', 'Altro', 'Nulla di pertinente qui.', 9)
];
var r = C.search(docs, 'algoretica');
assert.strictEqual(r.results.length, 2);
r = C.search(docs, 'algoretica tecnica');
assert.strictEqual(r.results.length, 1); assert.strictEqual(r.results[0].doc.key, 'a');
assert.strictEqual(r.results[0].count, 3);
r = C.search(docs, '«governare la tecnica»');
assert.strictEqual(r.results.length, 1);
var h = r.results[0].snippets[0]; var s = C.snippet(docs[0].text, h.pos, h.len);
assert.strictEqual(s.match, 'governare la tecnica');
r = C.search(docs, 'algoretica', { sort: 'date' });
assert.strictEqual(r.results[0].doc.key, 'b');
assert.strictEqual(C.search(docs, '  ').results.length, 0);
assert.strictEqual(C.search(docs, 'inesistente').results.length, 0);
// testo lungo: velocità
var big = []; for (var i = 0; i < 400; i++) big.push(doc('k' + i, 'Doc ' + i, ('La questione della tecnica e della libertà umana ritorna. ').repeat(1500) + (i % 7 === 0 ? ' algoretica' : ''), i));
var t = Date.now(); r = C.search(big, 'algoretica libertà'); var ms = Date.now() - t;
assert.strictEqual(r.results.length, 58);
console.log('nucleo: tutte le prove superate; ricerca su ' + Math.round(big.reduce(function (a, d) { return a + d.text.length; }, 0) / 1e6) + ' MB in ' + ms + ' ms');
