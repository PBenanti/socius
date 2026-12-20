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

// ---------------------------------------------------------------- testi: PDF, Word, ritorno al testo
const X = require('../mappe-testi.js');
{
  // due colonne, titolo a tutta pagina, testatina, numero di pagina, nota con richiamo
  const items = [], W = 595, H = 842;
  const line = (s, x, y, size) => items.push({ s, x, y, w: s.length * size * 0.5, size });
  line('Rivista di filosofia', 60, 800, 9); line('LA MISURA', 180, 740, 18);
  const L = ['Primo capoverso della colonna', 'di sinistra che continua qui', 'e finisce in questa riga.', 'Secondo capoverso che prose-'];
  const R = ['gue nella colonna di destra', 'fino a chiudersi qui.', 'Terzo capoverso, breve.'];
  L.forEach((s, i) => line(s, i === 0 || i === 3 ? 72 : 60, 700 - i * 14 - (i === 3 ? 0 : 0), 11));
  items.push({ s: '1', x: 60 + 'e finisce in questa riga.'.length * 5.5 + 1, y: 700 - 2 * 14 + 4, w: 4, size: 7 });
  R.forEach((s, i) => line(s, i === 2 ? 322 : 310, 700 - i * 14, 11));
  line('1 Nota a piè di pagina della', 60, 120, 8.5); line('colonna di sinistra.', 60, 110, 8.5);
  line('12', 290, 40, 9);
  const pages = [{ w: W, h: H, items }, { w: W, h: H, items: [{ s: 'Rivista di filosofia', x: 60, y: 800, w: 90, size: 9 }, { s: 'Seguito del testo.', x: 60, y: 700, w: 100, size: 11 }, { s: '13', x: 290, y: 40, w: 10, size: 9 }] },
    { w: W, h: H, items: [{ s: 'Rivista di filosofia', x: 60, y: 800, w: 90, size: 9 }, { s: 'Fine.', x: 60, y: 700, w: 30, size: 11 }, { s: '14', x: 290, y: 40, w: 10, size: 9 }] }];
  const r = X.pdfLayout(pages);
  const ps = r.text.split('\n\n');
  assert.equal(ps[0], '# LA MISURA');
  assert.equal(ps[1], 'Primo capoverso della colonna di sinistra che continua qui e finisce in questa riga.');
  assert.equal(ps[2], 'Secondo capoverso che prosegue nella colonna di destra fino a chiudersi qui.');
  assert.equal(ps[3], 'Terzo capoverso, breve.');
  assert.ok(!/Rivista|\b1[234]\b/.test(r.text), r.text);
  assert.equal(r.notes.length, 1); assert.equal(r.notes[0], '1 Nota a piè di pagina della colonna di sinistra.');
  assert.equal(r.info.columns, 1); assert.equal(r.info.calls, 1); assert.equal(r.info.margins, 6); assert.equal(r.info.headings, 1);
}
{
  // Word: stili di titolo, titolo a mano in grassetto, tabella, sezione finale
  const styles = '<w:styles><w:style w:type="paragraph" w:styleId="Titolo1"><w:name w:val="heading 1"/></w:style><w:style w:type="paragraph" w:styleId="Sotto"><w:name w:val="Mio sottotitolo"/><w:basedOn w:val="Titolo2"/></w:style><w:style w:type="paragraph" w:styleId="Titolo2"><w:name w:val="heading 2"/></w:style></w:styles>';
  const p = (t, st, bold) => '<w:p>' + (st ? '<w:pPr><w:pStyle w:val="' + st + '"/></w:pPr>' : '') + '<w:r>' + (bold ? '<w:rPr><w:b/><w:bCs/></w:rPr>' : '') + '<w:t xml:space="preserve">' + t + '</w:t></w:r></w:p>';
  const body = p('Il limite', 'Titolo1') + p('Primo capoverso sul limite, con una nota<w:footnoteReference w:id="2"/>.'.replace('<w:footnoteReference w:id="2"/>', '')) + p('Una soglia', 'Sotto') + p('Secondo capoverso &amp; altro.') +
    '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>cella</w:t></w:r></w:p></w:tc></w:tr></w:tbl>' + p('Titolo a mano', null, true) + p('Terzo capoverso.') + '<w:p/>' + '<w:sectPr><w:pgSz w:w="11906"/></w:sectPr>';
  const doc = '<?xml version="1.0"?><w:document xmlns:w="x"><w:body>' + body + '</w:body></w:document>';
  const parts = X.docxBlocks(doc, styles);
  assert.equal(parts.head + parts.blocks.map(b => b.xml).join('') + parts.tail, doc);
  assert.deepEqual(parts.blocks.map(b => b.level), [1, 0, 2, 0, 0, 7, 0, 0]);
  assert.equal(parts.blocks[3].text, 'Secondo capoverso & altro.'); assert.equal(parts.blocks[4].kind, 'tbl'); assert.ok(/sectPr/.test(parts.tail));
  const text = 'Il limite\n\nPrimo capoverso sul limite, con una nota.\n\nUna soglia\n\nSecondo capoverso & altro.\n\ncella\n\nTitolo a mano\n\nTerzo capoverso.\n\n';
  assert.equal(X.alignBlocks(parts.blocks, text), 7);
  const heads = parts.blocks.filter(b => b.level && b.pos != null).map(b => ({ pos: b.pos, level: b.level }));
  const fm = X.fromText(text, 'Doc', { headings: heads });
  assert.equal(fm.headings, 3);
  assert.deepEqual(fm.map.root.children.map(c => c.text), ['Il limite']);
  assert.deepEqual(fm.map.root.children[0].children.map(c => c.text), ['Primo capoverso sul limite, con una nota.', 'Una soglia']);
  assert.equal(fm.map.root.children[0].children[1].children[2].text, 'Titolo a mano');
  // ritorno al testo: «Una soglia» passa davanti, un nodo nuovo senza fonte, la tabella segue il suo capoverso
  const nodes = [];
  (function rec(n) { n.children.forEach(c => { nodes.push({ id: c.id, text: c.text, pos: c.span ? c.span.pos : null }); rec(c); }); })(fm.map.root);
  const byText = t => nodes.find(n => n.text === t);
  const soglia = nodes.splice(nodes.indexOf(byText('Una soglia')), 3);        // Una soglia, Secondo capoverso, cella
  assert.equal(soglia[1].text, 'Secondo capoverso & altro.');
  const mine = [nodes[0]].concat(soglia.slice(0, 2), nodes.slice(1), [{ id: 'nuovo', text: 'Idea ancora da scrivere', pos: null }]);
  const plan = X.backPlan(parts.blocks, mine, { placeholders: true });
  const seq = plan.order.map(o => o.block != null ? parts.blocks[o.block].text || '·' : '[' + o.text + ']');
  assert.deepEqual(seq, ['Il limite', 'Una soglia', 'Secondo capoverso & altro.', 'cella', 'Primo capoverso sul limite, con una nota.', 'Titolo a mano', 'Terzo capoverso.', '·', '[Idea ancora da scrivere]']);
  assert.deepEqual(plan.bare, ['nuovo']); assert.deepEqual(plan.loose.map(i => parts.blocks[i].text), ['cella']); assert.equal(plan.moved, 1);
  const out = X.reorderDocx(parts, plan.order);
  assert.ok(out.indexOf('Una soglia') < out.indexOf('Primo capoverso') && out.indexOf('<w:tbl>') < out.indexOf('Primo capoverso') && /Da scrivere: Idea ancora da scrivere/.test(out) && out.endsWith('</w:body></w:document>'));
  assert.equal((out.match(/<w:p[ >\/]/g) || []).length, (doc.match(/<w:p[ >\/]/g) || []).length + 1);
  // senza spostamenti l'ordine resta quello del testo
  const same = X.backPlan(parts.blocks, [].concat(nodes.slice(0, 1), soglia.slice(0, 2), nodes.slice(1)).sort((a, b) => a.pos - b.pos), {});
  assert.equal(same.moved, 0); assert.deepEqual(same.order.map(o => o.block), [0, 1, 2, 3, 4, 5, 6, 7]);
}
console.log('testi: tutte le prove superate');
{
  // le pagine di un PDF nel testo ricostruito
  const pg = (n, lines) => ({ w: 595, h: 842, items: lines.map((s, i) => ({ s, x: 60, y: 700 - i * 14, w: s.length * 5.5, size: 11 })).concat([{ s: String(n), x: 290, y: 40, w: 10, size: 9 }]) });
  const r = X.pdfLayout([pg(7, ['Primo capoverso della pagina sette.', 'Secondo capoverso che continua']), pg(8, ['nella pagina otto e finisce.', 'Terzo capoverso.'])]);
  assert.deepEqual(r.info.pagesAt.map(p => [p.n, p.label]), [[1, '7'], [2, '8']]);
  assert.equal(r.text.slice(r.info.pagesAt[1].pos, r.info.pagesAt[1].pos + 17), 'nella pagina otto');
}
console.log('pagine: prova superata');
