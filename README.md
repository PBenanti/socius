<p align="center"><img src="icons/icon-192.png" width="96" height="96" alt="Icona di Socius"></p>

# Socius

Compagno di lavoro per chi fa ricerca e scrive. Conosce i testi che gli indichi, li ritrova, li collega, ne verifica le citazioni e li mette alla prova. Non scrive al posto dell'autore.

Il nome viene dal latino: il *socius* è il compagno, e nella tradizione francescana il frate che ne accompagna un altro nel cammino e nel lavoro.

Socius è una web app installabile che gira nel browser, sul computer di chi la usa. I file restano dove sono.

**App:** https://pbenanti.github.io/socius/

## Funzioni

| Sezione | Che cosa fa |
| --- | --- |
| **Oggi** | La pagina d'apertura: stato dei progetti, scadenze vicine, pezzi in lavorazione, note in attesa, da dove riprendere |
| **Progetti** | Un libro, un saggio, un corso: testi in ordine, materiali, mappe, opere di Zotero; controllo di coerenza del manoscritto (citazioni e passi ripetuti, termini definiti più volte, affermazioni in tensione) |
| **Memoria dell'opera** | Ricerca nei propri testi per parole, per frasi esatte e per significato, distribuzione delle occorrenze per anno, controllo delle ripetizioni in un testo nuovo |
| **Zibaldone** | Riflessioni salvate come note nel vault di Obsidian, con collegamenti proposti e confermati |
| **Contraddittore** | Obiezioni a una tesi, fondate sui passi dei testi indicizzati e con rinvio a ciascun passo |
| **Schedario** | Biblioteca di Zotero, verifica letterale delle citazioni di un manoscritto anche sui PDF, nota a piè di pagina pronta per Word nello stile scelto |
| **Mappe** | Mappe mentali complete: comandi sul nodo e da tastiera, scaletta gemella, quattro disposizioni, etichette, segni, forme, sticker, riquadri, riepiloghi; importazione da Xmind, FreeMind e OPML; esportazione in immagine, PDF, SVG, Markdown, Word. Nodi a posizione libera, scelta di più nodi. In più i nodi si ancorano ai passi dei propri testi: margine vivo, mappa da un testo (Word con stili, PDF a colonne), bozza con le fonti in nota, ritorno dalla mappa al testo con la copia del Word riordinata. Si usano anche da sole, senza vault |
| **Officina** | Stato di ogni pezzo lungo la filiera: idea, op-ed, Substack, podcast, LinkedIn |
| **Cruscotto** | Tutte le scadenze in una vista |
| **Grafo** | In una seconda finestra, i legami tra testi, riflessioni, opere e pezzi: in tre o due dimensioni, con più disposizioni |
| **Dettatura** | Un microfono accanto a ogni campo, in più lingue: sul computer con Whisper, oppure con il riconoscimento del browser |

Due sezioni si possono affiancare, e sul testo scelto compaiono ovunque le stesse azioni. I calcoli pesanti girano in fili separati; i modelli locali usano la scheda grafica con WebGPU, dove c'è.

## Per cominciare

Servono un PC con Windows e il browser Edge o Chrome.

1. Apri https://pbenanti.github.io/socius/
2. Dal menu del browser scegli la voce che installa il sito come app.
3. Nella sezione **Fonti** aggiungi le cartelle con i tuoi testi (.docx, .md, .txt, .pdf).
4. Nella sezione **Memoria dell'opera** cerca un tema.

Il resto è nel [manuale](docs/MANUALE.md), disponibile anche dentro l'app alla sezione **Guida**.

## Riservatezza

- I file sono letti sul computer e non vengono caricati da nessuna parte.
- L'indice dei testi, le chiavi API e la copia della biblioteca di Zotero stanno nell'archivio del browser.
- La ricerca, il controllo delle ripetizioni e la verifica delle citazioni avvengono sul computer.
- Con un modello cloud, il Contraddittore invia al fornitore la tesi e i soli passi scelti dall'utente. Con un modello locale non esce nulla.
- L'app non ha un server proprio e non raccoglie statistiche.

Socius scrive soltanto nella cartella `Socius/` del vault di Obsidian. Le cartelle indicate come fonti non vengono mai modificate.

## Documentazione

- [Manuale](docs/MANUALE.md): uso di ogni sezione, problemi frequenti, limiti noti.
- [Architettura](docs/ARCHITETTURA.md): moduli, dati, algoritmi, prove, pubblicazione.

## Stato

Versione 0.17.1. Tutte le funzioni previste sono presenti in prima versione. Sono provate con dati fittizi e servizi simulati; la ricerca per significato e la dettatura sono provate con modelli simulati, non ancora con quelli veri né su una scheda grafica reale. Il collaudo su cartelle, modelli e biblioteca reali è in corso.

## Sviluppo

Nessuna compilazione e nessuna dipendenza da installare: i file si modificano e si servono così come sono.

```
node test/core.test.js        # prove del nucleo
python -m http.server 8000    # app in locale su http://localhost:8000
```

## Licenza

Copyright © 2026 Paolo Benanti.

Socius è distribuito con la [PolyForm Noncommercial License 1.0.0](LICENSE.md). L'uso personale, di studio, di ricerca e didattico è consentito. **Ogni uso commerciale è vietato** senza autorizzazione scritta dell'autore.

La sintesi in italiano, la riga di attribuzione da conservare e i contatti per gli usi commerciali sono in [NOTICE.md](NOTICE.md). La libreria mammoth.js, nella cartella `vendor/`, mantiene la propria licenza BSD.
