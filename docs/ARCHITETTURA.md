# Architettura di Socius

Documento tecnico: come è fatta l'app, dove tiene i dati, come si prova e come si pubblica. Per l'uso, vedi il [manuale](MANUALE.md).

## Impianto

Socius è una PWA statica: HTML, CSS e JavaScript senza passaggi di compilazione, senza framework e senza server proprio. È pubblicata con GitHub Pages dal ramo `main`.

Tre scelte reggono il resto:

- **Locale per impostazione.** I file dell'utente sono letti con la File System Access API e non lasciano il computer. Per questo servono Edge o Chrome.
- **Nucleo separato dall'interfaccia.** `core.js` non tocca il DOM né il browser: gira anche in Node, dove è provato. Può essere riusato in un'eventuale app desktop.
- **Markdown come fonte di verità.** Tutto ciò che l'app produce è una nota nella cartella `Socius/` del vault di Obsidian. L'archivio del browser contiene solo ciò che si può ricostruire, più chiavi e preferenze.

## File

| File | Compito |
| --- | --- |
| `index.html`, `style.css` | Struttura e aspetto di tutte le schede |
| `core.js` | Nucleo: normalizzazione, ricerca, ripetizioni, testi affini, passi, citazioni |
| `app.js` | Archivio, fonti, indice, Memoria dell'opera, lettore; espone `window.Socius` |
| `lavoro.js`, `lavoro-worker.js` | Fili di lavoro: lettura dei .docx in parallelo; ripetizioni, citazioni e legami del grafo fuori dalla pagina |
| `modelli.js`, `modelli-worker.js` | Modelli locali con Transformers.js: incorporamenti e riconoscimento vocale, su WebGPU o sul processore; ricognizione dell'hardware |
| `senso.js` | Ricerca per significato: passi, vettori, ricerca, fusione con i passi trovati per parole |
| `dettatura.js` | Dettatura: microfono accanto al campo, motore del browser e motore locale |
| `oggi.js` | Pagina d'apertura e primo avvio guidato |
| `progetti.js` | Progetti: testi in ordine, materiali, mappe, opere; stato sulla pagina Oggi; controllo di coerenza |
| `coerenza-core.js` | Nucleo del controllo di coerenza: citazioni e passi ripetuti, definizioni, affermazioni da confrontare (senza pagina, provato in Node) |
| `copia.js` | Copia di sicurezza e ripristino dell'archivio del browser |
| `selezione.js` | Azioni sul testo scelto |
| `model.js` | Modello linguistico: `SociusModel.chat()` e scheda Impostazioni |
| `vault.js` | Accesso in scrittura a `Socius/` nel vault; intestazioni delle note |
| `zibaldone.js` | Zibaldone |
| `contraddittore.js` | Contraddittore |
| `schedario.js` | Zotero e verifica delle citazioni |
| `citare.js` | La nota a piè di pagina di una citazione, composta da Zotero o da Socius; appunti e documento Word |
| `mappe-core.js` | Nucleo delle mappe: albero, operazioni, quattro disposizioni, JSON Canvas, scaletta, Word |
| `mappe-formati.js` | Formati: scaletta di testo e Markdown, OPML, FreeMind, Xmind; mappa dalla struttura di un testo; bozza Word con note a piè di pagina |
| `mappe.js` | Sezione Mappe: dove stanno i file, disegno, comandi sul nodo, menu, tastiera, scaletta gemella, fonti, margine vivo, il socio |
| `mappe-testi.js` | La forma dei testi: pagine di un PDF (colonne, note, testatine, titoli), blocchi e stili di un Word; piano di ritorno dalla mappa al testo |
| `mappe-ritorno.js` | «Al testo»: confronto tra mappa e testo, copia riordinata; titoli dagli stili di Word per «Dal testo» |
| `mappe-piu.js` | Importare, esportare (PNG, SVG, PDF e i formati di testo), presentare, dal testo alla mappa, dettare |
| `officina.js` | Officina |
| `cruscotto.js` | Cruscotto |
| `guida.js` | Manuale dentro l'app, letto da `docs/MANUALE.md`: un capitolo per ogni titolo di secondo livello, indice, ricerca, figure ingrandibili, aiuto contestuale (`Socius.help(vista)`, F1); finestra delle informazioni |
| `shell.js` | Cornice: tema, ricerca rapida, larghezza del margine, scorciatoie |
| `grafo-dati.js` | Nella finestra principale: compone nodi e legami di ogni vista del grafo, apre i testi e spiega i legami su richiesta |
| `grafo.html`, `grafo.js`, `grafo.css` | La finestra del grafo: disegno, disposizioni, selezione |
| `sw.js`, `manifest.webmanifest`, `icons/` | Installazione, aggiornamento, icone |
| `verifiche.html` | Verifiche tecniche dell'ambiente |
| `vendor/grafo/` | 3d-force-graph e force-graph, caricati solo dalla finestra del grafo |
| `vendor/pdf/` | PDF.js, caricato solo quando si legge un PDF per farne una mappa |
| `vendor/modelli/` | Transformers.js e ONNX Runtime Web (27 MB di WebAssembly), caricati solo dal filo dei modelli |
| `vendor/` | mammoth.js, per leggere i .docx; in `vendor/fonts/` i caratteri EB Garamond e Alegreya Sans, serviti dall'app senza chiamate esterne |
| `test/core.test.js` | Prove del nucleo |
| `docs/` | Manuale e questo documento; in `docs/img/` le schermate del manuale, prodotte con un corpus dimostrativo inventato |

