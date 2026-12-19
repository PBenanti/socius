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

  var api = { normalize: normalize, parseQuery: parseQuery, searchDoc: searchDoc, snippet: snippet, pickSnippets: pickSnippets, search: search };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SociusCore = api;
})(typeof self !== 'undefined' ? self : this);
