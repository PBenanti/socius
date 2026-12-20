/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — nucleo: normalizzazione del testo e ricerca.
   Non dipende dal browser: lo stesso file gira in Node per le prove
   e potrà essere riusato in un'eventuale app desktop. */
(function (root) {
  'use strict';

  var MAP = { '\u2019': "'", '\u2018': "'", '\u02BC': "'", '\u00A0': ' ', '\u202F': ' ', '\u2009': ' ', '\u00AD': ' ' };

  /* Minuscole e senza accenti, mantenendo la stessa lunghezza dell'originale:
     ogni posizione del testo normalizzato corrisponde alla stessa posizione del testo vero. */
  function normalize(s) {
    var out = new Array(s.length);
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      var code = s.charCodeAt(i);
      if (code < 128) {
        out[i] = (code >= 65 && code <= 90) ? String.fromCharCode(code + 32) : c;
        continue;
      }
      if (MAP[c]) { out[i] = MAP[c]; continue; }
      if (code >= 0xD800 && code <= 0xDFFF) { out[i] = c; continue; }
      var n = c.normalize('NFD')[0].toLowerCase();
      out[i] = (n.length === 1) ? n : c;
    }
    return out.join('');
  }

  /* Interrogazione: parole separate da spazi (tutte richieste)
     e frasi esatte tra virgolette "…" oppure «…». */
  function parseQuery(q) {
    var terms = [];
    var re = /"([^"]+)"|«([^»]+)»|\u201C([^\u201D]+)\u201D|(\S+)/g;
    var m;
    while ((m = re.exec(q)) !== null) {
      var raw = m[1] || m[2] || m[3] || m[4] || '';
      var t = normalize(raw).replace(/\s+/g, ' ').trim();
      if (m[4]) t = t.replace(/^[.,;:!?()«»"]+|[.,;:!?()«»"]+$/g, '');
      if (t.length >= 2 && terms.indexOf(t) === -1) terms.push(t);
    }
    return terms;
  }

  function findAll(norm, term, limit) {
    var hits = [];
    var from = 0;
    while (true) {
      var p = norm.indexOf(term, from);
      if (p === -1) break;
      hits.push(p);
      if (limit && hits.length >= limit) break;
      from = p + term.length;
    }
    return hits;
  }

  /* Restituisce null se manca anche un solo termine. */
  function searchDoc(norm, terms) {
    var hits = [];
    var count = 0;
    for (var i = 0; i < terms.length; i++) {
      var h = findAll(norm, terms[i], 5000);
      if (!h.length) return null;
      count += h.length;
      for (var j = 0; j < h.length; j++) hits.push({ pos: h[j], len: terms[i].length, term: i });
    }
    hits.sort(function (a, b) { return a.pos - b.pos; });
    return { count: count, hits: hits };
  }

  function snippet(text, pos, len, radius) {
    radius = radius || 110;
    var start = Math.max(0, pos - radius);
    var end = Math.min(text.length, pos + len + radius);
    while (start > 0 && !/\s/.test(text[start - 1]) && pos - start < radius + 25) start--;
    while (end < text.length && !/\s/.test(text[end]) && end - (pos + len) < radius + 25) end++;
    var clean = function (s) { return s.replace(/\s+/g, ' '); };
    return {
      before: (start > 0 ? '…' : '') + clean(text.slice(start, pos)).replace(/^\s+/, ''),
      match: text.slice(pos, pos + len),
      after: clean(text.slice(pos + len, end)).replace(/\s+$/, '') + (end < text.length ? '…' : '')
    };
  }

  /* Sceglie fino a `max` passi distanti tra loro, preferendo quelli
     in cui compaiono più termini diversi a breve distanza. */
  function pickSnippets(hits, nTerms, max, gap) {
    max = max || 3; gap = gap || 300;
    var scored = hits.map(function (h, i) {
      var seen = {}; seen[h.term] = 1; var n = 1;
      for (var j = i + 1; j < hits.length && hits[j].pos - h.pos < 200; j++) {
        if (!seen[hits[j].term]) { seen[hits[j].term] = 1; n++; }
      }
      return { h: h, n: n };
    });
    scored.sort(function (a, b) { return (b.n - a.n) || (a.h.pos - b.h.pos); });
    var chosen = [];
    for (var k = 0; k < scored.length && chosen.length < max; k++) {
      var p = scored[k].h.pos;
      var near = chosen.some(function (c) { return Math.abs(c.pos - p) < gap; });
      if (!near) chosen.push(scored[k].h);
    }
    chosen.sort(function (a, b) { return a.pos - b.pos; });
    return chosen;
  }

  /* docs: [{ key, name, text, norm, mtime, sourceId, ... }] */
  function search(docs, query, opts) {
    opts = opts || {};
    var terms = parseQuery(query);
    if (!terms.length) return { terms: terms, results: [] };
    var results = [];
    for (var i = 0; i < docs.length; i++) {
      var d = docs[i];
      if (opts.sourceId && d.sourceId !== opts.sourceId) continue;
      var r = searchDoc(d.norm, terms);
      if (!r) continue;
      var nameNorm = d.nameNorm || normalize(d.name);
      var inName = terms.filter(function (t) { return nameNorm.indexOf(t) !== -1; }).length;
      results.push({
        doc: d,
        count: r.count,
        hits: r.hits,
        score: r.count + inName * 25,
        snippets: pickSnippets(r.hits, terms.length, opts.maxSnippets || 3)
      });
    }
    if (opts.sort === 'date') results.sort(function (a, b) { return (b.doc.mtime || 0) - (a.doc.mtime || 0); });
    else if (opts.sort === 'old') results.sort(function (a, b) { return (a.doc.mtime || 0) - (b.doc.mtime || 0); });
    else results.sort(function (a, b) { return (b.score - a.score) || ((b.doc.mtime || 0) - (a.doc.mtime || 0)); });
    return { terms: terms, results: results };
  }


  // ------------------------------------------------------------------ parole
  var WORD = /[\p{L}\p{N}]+/gu;

  /* Forma canonica: le sole parole, minuscole e senza accenti, separate da uno spazio,
     con uno spazio in testa e in coda (così ' parola ' trova solo parole intere). */
  function canon(text) {
    var m = normalize(text).match(WORD);
    return m ? ' ' + m.join(' ') + ' ' : ' ';
  }
  function docCanon(d) { return d.canon || (d.canon = canon(d.text || '')); }

  /* Posizioni [inizio, fine] nel testo originale delle parole da `first` a `last` (comprese). */
  function wordSpan(text, first, last) {
    var re = new RegExp(WORD.source, 'gu');
    var norm = normalize(text);
    var m, i = 0, start = -1, end = -1;
    while ((m = re.exec(norm)) !== null) {
      if (i === first) start = m.index;
      if (i === last) { end = m.index + m[0].length; break; }
      i++;
    }
    return (start === -1 || end === -1) ? null : { pos: start, len: end - start };
  }

  // ------------------------------------------------------------------ autoripetizione
  function hashRange(str, from, to) {
    var h = 0x811c9dc5;
    for (var i = from; i < to; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  }
  var BUCKET_BITS = 20;

  /* Indice dei gruppi di `n` parole del corpus, presi ogni `k` parole.
     Interrogando il testo nuovo a ogni parola, ogni coincidenza di almeno n + k - 1 parole viene trovata. */
  function buildShingleIndex(docs, opts) {
    opts = opts || {};
    var n = opts.n || 5, k = opts.k || 4;
    var spacesOf = new Array(docs.length);
    var M = 0;
    for (var d = 0; d < docs.length; d++) {
      var c = docCanon(docs[d]);
      var cnt = 0;
      for (var i = 0; i < c.length; i++) if (c.charCodeAt(i) === 32) cnt++;
      var sp = new Int32Array(cnt);
      var j = 0;
      for (i = 0; i < c.length; i++) if (c.charCodeAt(i) === 32) sp[j++] = i;
      spacesOf[d] = sp;
      var wc = cnt - 1;
      if (wc >= n) M += Math.floor((wc - n) / k) + 1;
    }
    var H = new Uint32Array(M), D = new Uint32Array(M), P = new Uint32Array(M);
    var m = 0;
    for (d = 0; d < docs.length; d++) {
      c = docs[d].canon; sp = spacesOf[d]; wc = sp.length - 1;
      for (j = 0; j + n <= wc; j += k) {
        H[m] = hashRange(c, sp[j] + 1, sp[j + n]); D[m] = d; P[m] = sp[j]; m++;
      }
    }
    // ordinamento per secchi sui bit alti dell'impronta
    var nb = 1 << BUCKET_BITS, shift = 32 - BUCKET_BITS;
    var start = new Uint32Array(nb + 1);
    for (i = 0; i < M; i++) start[(H[i] >>> shift) + 1]++;
    for (i = 0; i < nb; i++) start[i + 1] += start[i];
    var fill = start.slice(0, nb);
    var SH = new Uint32Array(M), SD = new Uint32Array(M), SP = new Uint32Array(M);
    for (i = 0; i < M; i++) { var q = fill[H[i] >>> shift]++; SH[q] = H[i]; SD[q] = D[i]; SP[q] = P[i]; }
    return { n: n, k: k, size: M, docs: docs, start: start, shift: shift, H: SH, D: SD, P: SP };
  }

  /* Cerca nel corpus i passi del testo nuovo già scritti altrove.
     Uso: var sc = repeatScanner(testo, docs, { index }); while (!sc.done) sc.step(500); sc.results() */
  function repeatScanner(newText, docs, opts) {
    opts = opts || {};
    var index = (opts.index && opts.index.docs === docs) ? opts.index : buildShingleIndex(docs, opts);
    var n = index.n, minWords = opts.minWords || (index.n + index.k - 1);
    var words = normalize(newText).match(WORD) || [];
    var covered = new Array(docs.length).fill(0);   // per documento: prima parola non ancora coperta
    var runs = [];
    var i = 0;
    var sc = { done: words.length < n, total: words.length, progress: 0, index: index };

    function one(i) {
      var inner = words.slice(i, i + n).join(' ');
      var h = hashRange(inner, 0, inner.length);
      var b = h >>> index.shift;
      var probe = null;
      for (var q = index.start[b]; q < index.start[b + 1]; q++) {
        if (index.H[q] !== h) continue;
        var d = index.D[q];
        if (covered[d] > i) continue;
        var c = docs[d].canon, p = index.P[q];
        if (!probe) probe = ' ' + inner + ' ';
        if (!c.startsWith(probe, p)) continue;
        // estensione in avanti
        var endNew = i + n, endC = p + probe.length;
        while (endNew < words.length) {
          var w = words[endNew];
          if (c.substr(endC, w.length + 1) !== w + ' ') break;
          endC += w.length + 1; endNew++;
        }
        // estensione all'indietro
        var startNew = i, startC = p;
        while (startNew > 0) {
          var bw = words[startNew - 1];
          if (startC - bw.length - 1 < 0 || c.substr(startC - bw.length - 1, bw.length + 1) !== ' ' + bw) break;
          startC -= bw.length + 1; startNew--;
        }
        covered[d] = endNew;
        var len = endNew - startNew;
        if (len >= minWords) {
          var firstWord = 0;
          for (var x = 0; x < startC; x++) if (c.charCodeAt(x) === 32) firstWord++;
          runs.push({ docIndex: d, newStart: startNew, len: len, docWord: firstWord });
        }
      }
    }

    sc.step = function (count) {
      for (var x = 0; x < count && !sc.done; x++) {
        one(i);
        i++;
        if (i + n > words.length) sc.done = true;
      }
      sc.progress = sc.done ? 1 : i / Math.max(1, words.length);
    };

    sc.results = function () {
      var mark = new Uint8Array(words.length);
      var byDoc = {};
      runs.forEach(function (r) {
        for (var x = r.newStart; x < r.newStart + r.len; x++) mark[x] = 1;
        var g = byDoc[r.docIndex] || (byDoc[r.docIndex] = { doc: docs[r.docIndex], runs: [], words: 0 });
        var dup = g.runs.some(function (y) { return y.newStart === r.newStart && y.len === r.len; });
        if (!dup) { g.runs.push(r); g.words += r.len; }
      });
      var coveredWords = 0;
      for (var x = 0; x < mark.length; x++) coveredWords += mark[x];
      var groups = Object.keys(byDoc).map(function (key) {
        var g = byDoc[key];
        g.runs.sort(function (a, b2) { return a.newStart - b2.newStart; });
        g.runs.forEach(function (r) {
          var sp = wordSpan(newText, r.newStart, r.newStart + r.len - 1);
          r.text = sp ? newText.slice(sp.pos, sp.pos + sp.len).replace(/\s+/g, ' ') : '';
        });
        return g;
      });
      groups.sort(function (a, b2) { return b2.words - a.words; });
      return { totalWords: words.length, coveredWords: coveredWords, groups: groups };
    };
    return sc;
  }

  // ------------------------------------------------------------------ testi affini
  var STOP = {};
  ('alla alle allo agli anche ancora avere aveva avevano come cosa cose così cui dagli dalla dalle dallo degli della delle dello dentro dopo dove dunque ecco essa esse essere essi esso erano fare fatto fino fosse fra gia gli hanno loro mai mentre mio mia miei molto nella nelle nello negli noi non nostra nostro ogni oltre per perche pero piu poi puo quale quali qualche quando quanto quella quelle quelli quello questa queste questi questo quindi sara sarebbe senza sia siamo siano solo sono sopra sotto sua sue sugli sulla sulle sullo suo suoi tra tutta tutte tutti tutto una uno voi ' +
   'about after also because been before being between both could does from have here into just like more most much only other over same should some such than that their them then there these they this those through under very were what when where which while will with would your').split(' ').forEach(function (w) { STOP[w] = 1; });

  /* Documenti del corpus affini a un testo breve, per termini rari in comune.
     Restituisce [{ doc, score, shared: [termini] }] in ordine di affinità. */
  function related(text, docs, opts) {
    opts = opts || {};
    var words = normalize(text).match(WORD) || [];
    var tf = {};
    words.forEach(function (w) { if (w.length >= 4 && !STOP[w] && !/^\d+$/.test(w)) tf[w] = (tf[w] || 0) + 1; });
    var terms = Object.keys(tf);
    if (!terms.length || !docs.length) return [];
    if (terms.length > 250) { terms.sort(function (a, b) { return tf[b] - tf[a]; }); terms = terms.slice(0, 250); }
    var N = docs.length;
    var scores = new Array(N).fill(0);
    var shared = new Array(N);
    terms.forEach(function (t) {
      var probe = ' ' + t + ' ';
      var hit = [];
      for (var d = 0; d < N; d++) if (docCanon(docs[d]).indexOf(probe) !== -1) hit.push(d);
      if (!hit.length || hit.length > Math.max(2, N * 0.4)) return;   // assente oppure troppo comune
      var idf = Math.log(1 + N / hit.length);
      var weight = idf * (1 + Math.log(tf[t]));
      hit.forEach(function (d) { scores[d] += weight; (shared[d] || (shared[d] = [])).push({ t: t, w: weight }); });
    });
    var out = [];
    for (var d = 0; d < N; d++) {
      if (!scores[d] || !shared[d] || shared[d].length < (opts.minShared || 2)) continue;
      var lengthK = docCanon(docs[d]).length / 6000;   // circa migliaia di parole
      shared[d].sort(function (a, b) { return b.w - a.w; });
      out.push({ doc: docs[d], score: scores[d] / (1 + 0.35 * Math.log(1 + lengthK)), shared: shared[d].slice(0, 6).map(function (x) { return x.t; }) });
    }
    out.sort(function (a, b) { return b.score - a.score; });
    return out.slice(0, opts.max || 8);
  }

  // ------------------------------------------------------------------ passi pertinenti
  function chunks(text, target, cap) {
    var out = [];
    var start = 0, cs = -1, ce = -1;
    function flush() { if (cs !== -1 && ce > cs) out.push({ pos: cs, len: ce - cs }); cs = -1; ce = -1; }
    while (start <= text.length) {
      var end = text.indexOf('\n', start);
      if (end === -1) end = text.length;
      var a = start, b = end;
      while (a < b && /\s/.test(text[a])) a++;
      while (b > a && /\s/.test(text[b - 1])) b--;
      while (b - a > cap) {             // capoverso troppo lungo: si spezza a uno spazio
        flush();
        var cut = text.lastIndexOf(' ', a + cap);
        if (cut <= a) cut = a + cap;
        out.push({ pos: a, len: cut - a });
        a = cut + 1;
      }
      if (b > a) {
        if (cs !== -1 && b - cs > cap) flush();
        if (cs === -1) cs = a;
        ce = b;
        if (ce - cs >= target) flush();
      }
      start = end + 1;
    }
    flush();
    return out;
  }

  /* I passi del corpus più pertinenti a un testo, per termini rari in comune.
     Restituisce [{ doc, pos, len, text, score, shared }]. */
  function passages(text, docs, opts) {
    opts = opts || {};
    var max = opts.max || 10, perDoc = opts.perDoc || 3;
    var words = normalize(text).match(WORD) || [];
    var tf = {};
    words.forEach(function (w) { if (w.length >= 4 && !STOP[w] && !/^\d+$/.test(w)) tf[w] = (tf[w] || 0) + 1; });
    var terms = Object.keys(tf);
    if (!terms.length || !docs.length) return [];
    if (terms.length > 250) { terms.sort(function (a, b) { return tf[b] - tf[a]; }); terms = terms.slice(0, 250); }
    var N = docs.length;
    var weight = {};
    var docScore = new Array(N).fill(0);
    terms.forEach(function (t) {
      var probe = ' ' + t + ' ';
      var hit = [];
      for (var d = 0; d < N; d++) if (docCanon(docs[d]).indexOf(probe) !== -1) hit.push(d);
      if (!hit.length) return;
      // i termini molto diffusi restano, ma pesano poco
      weight[t] = Math.log(1 + N / hit.length) * (1 + Math.log(tf[t]));
      hit.forEach(function (d) { docScore[d] += weight[t]; });
    });
    var live = Object.keys(weight);
    if (!live.length) return [];
    var order = [];
    for (var d = 0; d < N; d++) if (docScore[d] > 0) order.push(d);
    order.sort(function (a, b) { return docScore[b] - docScore[a]; });
    order = order.slice(0, opts.maxDocs || 25);

    var found = [];
    order.forEach(function (d) {
      var doc = docs[d];
      var local = [];
      chunks(doc.text || '', opts.target || 500, opts.cap || 1300).forEach(function (c) {
        var piece = doc.text.slice(c.pos, c.pos + c.len);
        var cn = canon(piece);
        var score = 0, shared = [];
        live.forEach(function (t) {
          var n = 0, from = 0, probe = ' ' + t + ' ';
          while ((from = cn.indexOf(probe, from)) !== -1) { n++; from += probe.length - 1; }
          if (n) { score += weight[t] * (1 + Math.log(n)); shared.push({ t: t, w: weight[t] }); }
        });
        if (shared.length < (opts.minShared || 2)) return;
        shared.sort(function (a, b) { return b.w - a.w; });
        local.push({ doc: doc, pos: c.pos, len: c.len, text: piece, score: score, shared: shared.slice(0, 6).map(function (x) { return x.t; }) });
      });
      local.sort(function (a, b) { return b.score - a.score; });
      found = found.concat(local.slice(0, perDoc));
    });
    found.sort(function (a, b) { return b.score - a.score; });
    return found.slice(0, max);
  }

  // ------------------------------------------------------------------ citazioni
  /* Estrae le citazioni dirette di un testo: ciò che sta tra «…», “…” oppure "…", da `minWords` parole in su.
     Restituisce [{ pos, len, text, words }] con posizione e lunghezza del contenuto, virgolette escluse. */
  function extractQuotes(text, minWords) {
    minWords = minWords || 5;
    var out = [];
    var res = [/«([^«»]{12,2500})»/g, /\u201C([^\u201C\u201D]{12,2500})\u201D/g, /"([^"\n]{12,900})"/g];
    res.forEach(function (re) {
      var m;
      while ((m = re.exec(text)) !== null) {
        var inner = m[1];
        var lead = inner.length - inner.replace(/^\s+/, '').length;
        var body = inner.trim();
        var w = (normalize(body).match(WORD) || []).length;
        if (w >= minWords) out.push({ pos: m.index + 1 + lead, len: body.length, text: body, words: w });
      }
    });
    out.sort(function (a, b) { return a.pos - b.pos; });
    return out.filter(function (q, i) { return i === 0 || q.pos >= out[i - 1].pos + out[i - 1].len; });
  }

  /* Cerca ogni citazione, parola per parola, in un insieme di fonti (documenti o estratti con campo `text`).
     `skip(fonte)` esclude una fonte, per esempio il manoscritto stesso.
     Per ogni citazione restituisce le migliori coincidenze: [{ source, len, total, sourceWord, exact }], le più complete per prime. */
  function verifyQuotes(quotes, sources, opts) {
    opts = opts || {};
    var index = (opts.index && opts.index.docs === sources) ? opts.index : buildShingleIndex(sources, opts);
    var skip = opts.skip || function () { return false; };
    return quotes.map(function (q) {
      var matches = [];
      if (q.words < index.n + index.k - 1) {
        // citazione breve: ricerca diretta della sequenza intera
        var probe = canon(q.text);
        for (var d = 0; d < sources.length; d++) {
          if (skip(sources[d])) continue;
          var c = docCanon(sources[d]);
          var p = c.indexOf(probe);
          if (p === -1) continue;
          var fw = 0;
          for (var x = 0; x < p; x++) if (c.charCodeAt(x) === 32) fw++;
          matches.push({ source: sources[d], len: q.words, total: q.words, sourceWord: fw, exact: true });
        }
      } else {
        var sc = repeatScanner(q.text, sources, { index: index });
        while (!sc.done) sc.step(5000);
        sc.results().groups.forEach(function (g) {
          if (skip(g.doc)) return;
          var best = g.runs.reduce(function (a, b) { return b.len > a.len ? b : a; });
          // `total`: parole coperte sommando i tratti coincidenti (una parola cambiata spezza la citazione in due tratti)
          matches.push({ source: g.doc, len: best.len, total: Math.min(q.words, g.words), sourceWord: best.docWord, exact: best.len >= q.words });
        });
      }
      matches.sort(function (a, b) { return (b.exact - a.exact) || (b.total - a.total) || (b.len - a.len); });
      return { quote: q, matches: matches.slice(0, 6) };
    });
  }

  // ------------------------------------------------------------------ grafo dei testi
  /* Calcola i legami tra tutti i documenti, a piccoli passi per non bloccare la pagina.
     - passi in comune: impronte di gruppi di 5 parole scelte in base al contenuto (una su `mod`),
       così due testi con lo stesso passo producono le stesse impronte comunque sia allineato;
     - termini in comune: le parole più caratteristiche di ogni documento, pesate per rarità.
     Uso: var job = graphJob(docs); while (!job.done) job.step(40); job.result */
  function graphJob(docs, opts) {
    opts = opts || {};
    var N = docs.length, n = 5, mod = opts.mod || 8;
    var minShared = opts.minShared || 3, topK = opts.topK || 4, nKeys = opts.keywords || 25;
    var prints = new Map();          // impronta -> documenti
    var df = new Map();              // termine -> numero di documenti
    var tfs = new Array(N);
    var job = { done: N === 0, progress: 0, phase: 'lettura', result: N === 0 ? { keywords: [], passLinks: [], termLinks: [] } : null };
    var i = 0;

    function readDoc(d) {
      var c = docCanon(docs[d]);
      // impronte
      var sp = [];
      for (var x = 0; x < c.length; x++) if (c.charCodeAt(x) === 32) sp.push(x);
      var wc = sp.length - 1;
      var seen = new Set();
      for (var j = 0; j + n <= wc; j++) {
        var h = hashRange(c, sp[j] + 1, sp[j + n]);
        if (h % mod !== 0 || seen.has(h)) continue;
        seen.add(h);
        var arr = prints.get(h);
        if (arr) arr.push(d); else prints.set(h, [d]);
      }
      // frequenze dei termini
      var tf = new Map();
      for (j = 0; j < wc; j++) {
        var w = c.slice(sp[j] + 1, sp[j + 1]);
        if (w.length < 4 || STOP[w] || /^\d+$/.test(w)) continue;
        tf.set(w, (tf.get(w) || 0) + 1);
      }
      tf.forEach(function (v, w2) { df.set(w2, (df.get(w2) || 0) + 1); });
      tfs[d] = tf;
    }

    function finish() {
      // passi in comune
      var pair = new Map();
      var maxDocs = Math.max(3, Math.min(25, Math.floor(N * 0.3)));
      prints.forEach(function (arr) {
        if (arr.length < 2 || arr.length > maxDocs) return;
        for (var a = 0; a < arr.length; a++) for (var b = a + 1; b < arr.length; b++) {
          var k = arr[a] * N + arr[b];
          pair.set(k, (pair.get(k) || 0) + 1);
        }
      });
      var passLinks = [];
      pair.forEach(function (count, k) {
        if (count >= (opts.minPrints || 3)) passLinks.push({ a: Math.floor(k / N), b: k % N, words: count * mod });
      });
      // parole caratteristiche
      var maxDf = N < 8 ? N - 1 : Math.max(3, Math.floor(N * 0.25));
      var keywords = new Array(N);
      var byTerm = new Map();
      for (var d = 0; d < N; d++) {
        var list = [];
        tfs[d].forEach(function (tf, w) {
          var f = df.get(w);
          if (f < 2 || f > maxDf) return;
          list.push({ t: w, w: (1 + Math.log(tf)) * Math.log(N / f) });
        });
        list.sort(function (x, y) { return y.w - x.w; });
        keywords[d] = list.slice(0, nKeys);
        keywords[d].forEach(function (kw) { var arr = byTerm.get(kw.t); if (arr) arr.push(d); else byTerm.set(kw.t, [d]); });
        tfs[d] = null;
      }
      var tp = new Map();
      byTerm.forEach(function (arr, term) {
        if (arr.length < 2 || arr.length > 60) return;
        var idf = Math.log(N / df.get(term));
        for (var a = 0; a < arr.length; a++) for (var b = a + 1; b < arr.length; b++) {
          var k = arr[a] * N + arr[b];
          var e = tp.get(k);
          if (!e) { e = { s: 0, terms: [] }; tp.set(k, e); }
          e.s += idf; e.terms.push({ t: term, w: idf });
        }
      });
      // per ogni documento solo i vicini più affini
      var cand = new Array(N);
      tp.forEach(function (e, k) {
        if (e.terms.length < minShared) return;
        var a = Math.floor(k / N), b = k % N;
        (cand[a] || (cand[a] = [])).push({ o: b, e: e }); (cand[b] || (cand[b] = [])).push({ o: a, e: e });
      });
      var keep = new Map();
      for (d = 0; d < N; d++) {
        if (!cand[d]) continue;
        cand[d].sort(function (x, y) { return y.e.s - x.e.s; });
        cand[d].slice(0, topK).forEach(function (c) { var a = Math.min(d, c.o), b = Math.max(d, c.o); keep.set(a * N + b, c.e); });
      }
      var termLinks = [];
      keep.forEach(function (e, k) {
        e.terms.sort(function (x, y) { return y.w - x.w; });
        termLinks.push({ a: Math.floor(k / N), b: k % N, n: e.terms.length, score: e.s, shared: e.terms.slice(0, 6).map(function (x) { return x.t; }) });
      });
      job.result = { keywords: keywords.map(function (l) { return l.slice(0, 8).map(function (x) { return x.t; }); }), passLinks: passLinks, termLinks: termLinks };
    }

    job.step = function (budgetMs) {
      var t0 = Date.now();
      while (!job.done && Date.now() - t0 < (budgetMs || 30)) {
        if (i < N) { readDoc(i); i++; job.progress = 0.9 * i / N; }
        else { job.phase = 'legami'; finish(); job.progress = 1; job.done = true; }
      }
    };
    return job;
  }

  /* Famiglie di nodi per propagazione di etichette: ogni nodo adotta l'etichetta prevalente tra i vicini.
     links: [{ s, t, w }] con indici di nodo. Restituisce un'etichetta (0, 1, 2…) per nodo, le famiglie più grandi per prime. */
  function communities(count, links, rounds) {
    var adj = new Array(count);
    links.forEach(function (l) {
      if (l.s === l.t) return;
      (adj[l.s] || (adj[l.s] = [])).push([l.t, l.w || 1]); (adj[l.t] || (adj[l.t] = [])).push([l.s, l.w || 1]);
    });
    var label = new Array(count);
    for (var i = 0; i < count; i++) label[i] = i;
    for (var r = 0; r < (rounds || 12); r++) {
      var changed = 0;
      for (var q = 0; q < count; q++) {
        var v = (r % 2) ? count - 1 - q : q;
        if (!adj[v]) continue;
        var sum = {}, best = label[v], bestW = -1;
        for (var a = 0; a < adj[v].length; a++) { var lb = label[adj[v][a][0]]; sum[lb] = (sum[lb] || 0) + adj[v][a][1]; }
        for (var key in sum) { var w = sum[key], kk = Number(key); if (w > bestW || (w === bestW && kk < best)) { bestW = w; best = kk; } }
        if (best !== label[v]) { label[v] = best; changed++; }
      }
      if (!changed) break;
    }
    var size = {};
    label.forEach(function (l) { size[l] = (size[l] || 0) + 1; });
    var order = Object.keys(size).map(Number).sort(function (a, b) { return size[b] - size[a] || a - b; });
    var rank = {};
    order.forEach(function (l, idx) { rank[l] = idx; });
    return label.map(function (l) { return rank[l]; });
  }

  var api = { normalize: normalize, parseQuery: parseQuery, searchDoc: searchDoc, snippet: snippet, pickSnippets: pickSnippets, search: search, canon: canon, wordSpan: wordSpan, buildShingleIndex: buildShingleIndex, repeatScanner: repeatScanner, related: related, chunks: chunks, passages: passages, extractQuotes: extractQuotes, verifyQuotes: verifyQuotes, graphJob: graphJob, communities: communities, hash: function (str) { return hashRange(str, 0, str.length); } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SociusCore = api;
})(typeof self !== 'undefined' ? self : this);
