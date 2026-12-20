var M = require('../mappe-core.js');
var assert = require('assert');
var fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');

// albero e operazioni
var map = M.newMap('Urbanizzare la tecnica', 'idee');
var a = M.addChild(map, map.root.id, 'Limite');
var b = M.addChild(map, map.root.id, 'Misura');
var c = M.addSibling(map, a.id, 'Progetto');
assert.deepStrictEqual(map.root.children.map(function (n) { return n.text; }), ['Limite', 'Progetto', 'Misura']);
var a1 = M.addChild(map, a.id, 'inscritto nel codice');
assert.strictEqual(M.count(map), 5);
assert.strictEqual(M.find(map, a1.id).depth, 2);
assert.ok(M.indent(map, c.id)); assert.strictEqual(M.find(map, c.id).parent.id, a.id);
assert.ok(M.outdent(map, c.id)); assert.strictEqual(M.find(map, c.id).parent.id, map.root.id); assert.strictEqual(M.find(map, c.id).index, 1);
assert.ok(M.moveBy(map, b.id, -1)); assert.deepStrictEqual(map.root.children.map(function (n) { return n.text; }), ['Limite', 'Misura', 'Progetto']);
assert.ok(!M.moveBy(map, a.id, -1)); assert.ok(!M.indent(map, a.id)); assert.ok(!M.outdent(map, a.id));
assert.ok(!M.reparent(map, a.id, a1.id), 'un nodo non entra nel proprio ramo');
assert.ok(M.reparent(map, c.id, a1.id)); assert.strictEqual(M.find(map, c.id).depth, 3);
a.collapsed = true; assert.strictEqual(M.visible(map).length, 3); a.collapsed = false; assert.strictEqual(M.visible(map).length, 5);
map.cross.push({ id: 'x1', from: b.id, to: c.id, label: 'presuppone' });
var next = M.remove(map, a.id); assert.strictEqual(next.id, b.id); assert.strictEqual(M.count(map), 2); assert.strictEqual(map.cross.length, 0);
assert.strictEqual(M.remove(map, map.root.id), null);

// ruoli nelle mappe argomentative
var arg = M.newMap('La tecnica è neutrale', 'argomento');
assert.strictEqual(arg.root.role, 'tesi');
var r = M.addChild(arg, arg.root.id, 'È solo uno strumento'); assert.strictEqual(r.role, 'ragione');
var o = M.addChild(arg, r.id, 'Ogni strumento porta una forma di potere'); assert.strictEqual(o.role, 'obiezione');
var rp = M.addChild(arg, o.id, 'Ma il potere dipende dall\'uso'); assert.strictEqual(rp.role, 'replica');
assert.strictEqual(M.addSibling(arg, o.id, 'Seconda obiezione').role, 'obiezione');
o.note = 'Vedi Anders, il dislivello prometeico.'; o.ref = { type: 'doc', key: 's1/Saggio uno.docx', label: 'Saggio uno', pos: 120, len: 44 };
arg.cross.push({ id: 'x9', from: rp.id, to: arg.root.id, label: 'sostiene' });

// disposizione: nessuna sovrapposizione, figli a destra del genitore
var lay = M.layout(arg, function (n) { return { w: 60 + n.text.length * 4, h: 30 + (n.note ? 20 : 0) }; });
var ids = Object.keys(lay.pos); assert.strictEqual(ids.length, M.count(arg));
M.walk(arg, function (n, parent) { if (parent) assert.ok(lay.pos[n.id].x >= lay.pos[parent.id].x + lay.pos[parent.id].w + 60); });
for (var i = 0; i < ids.length; i++) for (var j = i + 1; j < ids.length; j++) {
  var p = lay.pos[ids[i]], q = lay.pos[ids[j]];
  assert.ok(!(p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h), 'sovrapposizione');
}
assert.ok(lay.width > 0 && lay.height > 0);

// andata e ritorno in JSON Canvas
var canvas = M.toCanvas(arg, lay.pos);
assert.strictEqual(canvas.nodes.length, 5); assert.strictEqual(canvas.edges.length, 5);
assert.ok(canvas.nodes.every(function (n) { return n.type === 'text' && typeof n.x === 'number' && n.width > 0 && n.id; }));
assert.ok(canvas.edges.every(function (e) { return e.fromNode && e.toNode && e.id; }));
var on = canvas.nodes.filter(function (n) { return n.id === o.id; })[0];
assert.strictEqual(on.color, '1'); assert.ok(/\[Fonte: Saggio uno\]\(socius:\/\/doc\/s1%2FSaggio%20uno\.docx\?pos=120&len=44\)$/.test(on.text), on.text);
var back = M.fromCanvas(JSON.parse(JSON.stringify(canvas)), 'x');
assert.strictEqual(back.kind, 'argomento'); assert.strictEqual(M.toOutline(back), M.toOutline(arg));
var bo = M.find(back, o.id).node; assert.deepStrictEqual(bo.ref, o.ref); assert.strictEqual(bo.note, o.note); assert.strictEqual(bo.role, 'obiezione');
assert.strictEqual(back.cross.length, 1); assert.strictEqual(back.cross[0].label, 'sostiene');

// lo stesso file senza i campi «socius», come lo lascerebbe un programma che li scarta
var bare = JSON.parse(JSON.stringify(canvas)); delete bare.socius; bare.nodes.forEach(function (n) { delete n.socius; }); bare.edges.forEach(function (e) { delete e.socius; });
var poor = M.fromCanvas(bare, 'x');
assert.strictEqual(M.count(poor), 5); assert.strictEqual(poor.root.text, 'La tecnica è neutrale');
var po = M.find(poor, o.id).node;
assert.strictEqual(po.text, o.text); assert.strictEqual(po.note, o.note); assert.strictEqual(po.ref.key, 's1/Saggio uno.docx'); assert.strictEqual(po.ref.pos, 120);
assert.strictEqual(M.find(poor, rp.id).parent.id, o.id);
assert.strictEqual(M.fromCanvas({}, 'Vuota').root.text, 'Vuota');
// un ciclo non deve bloccare la lettura
var loop = { nodes: [{ id: 'a', type: 'text', text: 'A', x: 0, y: 0 }, { id: 'b', type: 'text', text: 'B', x: 300, y: 0 }], edges: [{ id: '1', fromNode: 'a', toNode: 'b' }, { id: '2', fromNode: 'b', toNode: 'a' }] };
assert.strictEqual(M.count(M.fromCanvas(loop, 'x')), 2);

// scaletta
var out = M.toOutline(arg);
assert.ok(/^# La tecnica è neutrale\n\n- Ragione: È solo uno strumento\n  - Obiezione: Ogni strumento porta una forma di potere — fonte: Saggio uno\n    Vedi Anders/.test(out), out);

// Word: l'archivio deve essere leggibile e contenere i titoli
var bytes = M.docx(arg);
assert.strictEqual(bytes[0], 0x50); assert.strictEqual(bytes[1], 0x4b);
var tmp = path.join(os.tmpdir(), 'mappa-prova.docx'); fs.writeFileSync(tmp, Buffer.from(bytes));
var listing = cp.execSync('python3 -c "import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(z.namelist()); d=z.read(\'word/document.xml\').decode(); print(d.count(\'<w:p>\'), \'Heading1\' in d, \'Fonte: Saggio uno\' in d)" ' + tmp).toString();
assert.ok(/word\/document\.xml/.test(listing) && /True True/.test(listing), listing);
console.log('mappe: tutte le prove superate');
