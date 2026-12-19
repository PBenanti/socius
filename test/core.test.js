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
// forma canonica e posizioni
assert.strictEqual(C.canon('L’algoretica, oggi: «limite»!'), ' l algoretica oggi limite ');
var sp = C.wordSpan('Uno, due — tre quattro.', 1, 2);
assert.strictEqual('Uno, due — tre quattro.'.slice(sp.pos, sp.pos + sp.len), 'due — tre');

// autoripetizione
var corpus = [
  doc('r1', 'Saggio A', 'Premessa. La tecnica non è mai neutrale: porta con sé una forma di potere che chiede di essere governata dalla politica. Fine.', 1),
  doc('r2', 'Saggio B', 'Altro discorso sulla città e sulle sue macchine, senza alcuna parentela con il resto.', 2)
];
var nuovo = 'Scrivo oggi una cosa nuova. La tecnica non è mai neutrale, porta con sé una forma di potere che chiede di essere governata dalla politica; poi proseguo con parole del tutto diverse e originali.';
var sc = C.repeatScanner(nuovo, corpus); while (!sc.done) sc.step(10);
var rr = sc.results();
assert.strictEqual(rr.groups.length, 1); assert.strictEqual(rr.groups[0].doc.key, 'r1');
assert.strictEqual(rr.groups[0].runs.length, 1);
assert.strictEqual(rr.groups[0].runs[0].len, 20);
assert.ok(/^La tecnica non è mai neutrale.*dalla politica$/.test(rr.groups[0].runs[0].text), rr.groups[0].runs[0].text);
var dsp = C.wordSpan(corpus[0].text, rr.groups[0].runs[0].docWord, rr.groups[0].runs[0].docWord + rr.groups[0].runs[0].len - 1);
assert.ok(/^La tecnica.*dalla politica$/.test(corpus[0].text.slice(dsp.pos, dsp.pos + dsp.len)));
assert.strictEqual(rr.coveredWords, 20);
sc = C.repeatScanner('Testo interamente nuovo che non ripete nulla di quanto scritto in precedenza da nessuna parte.', corpus); while (!sc.done) sc.step(10);
assert.strictEqual(sc.results().groups.length, 0);
var mid = doc('r3', 'Saggio C', 'uno due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici', 3);
for (var off = 0; off < 6; off++) { var piece = mid.text.split(' ').slice(off, off + 8).join(' '); sc = C.repeatScanner('prima parola ' + piece + ' poi altro ancora', [mid]); while (!sc.done) sc.step(100); assert.strictEqual(sc.results().groups.length, 1, 'scarto ' + off); assert.strictEqual(sc.results().groups[0].runs[0].len, 8); }
sc = C.repeatScanner('breve', corpus); assert.strictEqual(sc.done, true); assert.strictEqual(sc.results().groups.length, 0);

// testi affini
var lib = [
  doc('t1', 'Algoretica', 'L’algoretica chiede un limite inscritto nel progetto degli algoritmi e una responsabilità pubblica.', 1),
  doc('t2', 'Cucina', 'Ricetta del pane: farina, acqua, lievito e pazienza nella lievitazione.', 2),
  doc('t3', 'Democrazia', 'La democrazia vive di spazio pubblico e di responsabilità condivisa tra cittadini.', 3),
  doc('t4', 'Giardino', 'Il giardino in inverno chiede potature e riposo.', 4),
  doc('t5', 'Viaggio', 'Appunti di viaggio lungo la costa, tra fiordi e balene.', 5)
];
var rel = C.related('Oggi pensavo che il limite degli algoritmi sia una questione di responsabilità pubblica, non di progetto tecnico.', lib);
assert.strictEqual(rel[0].doc.key, 't1'); assert.ok(rel[0].shared.indexOf('algoritmi') !== -1);
assert.ok(!rel.some(function (x) { return x.doc.key === 't2'; }));
assert.strictEqual(C.related('', lib).length, 0);

// passi pertinenti
var long = 'Introduzione generale al volume.\n\n' + 'Capoverso neutro sulla storia delle istituzioni. '.repeat(12) + '\n\nIl limite degli algoritmi è una questione di responsabilità pubblica: senza un controllo democratico la tecnica decide al posto dei cittadini.\n\n' + 'Altro capoverso neutro sulla storia delle istituzioni. '.repeat(12);
var lib2 = lib.concat([doc('t6', 'Volume', long, 6)]);
var ps = C.passages('Sostengo che il limite degli algoritmi sia materia di responsabilità pubblica e di controllo democratico.', lib2, { max: 5 });
assert.ok(ps.length >= 2);
assert.strictEqual(ps[0].doc.key, 't6');
assert.ok(/controllo democratico/.test(ps[0].text) && ps[0].text.length < 1400, ps[0].text.slice(0, 80));
assert.strictEqual(lib2[5].text.slice(ps[0].pos, ps[0].pos + ps[0].len), ps[0].text);
assert.ok(ps.some(function (x) { return x.doc.key === 't1'; }));
assert.ok(!ps.some(function (x) { return x.doc.key === 't2' || x.doc.key === 't4'; }));
var ch = C.chunks('a'.repeat(10) + ' ' + 'parola '.repeat(600), 500, 1300);
assert.ok(ch.length >= 3 && ch.every(function (c) { return c.len <= 1300; }));
assert.strictEqual(C.passages('', lib2).length, 0);

// testo lungo: velocità
var big = []; for (var i = 0; i < 400; i++) big.push(doc('k' + i, 'Doc ' + i, ('La questione della tecnica e della libertà umana ritorna. ').repeat(1500) + (i % 7 === 0 ? ' algoretica' : ''), i));
var t = Date.now(); r = C.search(big, 'algoretica libertà'); var ms = Date.now() - t;
assert.strictEqual(r.results.length, 58);
var cap = ('Capitolo nuovo con frasi inedite di varia natura e lunghezza. ').repeat(300) + ' La questione della tecnica e della libertà umana ritorna. La questione della tecnica e della libertà umana ritorna.';
t = Date.now(); var idx = C.buildShingleIndex(big); var msI = Date.now() - t;
t = Date.now(); sc = C.repeatScanner(cap, big, { index: idx }); while (!sc.done) sc.step(500); var rep = sc.results(); var ms2 = Date.now() - t;
assert.strictEqual(rep.groups.length, 400);
console.log('autoripetizione: indice di ' + idx.size + ' voci in ' + msI + ' ms; ' + rep.totalWords + ' parole controllate in ' + ms2 + ' ms');
t = Date.now(); C.related('La libertà umana davanti alla questione della tecnica e all’algoretica contemporanea.', big); console.log('testi affini: ' + (Date.now() - t) + ' ms');
t = Date.now(); var pp = C.passages('La libertà umana davanti alla questione della tecnica e all’algoretica contemporanea, tra limite e potere.', big, { max: 10 }); console.log('passi pertinenti: ' + pp.length + ' in ' + (Date.now() - t) + ' ms');
console.log('nucleo: tutte le prove superate; ricerca su ' + Math.round(big.reduce(function (a, d) { return a + d.text.length; }, 0) / 1e6) + ' MB in ' + ms + ' ms');
