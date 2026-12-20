/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — coerenza di un manoscritto lungo: citazioni e passi ripetuti tra i capitoli, termini definiti più volte,
   affermazioni forti da confrontare. Non tocca la pagina: gira anche in Node.
   chapters: [{ name, text }] nell'ordine del libro. */
(function (root) {
  'use strict';
  var Core = (typeof module !== 'undefined' && module.exports) ? require('./core.js') : root.SociusCore;

  function tokens(text) {
    var out = [], re = /[A-Za-zÀ-ÖØ-öø-ÿ0-9]+/g, m;
    while ((m = re.exec(text)) !== null) out.push({ w: Core.normalize(m[0]), pos: m.index, end: m.index + m[0].length });
    return out;
  }
  function sentences(text) {
    var out = [], re = /[^.!?…\n]+(?:[.!?…]+["»”)]*|\n|$)/g, m;
    while ((m = re.exec(text)) !== null) { var t = m[0].trim(); if (t.length > 1) out.push({ pos: m.index + m[0].indexOf(t.charAt(0)), len: t.length, text: t }); if (m.index === re.lastIndex) re.lastIndex++; }
    return out;
  }

  /* La stessa citazione tra virgolette in più punti del manoscritto. */
  function repeatedQuotes(chapters, minWords) {
    var by = {};
    chapters.forEach(function (c, ci) {
      Core.extractQuotes(c.text, minWords || 6).forEach(function (q) {
        var k = Core.canon(q.text);
        (by[k] = by[k] || { text: q.text, where: [] }).where.push({ ch: ci, pos: q.pos, len: q.len });
      });
    });
    return Object.keys(by).map(function (k) { return by[k]; }).filter(function (g) { return g.where.length > 1; })
      .sort(function (a, b) { return b.where.length - a.where.length || b.text.length - a.text.length; });
  }

  /* Passi propri che tornano uguali in due capitoli (o due volte nello stesso): almeno minWords parole di seguito. */
  function repeatedPassages(chapters, minWords, quoted) {
    minWords = minWords || 12;
    var N = 8, toks = chapters.map(function (c) { return tokens(c.text); }), index = new Map(), out = [];
    function gram(t, i) { var s = ''; for (var k = 0; k < N; k++) s += t[i + k].w + ' '; return s; }
    var inQuote = function (ci, a, b) { return (quoted || []).some(function (g) { return g.where.some(function (w) { return w.ch === ci && Math.min(b, w.pos + w.len) - Math.max(a, w.pos) >= 0.7 * (b - a); }); }); };   // è la citazione ripetuta, già contata
    toks.forEach(function (t, ci) {
      var i = 0, added = 0;
      while (i + N <= t.length) {
        var g = gram(t, i), hit = index.get(g);
        if (hit && !(hit.ch === ci && hit.i + N > i)) {
          var u = toks[hit.ch], n = N;
          while (i + n < t.length && hit.i + n < u.length && t[i + n].w === u[hit.i + n].w && !(hit.ch === ci && hit.i + n >= i)) n++;
          if (n >= minWords) {
            var a = { ch: hit.ch, pos: u[hit.i].pos, len: u[hit.i + n - 1].end - u[hit.i].pos }, b = { ch: ci, pos: t[i].pos, len: t[i + n - 1].end - t[i].pos };
            if (!inQuote(ci, b.pos, b.pos + b.len)) out.push({ a: a, b: b, words: n, text: chapters[ci].text.substr(b.pos, b.len) });
            for (; added < i; added++) if (added + N <= t.length && !index.has(gram(t, added))) index.set(gram(t, added), { ch: ci, i: added });
            i += n; continue;
          }
        }
        i++;
        for (; added < i; added++) if (!index.has(gram(t, added))) index.set(gram(t, added), { ch: ci, i: added });
      }
    });
    // lo stesso passo in tre capitoli è una voce sola, con tutti i suoi luoghi
    var by = {}, groups = [];
    out.forEach(function (x) {
      var k = tokens(x.text).map(function (t) { return t.w; }).join(' '), g = by[k];
      if (!g) { g = by[k] = { text: x.text, words: x.words, where: [], a: x.a, b: x.b }; groups.push(g); }
      [x.a, x.b].forEach(function (w) { if (!g.where.some(function (o) { return o.ch === w.ch && o.pos === w.pos; })) g.where.push(w); });
    });
    return groups.sort(function (x, y) { return y.words - x.words; });
  }

  /* Le frasi in cui un termine viene definito: «per X intendo…», «chiamo X…», «X, cioè…», «il termine X indica…». */
  var DEF = [
    /\b(?:per|con)\s+[«"“]?([A-Za-zÀ-ÿ][^«»"“”,.;:()\n]{2,44}?)[»"”]?\s+(?:si\s+)?(?:intendo|intendiamo|intenderò|intenderemo|intende|intendono|si\s+intenda)\b/i,
    /\b(?:chiamo|chiamiamo|chiamerò|chiameremo|definisco|definiamo|definirò|si\s+definisce|si\s+dice)\s+[«"“]([^«»"“”\n]{3,44})[»"”]/i,
    /[«"“]([^«»"“”\n]{3,44})[»"”]\s*,?\s*(?:cioè|ossia|ovvero|vale\s+a\s+dire)\b/i,
    /\b(?:il\s+termine|la\s+parola|la\s+nozione\s+di|il\s+concetto\s+di|l['’]espressione)\s+[«"“]?([A-Za-zÀ-ÿ][^«»"“”,.;:()\n]{2,44}?)[»"”]?\s+(?:indica|designa|significa|denota|va\s+inteso|va\s+intesa|è\s+da\s+intendere)\b/i,
    /\b(?:by|with)\s+["“]?([A-Za-z][^"“”,.;:()\n]{2,44}?)["”]?\s+I\s+mean\b/i
  ];
  function definitions(chapters) {
    var by = {};
    chapters.forEach(function (c, ci) {
      sentences(c.text).forEach(function (s) {
        if (s.len > 600) return;
        for (var k = 0; k < DEF.length; k++) {
          var m = DEF[k].exec(s.text);
          if (!m) continue;
          var term = m[1].replace(/^(?:il|lo|la|i|gli|le|un|una|uno|l['’]|the|a|an)\s*/i, '').trim();
          var key = Core.normalize(term).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
          if (key.length < 3 || key.split(' ').length > 5) continue;
          (by[key] = by[key] || { term: term, defs: [] }).defs.push({ ch: ci, pos: s.pos, len: s.len, text: s.text });
          break;
        }
      });
    });
    return Object.keys(by).map(function (k) { return by[k]; }).filter(function (g) { return g.defs.length > 1; }).sort(function (a, b) { return b.defs.length - a.defs.length; });
  }

  /* Le affermazioni forti di ogni capitolo: quelle che un revisore confronterebbe tra loro. */
  var MARK = /\b(sostengo|sosteniamo|la\s+(?:mia\s+)?tesi|ritengo|riteniamo|affermo|dunque|pertanto|ne\s+segue|ne\s+consegue|in\s+conclusione|in\s+definitiva|non\s+è\s+(?:mai|vero|possibile)|è\s+(?:sempre|necessario|impossibile)|bisogna|occorre|deve|devono|non\s+può|non\s+possono|mai|sempre|nessun[oa]?|soltanto|l['’]unic[oa]|therefore|I\s+argue|must|never|always)\b/gi;
  function claims(chapters, perChapter) {
    perChapter = perChapter || 10;
    var out = [];
    chapters.forEach(function (c, ci) {
      var cand = [];
      sentences(c.text).forEach(function (s) {
        if (s.len < 50 || s.len > 420 || /^[«"“]/.test(s.text) || /\?\s*$/.test(s.text)) return;
        var n = (s.text.match(MARK) || []).length;
        if (n) cand.push({ ch: ci, pos: s.pos, len: s.len, text: s.text, score: n + (s.len < 220 ? 0.5 : 0) });
      });
      cand.sort(function (a, b) { return b.score - a.score; }).slice(0, perChapter).sort(function (a, b) { return a.pos - b.pos; }).forEach(function (x) { out.push(x); });
    });
    out.forEach(function (x, i) { x.id = i + 1; });
    return out;
  }
  /* La risposta del modello: righe «n1 | n2 | motivo». */
  function parsePairs(answer, max) {
    var out = [], seen = {};
    String(answer || '').split('\n').forEach(function (line) {
      var m = /^\W*(\d+)\s*\|\s*(\d+)\s*\|\s*(.+)$/.exec(line.trim());
      if (!m) return;
      var a = Number(m[1]), b = Number(m[2]);
      if (a === b || a < 1 || b < 1 || a > max || b > max || seen[Math.min(a, b) + '-' + Math.max(a, b)]) return;
      seen[Math.min(a, b) + '-' + Math.max(a, b)] = true;
      out.push({ a: a, b: b, why: m[3].trim() });
    });
    return out;
  }
  /* Righe «n | coerente oppure diverso | motivo» sui termini. */
  function parseTerms(answer, max) {
    var out = {};
    String(answer || '').split('\n').forEach(function (line) {
      var m = /^\W*(\d+)\s*\|\s*([^|]+)\|\s*(.+)$/.exec(line.trim());
      if (!m) return;
      var n = Number(m[1]); if (n < 1 || n > max) return;
      out[n] = { same: /coerent|stesso|uguale|same/i.test(m[2]) && !/non\s+coerent|divers/i.test(m[2]), why: m[3].trim() };
    });
    return out;
  }

  var api = { sentences: sentences, repeatedQuotes: repeatedQuotes, repeatedPassages: repeatedPassages, definitions: definitions, claims: claims, parsePairs: parsePairs, parseTerms: parseTerms };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SociusCoerenza = api;
})(typeof self !== 'undefined' ? self : this);