L'ordine di caricamento degli script in `index.html` conta: `core.js`, `lavoro.js`, `modelli.js`, `app.js`, `senso.js`, `dettatura.js`, `model.js`, `vault.js`, poi le schede.

## Interfaccia

La finestra è divisa in tre: indice delle sezioni, sezione di lavoro, margine. L'idea è la pagina glossata: il lavoro al centro, il testo richiamato a margine.

- Le sezioni sono elementi `section.view`. `Socius.layout` dice quali sono in vista: `a`, ed eventualmente `b` affiancata, con `focus` su quella in uso. `showView(nome, riquadro)` accetta `'a'`, `'b'` o `'other'`; `setLayout(a, b, rapporto)` e `closeSplit()` fanno il resto; `Socius.onLayout` avvisa dei cambi. Ogni modulo registra in `Socius.onShow` ciò che va fatto all'apertura.
- `Socius.readerSelection()` restituisce il brano scelto in un testo aperto, con documento e posizione: lo usano le azioni sulla selezione.
- `Socius.openReader(doc, termini, posizione, intervalli)` apre un documento nel margine senza cambiare sezione. Un pannello di lettura è un oggetto creato da `makePanel()`; quello agganciato porta gli identificatori storici (`reader`, `rtitle`, `rbody`…), quelli sganciati no, così possono coesistere.
- Le schede libere sono elementi `div.float` in `#floats`, trascinabili con gli eventi del puntatore e ridimensionabili con la proprietà CSS `resize`.
- Colori e caratteri sono variabili CSS in testa a `style.css`; il tema scuro ridefinisce le stesse variabili. La preferenza è in `localStorage` (`socius.theme`), la larghezza del margine in `socius.dock`.

## Dati

### Archivio del browser (IndexedDB, base `socius`, versione 3)

