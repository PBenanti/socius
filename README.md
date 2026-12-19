# Socius

Compagno di lavoro per ricerca, scrittura e riflessione: una web app installabile (PWA) a uso personale, che legge le cartelle autorizzate sul PC. Scrive soltanto nella cartella `Socius/` del vault di Obsidian, quando lo Zibaldone è attivo.

## Stato

Funzioni presenti:

- **Memoria dell'opera**: ricerca per parole e frasi esatte nei testi in Word (.docx) e nelle note (.md, .txt), distribuzione delle occorrenze per anno, controllo delle ripetizioni in un testo nuovo.
- **Zibaldone**: riflessioni salvate come note Markdown in `Socius/zibaldone` nel vault di Obsidian, con collegamenti proposti e confermati; raccolta delle note lasciate in `Socius/inbox`.
- **Contraddittore**: obiezioni a una tesi, fondate sui passi dei testi indicizzati e con rinvio a ciascun passo; al modello vanno solo la tesi e i passi scelti.
- **Schedario**: biblioteca di Zotero in sola lettura (opere, evidenziazioni, note) e verifica letterale delle citazioni di un manoscritto contro quegli estratti e le fonti indicizzate.
- **Officina**: lo stato di ogni pezzo lungo la filiera (idea, op-ed, Substack, podcast, podcast EN, LinkedIn), come note in `Socius/pezzi` nel vault, con le versioni già presenti tra i file indicizzati.
- **Cruscotto**: tutte le scadenze in una vista, dalle note in `Socius/scadenze`, dai pezzi dell'Officina e dalle note del vault con `scadenza:` nell'intestazione.
- **Modello**: scelta tra LM Studio in locale e API cloud.

Tappa successiva: ricerca semantica.

## Uso

1. Apri l'app con Edge o Chrome su Windows.
2. In «Fonti» aggiungi la cartella dei testi in Word e il vault di Obsidian.
3. In «Memoria dell'opera» cerca un tema, un nome o una «frase esatta».

Per installarla come app: menu del browser → App → Installa.

## Riservatezza

I testi indicizzati restano nell'archivio del browser, sul computer. Online c'è soltanto il codice di questo repository. La ricerca non invia nulla a nessun servizio. Se nella scheda «Modello» si sceglie un modello cloud, i passi sottoposti al modello vengono inviati al fornitore scelto; la chiave API resta nel browser. Lo Schedario scarica da Zotero una copia della biblioteca, conservata nel browser; anche la chiave di Zotero resta lì.

## File

- `index.html`, `style.css`, `app.js` — interfaccia
- `core.js` — nucleo di ricerca, indipendente dal browser
- `vault.js` — accesso in scrittura alla cartella `Socius/` del vault
- `cruscotto.js` — Cruscotto: vista unica delle scadenze
- `officina.js` — Officina: stato dei pezzi lungo la filiera
- `zibaldone.js` — Zibaldone: cattura, collegamenti, scrittura nel vault
- `contraddittore.js` — Contraddittore: scelta dei passi e interrogazione del modello
- `schedario.js` — Schedario: Zotero e verifica delle citazioni
- `model.js` — modello linguistico: LM Studio in locale oppure API cloud
- `test/core.test.js` — prove del nucleo (`node test/core.test.js`)
- `verifiche.html` — verifiche tecniche su cartelle, Word, Zotero e LM Studio
- `sw.js`, `manifest.webmanifest`, `icons/` — installazione e aggiornamento
- `vendor/` — libreria mammoth.js per la lettura dei .docx (licenza BSD, inclusa)
