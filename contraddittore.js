/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — Contraddittore: obiezioni a una tesi, fondate sui passi dei testi indicizzati.
   Due tempi: prima si scelgono i passi (tutto in locale), poi si interroga il modello.
   Al modello arrivano soltanto la tesi e i passi spuntati. */
(function () {
  'use strict';

  var S = window.Socius, Core = window.SociusCore, M = window.SociusModel;
  if (!S || !M || !document.getElementById('view-contraddittore')) return;
  var $ = function (id) { return document.getElementById(id); };
  var el = S.el;

  var found = [];     // passi proposti
  var used = [];      // passi inviati al modello, nell'ordine dei numeri [n]
  var busy = false;
  var lastResult = null;   // ultima risposta, per portarla in una mappa

  var SYSTEM = [
    'Sei il contraddittore di uno studioso di filosofia. Ricevi una sua tesi e alcuni passi numerati tratti dalla sua biblioteca e dai suoi scritti.',
    'Il tuo compito è formulare le obiezioni più forti alla tesi. Non approvare, non lodare, non riscrivere la tesi, non proporre soluzioni.',
    'Regole:',
    '- Fonda ogni obiezione sui passi forniti e cita tra parentesi quadre i numeri dei passi usati, per esempio [2] oppure [1][4].',
    '- Non attribuire ai passi ciò che non dicono e non citare opere, autori o pagine che non compaiono nei passi.',
    '- Se un\'obiezione ti sembra importante ma non ha appoggio nei passi, puoi formularla solo sotto il titolo «Senza appoggio nelle fonti», dichiarando che viene dal tuo ragionamento.',
    '- Se i passi non offrono materia per obiettare, dillo apertamente invece di forzarli.',
    'Forma: da due a quattro obiezioni numerate, ciascuna con un titolo breve e un capoverso di argomentazione; in chiusura una riga, introdotta da «Non coperto dai passi:», che dice quale aspetto della tesi i passi non toccano.',
    'Scrivi in italiano, in testo semplice, senza grassetti, asterischi o altri segni di formattazione.'
  ].join('\n');

  function out(cls, text) { var o = $('c-msg'); o.className = 'progress ' + (cls || ''); o.textContent = text || ''; }

  function fillSources() {
    var box = $('c-sources');
    var keep = {};
    Array.prototype.forEach.call(box.querySelectorAll('input'), function (cb) { keep[cb.value] = cb.checked; });
    box.textContent = '';
    S.state.sources.forEach(function (s) {
      var lab = el('label', 'chk');
      var cb = document.createElement('input');
      cb.type = 'checkbox'; cb.value = s.id;
      cb.checked = (s.id in keep) ? keep[s.id] : true;
      lab.appendChild(cb);
      lab.appendChild(document.createTextNode(' ' + s.label));
      box.appendChild(lab);
    });
    var cfg = M.load();
    $('c-model').textContent = M.describe(cfg);
    $('c-cloud').hidden = !M.isCloud(cfg);
  }

  function chosenDocs() {
    var ids = {};
    Array.prototype.forEach.call($('c-sources').querySelectorAll('input:checked'), function (cb) { ids[cb.value] = 1; });
    return S.state.docs.filter(function (d) { return ids[d.sourceId] && d.path.indexOf('Socius/inbox/') === -1; });
  }

  function openPassage(p) {
    S.openReader(p.doc, [], p.pos, [{ pos: p.pos, len: p.len }]);
  }

  function passageCard(p, n, withCheck) {
    var card = el('div', 'card passage');
    var head = el('div', 'src-head');
    var left = el('label', 'chk');
    if (withCheck) {
      var cb = document.createElement('input');
      cb.type = 'checkbox'; cb.checked = true; cb.dataset.i = n - 1;
      left.appendChild(cb);
    }
    left.appendChild(el('span', 'pnum', '[' + n + ']'));
    var src = S.sourceById(p.doc.sourceId);
    if (src) left.appendChild(el('span', 'pill', src.label));
    left.appendChild(document.createTextNode(p.doc.name));
    head.appendChild(left);
    var b = el('button', 'ghost small', 'Apri nel testo');
    b.onclick = function () { openPassage(p); };
    head.appendChild(b);
    card.appendChild(head);
    card.appendChild(el('div', 'note-body', p.text.length > 600 ? p.text.slice(0, 600) + '…' : p.text));
    if (p.shared && p.shared.length) card.appendChild(el('div', 'meta', 'In comune con la tesi: ' + p.shared.join(', ')));
    else if (p.senso) card.appendChild(el('div', 'meta', 'Vicino alla tesi per significato.'));
    return card;
  }

  function findPassages() {
    var thesis = $('c-text').value.trim();
    $('c-answer').hidden = true;
    var box = $('c-passages');
    box.textContent = '';
    $('c-go').hidden = true;
    if (!thesis) { out('warnt', 'Scrivi prima la tesi o il paragrafo da mettere alla prova.'); return; }
    var docs = chosenDocs();
    if (!docs.length) { out('warnt', S.state.docs.length ? 'Scegli almeno una fonte.' : 'Nessun testo indicizzato: aggiungi prima le fonti.'); return; }
    out('', 'Ricerca dei passi…');
    setTimeout(async function () {
      try { found = Core.passages(thesis, docs, { max: 10, perDoc: 3 }); }
      catch (e) { out('ko', 'Ricerca non riuscita: ' + S.errText(e)); return; }
      var Senso = window.SociusSenso, bySense = false;
      if (Senso && Senso.usable) { found = await Senso.merge(found, thesis, { docs: docs, max: 8, perDoc: 2, total: 14 }); bySense = found.some(function (p) { return p.senso; }); }
      if ($('c-text').value.trim() !== thesis) return;
      if (!found.length) {
        out('warnt', 'Nessun passo delle fonti scelte ha abbastanza termini in comune con la tesi. Puoi procedere comunque: le obiezioni saranno dichiarate senza appoggio nelle fonti.');
      } else {
        out('', (bySense ? 'Scelti per termini in comune e, dove indicato, per vicinanza di significato.' : 'Scelti per termini in comune, non per significato.') + ' Togli la spunta ai passi non pertinenti: al modello vanno solo la tesi e i passi spuntati.');
        found.forEach(function (p, i) { box.appendChild(passageCard(p, i + 1, true)); });
      }
      $('c-go').hidden = false;
    }, 20);
  }

  /* Trasforma i rinvii [n] della risposta in collegamenti al passo. */
  function renderAnswer(text) {
    var box = $('c-answer-body');
    box.textContent = '';
    text.split(/\n/).forEach(function (line) {
      var p = el('p');
      var re = /\[(\d+)\]/g, last = 0, m;
      while ((m = re.exec(line)) !== null) {
        var n = Number(m[1]);
        if (m.index > last) p.appendChild(document.createTextNode(line.slice(last, m.index)));
        if (used[n - 1]) {
          var a = el('button', 'ref', '[' + n + ']');
          a.title = used[n - 1].doc.name;
          (function (psg) { a.onclick = function () { openPassage(psg); }; })(used[n - 1]);
          p.appendChild(a);
        } else {
          p.appendChild(el('span', 'ko', '[' + n + ' — rinvio inesistente]'));
        }
        last = m.index + m[0].length;
      }
      if (last < line.length) p.appendChild(document.createTextNode(line.slice(last)));
      if (line.trim()) box.appendChild(p);
    });
  }

  async function ask() {
    if (busy) return;
    var thesis = $('c-text').value.trim();
    if (!thesis) return;
    var cfg = M.load();
    if (!cfg[cfg.provider].model) { out('ko', 'Nessun modello scelto: apri la sezione «Modello», carica i modelli e scegline uno.'); return; }
    used = [];
    Array.prototype.forEach.call($('c-passages').querySelectorAll('input[type=checkbox]:checked'), function (cb) { used.push(found[Number(cb.dataset.i)]); });

    var parts = ['TESI\n' + thesis, ''];
    if (used.length) {
      parts.push('PASSI');
      used.forEach(function (p, i) { parts.push('[' + (i + 1) + '] ' + p.doc.name + '\n' + p.text.replace(/\s+/g, ' ').trim() + '\n'); });
    } else {
      parts.push('PASSI\nNessun passo disponibile.');
    }

    busy = true;
    $('c-go').disabled = true;
    out('', 'Il modello sta formulando le obiezioni…');
    var t0 = performance.now();
    try {
      var answer = await M.chat(cfg, { system: SYSTEM, messages: [{ role: 'user', content: parts.join('\n') }], maxTokens: 1800 });
      if (!answer.trim()) throw new Error('risposta vuota');
      renderAnswer(answer.trim());
      var list = $('c-used');
      list.textContent = '';
      used.forEach(function (p, i) { list.appendChild(passageCard(p, i + 1, false)); });
      $('c-used-title').hidden = !used.length;
      $('c-answer').hidden = false;
      $('c-answer').dataset.text = answer.trim();
      lastResult = { thesis: thesis, answer: answer.trim(), used: used.slice() };
      $('c-passages').textContent = '';
      $('c-go').hidden = true;
      out('', M.describe(cfg) + ' — ' + ((performance.now() - t0) / 1000).toFixed(1) + ' s. Le obiezioni vanno verificate sui passi: premi un rinvio per aprirlo.');
      $('c-answer').scrollIntoView({ block: 'nearest' });
    } catch (e) {
      out('ko', 'Non riuscito: ' + M.explain(e, cfg.provider));
    } finally {
      busy = false;
      $('c-go').disabled = false;
    }
  }

  $('c-find').onclick = findPassages;
  $('c-go').onclick = ask;
  $('c-copy').onclick = async function () {
    try { await navigator.clipboard.writeText($('c-answer').dataset.text || ''); out('ok', 'Obiezioni copiate.'); }
    catch (e) { out('ko', 'Copia non riuscita.'); }
  };
  $('c-map').onclick = function () { if (lastResult && window.SociusMappeUI) window.SociusMappeUI.fromContraddittore(lastResult); };
  S.onShow.contraddittore = fillSources;
})();
