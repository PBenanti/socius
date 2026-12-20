const C = require('../coerenza-core.js');
const assert = require('assert');
const ch = [
  { name: 'Uno', text: 'Per responsabilità intendo il dovere di rispondere di ciò che una forma rende probabile. Come scrive Jonas, «agisci in modo che le conseguenze della tua azione siano compatibili con la vita». Sostengo che la tecnica non è mai neutrale, perché porta con sé una forma di potere.\n\nLa città ha imparato a convivere con le sue tecniche dando loro regole, tempi e luoghi precisi nel corso dei secoli.' },
  { name: 'Due', text: 'Qui il discorso cambia. La tecnica è sempre uno strumento neutrale, e dunque la colpa ricade soltanto su chi la usa. Chiamo «responsabilità» la semplice imputazione di un danno a chi lo ha causato.\n\nRipeto: la città ha imparato a convivere con le sue tecniche dando loro regole, tempi e luoghi precisi nel corso dei secoli, e lo ha fatto discutendo.' },
  { name: 'Tre', text: 'Torna utile Jonas: «agisci in modo che le conseguenze della tua azione siano compatibili con la vita». Che cosa ne segue? Ne segue che il limite va scritto nel progetto prima che nel codice.' }
];
const q = C.repeatedQuotes(ch);
assert.equal(q.length, 1); assert.deepEqual(q[0].where.map(w => w.ch), [0, 2]); assert.ok(/agisci in modo/.test(q[0].text));
const p = C.repeatedPassages(ch, 12, q);
assert.equal(p.length, 1); assert.equal(p[0].a.ch, 0); assert.equal(p[0].b.ch, 1); assert.ok(p[0].words >= 18, p[0].words);
assert.ok(/^la città ha imparato/i.test(ch[1].text.substr(p[0].b.pos, 22)));
const d = C.definitions(ch);
assert.equal(d.length, 1); assert.equal(d[0].term.toLowerCase(), 'responsabilità'); assert.deepEqual(d[0].defs.map(x => x.ch), [0, 1]);
const cl = C.claims(ch, 5);
assert.ok(cl.some(x => /non è mai neutrale/.test(x.text)) && cl.some(x => /sempre uno strumento neutrale/.test(x.text)));
assert.ok(!cl.some(x => /^Che cosa/.test(x.text)));
assert.deepEqual(cl.map(x => x.id), cl.map((x, i) => i + 1));
assert.deepEqual(C.parsePairs('1 | 3 | si contraddicono sulla neutralità\n3|1|doppione\n- 2 | 9 | fuori\nNESSUNA', 4), [{ a: 1, b: 3, why: 'si contraddicono sulla neutralità' }]);
const t = C.parseTerms('1 | diverso | nel primo è un dovere, nel secondo un\'imputazione\n2 | coerente | stesso senso', 2);
assert.equal(t[1].same, false); assert.equal(t[2].same, true);
console.log('coerenza: tutte le prove superate');
{
  const P = 'la città ha imparato a convivere con le sue tecniche dando loro regole, tempi e luoghi precisi nel corso dei secoli';
  const g = C.repeatedPassages([{ name: 'a', text: 'Inizio. ' + P + '.' }, { name: 'b', text: 'Altro avvio: ' + P + ', appunto.' }, { name: 'c', text: 'E ancora, ' + P + '!' }], 12, []);
  assert.equal(g.length, 1); assert.deepEqual(g[0].where.map(w => w.ch), [0, 1, 2]);
}
console.log('coerenza, passi raggruppati: prova superata');
