/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — service worker.
   Prima la rete, così l'app si aggiorna da sola; la copia locale serve quando si è senza connessione. */
var CACHE = 'socius-v19';
var SHELL = ['./', 'index.html', 'style.css', 'core.js', 'lavoro.js', 'lavoro-worker.js', 'modelli.js', 'modelli-worker.js', 'app.js', 'senso.js', 'dettatura.js', 'oggi.js', 'selezione.js', 'vendor/modelli/transformers.min.js', 'vendor/modelli/ort-wasm-simd-threaded.asyncify.mjs', 'model.js', 'vault.js', 'zibaldone.js', 'contraddittore.js', 'schedario.js', 'officina.js', 'mappe-core.js', 'mappe-formati.js', 'mappe-testi.js', 'mappe-ritorno.js', 'citare.js', 'coerenza-core.js', 'progetti.js', 'copia.js', 'mappe.js', 'mappe-piu.js', 'cruscotto.js', 'guida.js', 'shell.js', 'grafo-dati.js', 'grafo.html', 'grafo.js', 'grafo.css', 'vendor/grafo/force-graph.min.js', 'vendor/grafo/3d-force-graph.min.js', 'docs/MANUALE.md', 'verifiche.html', 'manifest.webmanifest', 'vendor/mammoth.browser.min.js', 'vendor/fonts/eb-garamond-latin-wght-normal.woff2', 'vendor/fonts/eb-garamond-latin-wght-italic.woff2', 'vendor/fonts/alegreya-sans-latin-400-normal.woff2', 'vendor/fonts/alegreya-sans-latin-400-italic.woff2', 'vendor/fonts/alegreya-sans-latin-500-normal.woff2', 'vendor/fonts/alegreya-sans-latin-700-normal.woff2', 'icons/icon.svg', 'icons/icon-32.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    // «no-cache»: il browser chiede sempre al server se il file è cambiato, invece di fidarsi della copia tenuta per dieci minuti
    fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (resp) {
      if (resp && resp.ok) { var copy = resp.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); }
      return resp;
    }).catch(function () {
      return caches.match(e.request, { ignoreSearch: true }).then(function (hit) { return hit || caches.match('index.html'); });
    })
  );
});