| Store | Chiave | Contenuto |
| --- | --- | --- |
| `sources` | `id` | Le fonti: nome, tipo (`opera`, `note`, `biblioteca`, `altro`), cartella autorizzata (assente dopo un ripristino), esito dell'ultimo controllo, PDF da non riprovare (`skip`) |
| `docs` | `key` = id fonte + `/` + percorso | I documenti indicizzati: nome, estensione, data e dimensione del file, testo; per i PDF anche `pages` |
| `kv` | nome | `vault` (cartella del vault), `zotero` (copia della biblioteca), `schede` (stati manuali delle citazioni), `citazioni` (esito dell'ultima verifica di ogni manoscritto), `progetti`, `mappe-browser`, `mappe-cartella` |
| `vec` | chiave del documento | Vettori della ricerca per significato: modello, impronta del file, posizione e lunghezza di ogni passo, vettori a 8 bit |

L'indice è incrementale: a ogni aggiornamento un file viene riletto solo se data di modifica o dimensione sono cambiate; i documenti spariti dal disco vengono tolti.

### Preferenze (localStorage)

| Chiave | Contenuto |
| --- | --- |
| `socius.model` | Fornitore scelto, indirizzi, chiavi API, modello |
| `socius.zotero` | Chiave API di Zotero |
| `socius.theme`, `socius.dock` | Tema scelto e larghezza del margine |
| `socius.senso`, `socius.qmode` | Ricerca per significato: attiva o no, modello, dispositivo; modo di ricerca scelto |
| `socius.dettatura` | Motore, lingua, modello vocale, punteggiatura a voce |
| `socius.disposizioni`, `socius.avvio` | Coppie di sezioni salvate; riquadro «Per cominciare» nascosto |

### Note nel vault

Tutte hanno un'intestazione di righe `chiave: valore` tra due righe di tre trattini. Le righe non riconosciute sono conservate quando l'app riscrive la nota.

`Socius/zibaldone/AAAA-MM-GG HHMM titolo.md`

```
---
data: 2026-12-19T22:06
origine: socius
---

Testo della riflessione.

## Indice: che cosa si rilegge

`indexSource()` lavora in due tempi. Nel primo percorre la cartella e di ogni file chiede soltanto data e dimensione (`getFile()` non legge il contenuto), a gruppi di ventiquattro: chi coincide con l'indice resta com'è. Nel secondo legge i soli file nuovi o cambiati, prima i testi e poi i PDF, uno alla volta, salvando ciascuno appena letto. I PDF senza testo o illeggibili finiscono in `src.skip` con data e dimensione, così non si riprovano a ogni avvio. Se nessun file è cambiato, `reindexAll()` non richiama gli ascoltatori di `onIndex` (ricerca per significato, grafo, pagina Oggi). Il controllo riparte quando la finestra torna visibile dopo quindici minuti.

I PDF si leggono con PDF.js (`Socius.pdfRead`) e `pdfLayout()`; le note a piè di pagina sono accodate al testo dopo «— Note —». Ogni documento PDF porta `pages: [{ n, pos, label }]`: dove comincia ogni pagina nel testo e, se riconosciuto, il numero stampato. `Socius.pageAt(doc, pos)` dà la pagina di una posizione.

Una fonte arrivata da una copia di sicurezza non ha `handle`: il suo permesso vale `missing` e la sezione Fonti offre «Ricollega la cartella», che conserva l'identificativo e quindi i documenti già in indice.

## Progetti e coerenza

`kv.progetti` è un elenco di `{ id, name, kind, due, goal, texts, extra, maps, works, coh }`: `texts` ed `extra` sono chiavi di documenti dell'indice, `maps` nomi di file, `works` chiavi di Zotero, `coh` il riassunto dell'ultimo controllo. Un progetto non possiede nulla: se un testo esce dall'indice resta la chiave, segnalata come mancante.

Il controllo di coerenza (`coerenza-core.js`) lavora su `[{ name, text }]`: `repeatedQuotes` raggruppa le citazioni per forma canonica; `repeatedPassages` cerca sequenze di otto parole già viste e le allunga, scartando quelle che coincidono con una citazione ripetuta; `definitions` applica alcuni schemi di frase e raggruppa per termine; `claims` sceglie per ogni capitolo le frasi con più marcatori assertivi. Al modello vanno soltanto le frasi scelte da `claims` e quelle di `definitions`, numerate; la risposta è letta da `parsePairs` e `parseTerms`, che scartano numeri fuori elenco.

## Nota per Word

`citare.js` rappresenta una nota come sequenza di tratti `{ t, i }` (testo, corsivo). Per uno stile di Zotero chiede `items/<chiave>?include=citation&style=<stile>` e converte l'HTML in tratti; altrimenti `localNote()` la compone dai dati dell'opera. `withPage()` aggiunge la pagina (dentro la parentesi per gli stili autore-anno). L'opera di un PDF indicizzato si ricava dal nome della cartella dell'allegato (`lib.attach`) o, in mancanza, dal nome del file.

Gli appunti si scrivono con l'evento `copy` e `setData`, perché `navigator.clipboard.write` ripulisce l'HTML e toglie gli attributi `mso-` con cui Word riconosce una nota. Il documento scaricato usa `docxDraft(null, raw)`, lo stesso generatore della bozza delle mappe.

## Copia di sicurezza

`copia.js` raccoglie le chiavi `socius.*` di `localStorage` (senza le chiavi API, salvo richiesta), i valori di `kv` che non sono maniglie di cartella, le fonti senza `handle` e, a scelta, i documenti dell'indice; il tutto è JSON compresso con gzip. Il ripristino scrive `localStorage` e `kv`, aggiunge le fonti che qui non esistono con i loro documenti, e ricarica. I vettori della ricerca per significato non sono compresi.

## Collegamenti

- [[Nome di una nota]]
- Opera: «Nome del documento» (fonte · percorso)
```

`Socius/pezzi/titolo.md`

```
---
tipo: pezzo
titolo: "Titolo: con due punti"
creato: 2026-12-19
idea: fatto
op-ed: in corso
substack: da fare
podcast: da fare
podcast-en: non previsto
linkedin: da fare
scadenza: 2026-12-24
---
```

`Socius/scadenze/AAAA-MM-GG titolo.md`

```
---
tipo: prefazione
titolo: Prefazione al volume
scadenza: 2027-01-08
progetto: Prefazioni
stato: aperta
---
```

## Nucleo

Tutte le funzioni lavorano su una forma normalizzata del testo: minuscole, senza accenti, con la stessa lunghezza dell'originale, così che ogni posizione trovata valga anche nel testo vero.

| Funzione | Che cosa fa |
| --- | --- |
| `normalize`, `canon` | Forma normalizzata; forma canonica di sole parole separate da uno spazio |
| `parseQuery`, `search`, `snippet` | Ricerca per parole e frasi esatte, con passi d'esempio |
| `buildShingleIndex`, `repeatScanner` | Indice delle sequenze di parole del corpus e ricerca dei tratti coincidenti |
| `related` | Documenti affini a un testo breve, per termini rari in comune |
| `chunks`, `passages` | Suddivisione in passi e scelta dei più pertinenti a una tesi |
| `extractQuotes`, `verifyQuotes` | Estrazione delle citazioni e confronto letterale con un insieme di fonti |

### Indice delle sequenze

`buildShingleIndex(docs, { n, k })` registra l'impronta di ogni gruppo di `n` parole, preso ogni `k` parole, in vettori tipizzati ordinati per secchi. Interrogando il testo nuovo a ogni parola, ogni coincidenza di almeno `n + k - 1` parole viene trovata; il tratto è poi esteso parola per parola nei due sensi.

- Controllo delle ripetizioni: `n = 5`, `k = 4`, quindi tratti da otto parole.
- Verifica delle citazioni: `n = 4`, `k = 2`, quindi tratti da cinque parole. Una citazione con una parola cambiata si spezza in due tratti, che vengono sommati.

Su un corpus di 35 MB la costruzione dell'indice più rado richiede circa due secondi; il controllo di tremila parole meno di mezzo secondo.

### Affinità

`related` e `passages` pesano ogni termine per la sua rarità nel corpus. Non c'è ricerca semantica: due testi sullo stesso tema con lessico diverso non vengono accostati.

## Mappe

Una mappa è un albero con, in più, alcuni collegamenti trasversali. `mappe-core.js` e `mappe-formati.js` non toccano la pagina e sono provati in Node (`test/mappe.test.js`, `test/formati.test.js`).

- **Nodo.** Oltre a testo e figli può portare i campi elencati in `KEYS`: `role`, `note`, `ref`, `collapsed`, `proposed`, `link` (nome del legame col genitore), `color` (0–7), `shape`, `tags` (identificativi), `marks`, `task` (`todo`/`done`), `sticker`, `image` (`{ data, w, h }`, JPEG rimpicciolito come data URL), `boundary` (`{ label }`), `summary`. La mappa porta `kind`, `layout`, `theme`, `tags` (`[{ id, name, color }]`), `cross`.
- **File.** Formato JSON Canvas 1.0. La struttura viaggia due volte: nel campo `socius` di ogni nodo (genitore, ordine e tutti i campi di `KEYS`) e negli archi, leggibili da qualunque programma. Fonte e nota stanno anche nel testo del nodo. `fromCanvas` ricostruisce l'albero anche senza i campi `socius`. Le impostazioni della mappa stanno in `socius` alla radice del file (`v: 2`).
- **Dove.** Tre archivi con la stessa interfaccia (`storeList`, `storeWrite`, `storeExists`): `Socius/mappe` nel vault, una cartella qualsiasi (maniglia in `kv` sotto `mappe-cartella`), oppure `kv` sotto `mappe-browser`. La scelta è in `localStorage` (`socius.mappe.dove`).
- **Posizione libera.** Un nodo spostato a mano porta `off: { x, y }`: lo scarto rispetto al posto che gli darebbe la disposizione, sommato lungo i rami. `layout()` lo applica dopo aver disposto (`opts.auto` lo ignora) e restituisce `box`, il rettangolo che contiene tutto, che può avere coordinate negative. Un nodo scostato ha `moved` e la sua linea si aggancia dal lato verso cui si trova (`edgeGeom`).
- **Scelta di più nodi.** `cur.multi` è l'insieme degli id scelti, oltre a `cur.sel`; `editSel()` applica una modifica a tutti, `tops()` scarta i nodi già contenuti in un altro nodo scelto.
- **Disposizione.** `layout(map, measure, { layout, root, all })` restituisce per ogni nodo `{ x, y, w, h, dir, from }`. `dir` dice da che parte arriva il ramo (`r`, `l`, `d`, `time`, `list`) e decide la forma della linea (`edgeGeom`). `root` serve alla messa a fuoco di un ramo. Le misure vengono dai nodi veri, disegnati nascosti.
- **Disegno.** Nodi in HTML, linee, riquadri e graffe in un solo SVG, il tutto dentro `#m-world` spostato e ingrandito con una trasformazione CSS. I «+» e la maniglia dei collegamenti stanno in `#m-over`, in coordinate della mappa; barretta, ricerca, miniatura e primi passi stanno sopra, in coordinate dello schermo.
- **Esportazione come disegno.** `scene()` legge dallo schermo ciò che è disegnato (riquadri, linee, e le righe di testo così come il browser le ha mandate a capo) e ne fa un elenco di segni; `paint()` lo porta su una tela per PNG e PDF, `toSvg()` lo scrive come SVG. Così l'esportazione è fedele allo schermo senza una seconda impaginazione. Il PDF è una pagina con l'immagine JPEG, scritto a mano.
- **Importazione.** I file `.xmind` sono archivi ZIP: `unzip()` li legge con `DecompressionStream`. OPML e FreeMind passano da un piccolo lettore XML.
- **PDF.** `pdfLayout(pages)` riceve per ogni pagina i frammenti di testo con posizione e corpo, e restituisce il testo in ordine di lettura: cerca una striscia vuota al centro per le due colonne, raggruppa in righe, scarta ciò che si ripete nei margini, separa le righe in corpo minore in fondo alla colonna (note), toglie i richiami, marca come titoli le righe in corpo maggiore, riunisce i capoversi.
- **Word.** `docxBlocks()` divide `word/document.xml` nei blocchi del corpo senza interpretarli (`head` + blocchi + `tail` ridà il file identico) e dà a ciascuno testo e livello di titolo, dagli stili (`docxStyles`) o dal grassetto. `alignBlocks()` ritrova ogni blocco nel testo dell'indice.
- **Ritorno al testo.** `backPlan(blocks, nodes)` assegna a ogni nodo il blocco in cui cade il suo rinvio; i blocchi senza nodo seguono quello che li precede; l'ordine nuovo è quello dei nodi sulla mappa. `reorderDocx()` ricompone il documento spostando i blocchi interi; gli altri file dell'archivio sono ricopiati tali e quali. La mappa ricorda il testo da cui nasce in `origin`.
- **Dal testo.** `fromText()` riconosce i titoli dalla forma (Markdown, numerazioni, righe brevi senza punto, maiuscole), oppure li riceve già noti (`opts.headings`), e dà a ogni nodo il tratto di testo da cui nasce; con il modello, `fromModelOutline()` legge l'elenco restituito e `locate()` ricerca ogni citazione nel testo normalizzato.
- **Margine vivo.** `findPassages()` usa `Core.passages` e, se attiva, la ricerca per significato; i risultati sono conservati per nodo e testo.
- **Lettore.** `Socius.readerActions` permette a un modulo di aggiungere un pulsante ai pannelli di lettura; le mappe lo usano per «Alla mappa», che riceve il brano scelto con la sua posizione.
- **Dettatura.** `SociusDettatura.capture(onText, onState)` dà le frasi riconosciute senza un campo di testo: le mappe ne fanno nodi.

## Grafo

Il grafo vive in una finestra separata (`grafo.html`) che non legge file né archivio: chiede tutto alla finestra principale attraverso un `BroadcastChannel` di nome `socius-grafo`.

| Messaggio | Verso | Significato |
| --- | --- | --- |
| `get` | grafo → principale | Chiede nodi e legami di una vista |
| `progress`, `data` | principale → grafo | Avanzamento del calcolo; nodi, legami, nota o errore |
| `open` | grafo → principale | Apre un documento nel margine, o porta alla sezione |
| `why`, `compare` | grafo → principale | Chiede il passo comune a due testi; li apre affiancati |
| `stale` | principale → grafo | L'indice è cambiato |

I legami tra i testi sono calcolati da `graphJob` in `core.js`, a piccoli passi per non bloccare la pagina:

- **Passi in comune.** Di ogni gruppo di cinque parole si calcola un'impronta; se ne tiene una su otto, scelta in base al valore dell'impronta e non alla posizione. Due testi con lo stesso passo producono così le stesse impronte comunque sia allineato. Tre impronte condivise bastano per un legame.
- **Termini in comune.** Per ogni testo si tengono i venticinque termini più caratteristici, pesati per frequenza e rarità; due testi sono legati se ne condividono almeno tre, e di ogni testo si tengono solo i quattro vicini più affini.

Le famiglie sono trovate per propagazione di etichette (`communities`). Il disegno è affidato a 3d-force-graph (three.js) e force-graph, che hanno la stessa interfaccia; i nomi sono elementi HTML sovrapposti, posizionati a ogni fotogramma proiettando le coordinate dei nodi, con scarto di quelli che si sovrapporrebbero. Le posizioni sono conservate in `localStorage`, una chiave per vista e per dimensione.

## Chiamate verso l'esterno

L'app non ha un server. Le uniche chiamate di rete, oltre al proprio codice, sono queste:

| Destinazione | Quando | Che cosa parte |
| --- | --- | --- |
| `api.anthropic.com` | Contraddittore o prova del modello, con fornitore Anthropic | Chiave, tesi, passi spuntati |
| Indirizzo indicato dall'utente | Come sopra, con servizio compatibile OpenAI | Chiave, tesi, passi spuntati |
| `localhost` (LM Studio) | Come sopra, con modello locale | Resta sul computer |
| `api.zotero.org` | Collegamento o aggiornamento dello Schedario | Chiave; in risposta, la biblioteca |
| `api.zotero.org` | «Nota per Word» in uno stile di Zotero | Chiave, chiave dell'opera, nome dello stile; in risposta, la citazione composta |
| `huggingface.co` | Prima attivazione della ricerca per significato o della dettatura locale | Solo la richiesta dei file del modello, che restano poi nella cache del browser |
| Servizio vocale del browser | Dettatura con il motore del browser | L'audio del microfono, verso Microsoft (Edge) o Google (Chrome) |

Le chiamate ad Anthropic partono dal browser con l'intestazione `anthropic-dangerous-direct-browser-access`. La chiave è dell'utente e resta nel suo browser.

## Calcolo: fili e scheda grafica

Tre livelli, ciascuno con il suo ripiego.

1. **Fili di lavoro** (`lavoro-worker.js`). Un filo tiene una copia dei testi («corpi» con una firma: si rimandano solo se cambiano) ed esegue ripetizioni, verifica delle citazioni e legami del grafo con le stesse funzioni di `core.js`; i risultati tornano con indici al posto degli oggetti. Fino a quattro fili leggono i .docx in parallelo. Se un filo fallisce, `SociusLavoro.disable()` e il calcolo riparte nella pagina, come prima.
2. **Modelli locali** (`modelli-worker.js`, modulo). Transformers.js con ONNX Runtime Web: WebGPU se `navigator.gpu` dà una scheda vera (quelle simulate sono scartate), altrimenti WebAssembly. Pesi: `fp16` o `fp32` su WebGPU, `q8` sul processore. GitHub Pages non manda le intestazioni di isolamento, quindi sul processore ONNX usa un solo filo. Le chiamate allo stesso modello sono in fila, una alla volta.
3. **Ricerca per significato** (`senso.js`). `Core.chunks(testo, 700, 1200)` divide in passi; il modello predefinito `multilingual-e5-small` vuole i prefissi `query:` e `passage:`; i vettori normalizzati sono ridotti a 8 bit. La ricerca è un prodotto scalare in JavaScript su tutti i passi: non serve la scheda grafica. `merge()` aggiunge ai passi lessicali solo quelli che superano di due deviazioni standard la media delle affinità.

La dettatura locale cattura il microfono a 16 kHz con un AudioWorklet, taglia a ogni pausa (soglia sull'energia) e manda il tratto a Whisper.

## Aggiornamento

`sw.js` serve prima dalla rete e, in mancanza, dalla copia locale. A ogni modifica dei file dell'app va cambiato il nome in `CACHE` e aggiornato l'elenco `SHELL`, altrimenti i file nuovi non sono disponibili senza rete.

## Prove

Le prove del nucleo si eseguono con Node, senza dipendenze:

```
node test/core.test.js
node test/mappe.test.js
node test/formati.test.js
node test/coerenza.test.js
```

Le schede sono state provate in Chrome con Playwright, usando cartelle fittizie nell'archivio privato del browser e servizi simulati per modello e Zotero. Quegli script non fanno parte del repository.

Non sono ancora provati con dati reali: cartelle OneDrive con file non scaricati, vault di grandi dimensioni, un modello vero, una biblioteca Zotero vera. Ricerca per significato e dettatura sono provate sostituendo `modelli-worker.js` con un filo simulato e, per la voce, con il microfono finto di Chrome: lo scaricamento dei pesi, WebGPU su una scheda reale e la qualità delle trascrizioni non sono verificati.

## Pubblicazione

1. Modifiche su un ramo, poi richiesta di unione verso `main`.
2. All'unione GitHub Pages pubblica il sito in un paio di minuti.
3. Le app installate si aggiornano alla prima apertura con la rete attiva.

## Estensioni previste

- Legami del grafo per significato, dai vettori già calcolati.
- Isolamento tra origini, per dare più fili ai modelli sul processore.
- Lettura dei PDF.
- Stati dello Schedario scritti nel vault.
- Fonti marcabili come riservate, da non inviare mai a un modello cloud.
