const M = require('../mappe-formati.js');
const assert = require('assert');
// scaletta
let m = M.fromOutlineText('# Titolo\n\nintro\n\n## Uno\n- a\n  - a1\n- [x] b\n## Due\ntesto di nota\n', 'x');
assert.equal(m.root.text, 'Titolo'); assert.equal(m.root.children.length, 2); assert.equal(m.root.children[0].children[0].children[0].text, 'a1');
assert.equal(m.root.children[0].children[1].task, 'done'); assert.equal(m.root.children[1].note, 'testo di nota'); assert.equal(m.root.note, 'intro');
m = M.fromOutlineText('Radice\n  primo\n    primo-a\n  secondo\n', 'x'); assert.equal(m.root.text, 'Radice'); assert.equal(m.root.children[0].children[0].text, 'primo-a');
m = M.fromOutlineText('uno\ndue\ntre', 'Incollata'); assert.equal(m.root.text, 'Incollata'); assert.equal(m.root.children.length, 3);
// OPML andata e ritorno
const src = M.fromOutlineText('# T\n- a & b\n  - "c" <d>\n- e\n', 'x'); src.root.children[0].note = 'nota\nsu due righe';
const back = M.fromOPML(M.toOPML(src), 'x');
assert.equal(back.root.text, 'T'); assert.equal(back.root.children[0].text, 'a & b'); assert.equal(back.root.children[0].children[0].text, '"c" <d>'); assert.equal(back.root.children[0].note, 'nota\nsu due righe');
// FreeMind
m = M.fromFreeMind('<map version="1.0.1"><node TEXT="Centro"><node TEXT="Ramo &quot;uno&quot;" FOLDED="true"><node TEXT="foglia"/></node><node><richcontent TYPE="NODE"><html><body><p>ricco</p></body></html></richcontent></node></node></map>', 'x');
assert.equal(m.root.text, 'Centro'); assert.equal(m.root.children[0].text, 'Ramo "uno"'); assert.equal(m.root.children[0].collapsed, true); assert.equal(m.root.children[1].text, 'ricco');
// Xmind
m = M.fromXmindJson([{ title: 'Foglio', rootTopic: { id: 'r', title: 'Centro', children: { attached: [{ id: 'a', title: 'A', labels: ['urgente'], markers: [{ markerId: 'priority-1' }], notes: { plain: { content: 'nota' } }, children: { attached: [{ id: 'a1', title: 'A1' }], summary: [{ title: 'riassunto' }] } }, { id: 'b', title: 'B', markers: [{ markerId: 'task-done' }] }] } }, relationships: [{ end1Id: 'a1', end2Id: 'b', title: 'rimanda' }] }], 'x');
assert.equal(m.root.children[0].tags.length, 1); assert.equal(m.tags[0].name, 'urgente'); assert.deepEqual(m.root.children[0].marks, ['p1']); assert.equal(m.root.children[0].summary, 'riassunto'); assert.equal(m.root.children[1].task, 'done'); assert.equal(m.cross[0].label, 'rimanda');
m = M.fromXmindXml('<xmap-content><sheet><topic><title>C</title><children><topics type="attached"><topic><title>uno</title><notes><plain>n</plain></notes></topic></topics></children></topic></sheet></xmap-content>', 'x');
assert.equal(m.root.children[0].text, 'uno'); assert.equal(m.root.children[0].note, 'n');
// testo -> mappa
const T = 'INTRODUZIONE\n\n' + 'La tecnica chiede un governo. '.repeat(12) + '\n\n1. Il limite\n\n' + 'Il limite va scritto nel progetto. Poi altro testo che continua a lungo per superare la soglia. '.repeat(3) + '\n\n1.1 La forma\n\n' + 'Ogni artefatto ha una forma. '.repeat(10) + '\n\n2. La responsabilità\n\n' + 'Chi dà forma risponde. '.repeat(12);
let r = M.fromText(T, 'Saggio');
assert.equal(r.headings, 4); const L1 = r.map.root.children.map(n => n.text); assert.deepEqual(L1, ['INTRODUZIONE', '1. Il limite', '2. La responsabilità']);
assert.equal(r.map.root.children[1].children[1].text, '1.1 La forma');
const leaf = r.map.root.children[1].children[0]; assert.ok(leaf.text.startsWith('Il limite va scritto nel progetto.')); assert.equal(T.substr(leaf.span.pos, 9), 'Il limite');
r = M.fromText(Array.from({ length: 30 }, (_, i) => 'Capoverso numero ' + i + ' con un poco di testo per fare volume e basta.').join('\n\n'), 'Senza titoli');
assert.equal(r.headings, 0); assert.ok(r.map.root.children.length <= 6 && r.map.root.children[0].children.length >= 5);
m = M.fromModelOutline('- Tesi centrale | «la tecnica non è neutrale»\n  - Prima ragione | «ogni artefatto ha una forma»\n  - Seconda\n- Altro punto', 'T');
assert.equal(m.root.children.length, 2); assert.equal(m.root.children[0].quote, 'la tecnica non è neutrale'); assert.equal(m.root.children[0].children.length, 2);
// disposizioni
const big = M.fromOutlineText('# R\n- a\n  - a1\n  - a2\n- b\n- c\n  - c1\n- d\n', 'x');
const meas = () => ({ w: 100, h: 30 });
for (const mode of ['destra', 'lati', 'basso', 'tempo']) {
  const l = M.layout(big, meas, { layout: mode }); const ids = Object.keys(l.pos);
  assert.equal(ids.length, 8, mode);
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const a = l.pos[ids[i]], b = l.pos[ids[j]]; assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, 'sovrapposti in ' + mode); }
  assert.ok(ids.every(id => l.pos[id].x >= 0 && l.pos[id].y >= 0), mode);
}
const lati = M.layout(big, meas, { layout: 'lati' }); assert.equal(lati.pos[big.root.children[0].id].dir, 'r'); assert.equal(lati.pos[big.root.children[3].id].dir, 'l'); assert.ok(lati.pos[big.root.children[3].id].x < lati.pos[big.root.id].x);
const sub = M.layout(big, meas, { root: big.root.children[0] }); assert.equal(Object.keys(sub.pos).length, 3);
// andata e ritorno nel file con i campi nuovi
big.layout = 'lati'; big.tags = [{ id: 't1', name: 'urgente', color: 2 }]; Object.assign(big.root.children[0], { tags: ['t1'], marks: ['dubbio'], task: 'todo', shape: 'ellisse', sticker: '🌱', color: 3, boundary: { label: 'gruppo' }, summary: 'in breve' });
const again = M.fromCanvas(JSON.parse(JSON.stringify(M.toCanvas(big, M.layout(big, meas, { all: true }).pos))), 'x');
assert.equal(again.layout, 'lati'); assert.equal(again.tags[0].name, 'urgente'); const a0 = again.root.children[0];
assert.deepEqual([a0.tags, a0.marks, a0.task, a0.shape, a0.sticker, a0.color, a0.boundary.label, a0.summary], [['t1'], ['dubbio'], 'todo', 'ellisse', '🌱', 3, 'gruppo', 'in breve']);
// bozza Word
big.root.children[0].children[0].text = '«Una citazione dal testo»'; big.root.children[0].children[0].ref = { type: 'doc', key: 'k', label: 'Il limite come forma', pos: 3, len: 9 }; big.root.children[1].ref = { type: 'work', key: 'w', label: 'Valmarana, La misura e la macchina (2021)' };
const d = M.docxDraft(big); assert.equal(d.notes, 2); require('fs').writeFileSync(require('os').tmpdir() + '/socius-bozza.docx', Buffer.from(d.bytes));
console.log('formati: tutte le prove superate');
