# Socius

Compagno di lavoro per ricerca, scrittura e riflessione: una web app installabile (PWA) a uso personale, che legge le cartelle autorizzate sul PC e non le modifica.

## Stato

Prima versione: ossatura dell'app e **Memoria dell'opera**, la ricerca per parole chiave nei testi in Word (.docx) e nelle note (.md, .txt).

Tappe successive: Zibaldone, ricerca semantica e Contraddittore, Schedario vivo (Zotero), Officina, Cruscotto.

## Uso

1. Apri l'app con Edge o Chrome su Windows.
2. In «Fonti» aggiungi la cartella dei testi in Word e il vault di Obsidian.
3. In «Memoria dell'opera» cerca un tema, un nome o una «frase esatta».

Per installarla come app: menu del browser → App → Installa.

## Riservatezza

I testi indicizzati restano nell'archivio del browser, sul computer. Online c'è soltanto il codice di questo repository. La ricerca non invia nulla a nessun servizio. Se nella scheda «Modello» si sceglie un modello cloud, i passi sottoposti al modello vengono inviati al fornitore scelto; la chiave API resta nel browser.

## File

- `index.html`, `style.css`, `app.js` — interfaccia
- `core.js` — nucleo di ricerca, indipendente dal browser
- `model.js` — modello linguistico: LM Studio in locale oppure API cloud
- `test/core.test.js` — prove del nucleo (`node test/core.test.js`)
- `verifiche.html` — verifiche tecniche su cartelle, Word, Zotero e LM Studio
- `sw.js`, `manifest.webmanifest`, `icons/` — installazione e aggiornamento
- `vendor/` — libreria mammoth.js per la lettura dei .docx (licenza BSD, inclusa)
