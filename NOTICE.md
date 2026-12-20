# Socius — avviso di copyright e licenza

Copyright © 2026 Paolo Benanti. Tutti i diritti riservati, salvo quanto concesso dalla licenza.

Required Notice: Copyright Paolo Benanti (https://github.com/PBenanti/socius)

Socius è distribuito secondo la **PolyForm Noncommercial License 1.0.0**, il cui testo integrale, in inglese, è nel file [LICENSE.md](LICENSE.md) ed è l'unico che fa fede.

## In breve

Questa sintesi non sostituisce la licenza.

- È consentito usare, studiare, copiare e modificare Socius per scopi non commerciali: uso personale, studio, ricerca, didattica, attività di enti senza fine di lucro e di istituzioni pubbliche.
- È vietato ogni uso commerciale: vendere Socius o sue parti, offrirlo come servizio a pagamento, inserirlo in un prodotto o in un servizio commerciale, usarlo nell'attività di un'impresa a scopo di profitto.
- Chi ridistribuisce Socius, anche modificato, deve allegare la licenza e conservare la riga «Required Notice» riportata qui sopra.
- Il software è fornito così com'è, senza garanzie.

## Usi commerciali

Ogni uso commerciale richiede un'autorizzazione scritta dell'autore. Per richiederla: info@paolobenanti.com

## Componenti di terzi

La cartella `vendor/` contiene [mammoth.js](https://github.com/mwilliamson/mammoth.js), usato per leggere i file .docx e distribuito con la propria licenza BSD a due clausole (`vendor/mammoth-LICENSE`). Quella licenza continua a valere per quel componente.

La cartella `vendor/fonts/` contiene i caratteri EB Garamond e Alegreya Sans, distribuiti con la SIL Open Font License 1.1 (`vendor/fonts/EB-Garamond-LICENSE`, `vendor/fonts/Alegreya-Sans-LICENSE`).

La cartella `vendor/grafo/` contiene 3d-force-graph e force-graph di Vasco Asturiano, distribuiti con licenza MIT (`vendor/grafo/3d-force-graph-LICENSE`, `vendor/grafo/force-graph-LICENSE`); la prima include three.js, anch'essa con licenza MIT.

La cartella `vendor/modelli/` contiene [Transformers.js](https://github.com/huggingface/transformers.js) di Hugging Face, con licenza Apache 2.0 (`vendor/modelli/LICENSE-transformers.txt`), e i file di ONNX Runtime Web di Microsoft, con licenza MIT (`vendor/modelli/LICENSE-onnxruntime.txt`). Servono a eseguire nel browser i modelli della ricerca per significato e della dettatura.

La cartella `vendor/pdf/` contiene [PDF.js](https://github.com/mozilla/pdf.js) di Mozilla, con licenza Apache 2.0 (`vendor/pdf/LICENSE-pdfjs.txt`): legge il testo di un PDF quando se ne vuole ricavare una mappa.

I pesi dei modelli non fanno parte di Socius: vengono scaricati da `huggingface.co` quando l'utente attiva quelle funzioni, e ciascuno ha la propria licenza, indicata nella sua pagina. I modelli predefiniti sono `Xenova/multilingual-e5-small` e `onnx-community/whisper-base`.
