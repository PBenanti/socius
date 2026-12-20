# Manuale di Socius

Socius è un compagno di lavoro per chi fa ricerca e scrive. Conosce i testi che gli indichi, li ritrova, li collega, ne verifica le citazioni e li mette alla prova. Non scrive al posto dell'autore.

Funziona nel browser, sul tuo computer. I tuoi file restano dove sono.

> Le immagini di questa guida mostrano testi e nomi inventati, non i tuoi.

Come usare questa guida:

- A sinistra c'è l'indice dei capitoli; sotto il capitolo aperto, i suoi paragrafi.
- La casella **Cerca nella guida** trova una parola in tutti i capitoli e porta al punto esatto.
- Nei capitoli che descrivono una sezione, **Prova di fianco** apre la sezione accanto alla guida, per seguirla passo per passo.
- Da qualunque sezione, **F1** apre la guida al capitolo giusto.
- Un clic su un'immagine la ingrandisce.

## Che cosa serve

- Un PC con Windows e il browser Edge oppure Chrome. Firefox e Safari non possono aprire le cartelle del disco, quindi non vanno bene.
- Le cartelle con i tuoi testi: documenti Word in formato .docx, note in .md o .txt.
- Per Zibaldone, Officina e Cruscotto: un vault di Obsidian.
- Per il Contraddittore: un modello linguistico, locale (LM Studio) oppure cloud (chiave API).
- Per lo Schedario: una chiave di sola lettura di Zotero, con la biblioteca sincronizzata online.

## Installazione

1. Apri con Edge o Chrome l'indirizzo dell'app: `https://pbenanti.github.io/socius/`
2. Dal menu del browser scegli la voce che installa il sito come app: in Edge si trova sotto **App**, in Chrome sotto **Trasmetti, salva e condividi**. Spesso compare anche un'icona di installazione nella barra dell'indirizzo.
3. Socius compare tra le app di Windows e si apre in una finestra propria.

L'app si aggiorna da sola: a ogni apertura con la rete attiva scarica la versione più recente. Senza rete continua a funzionare con l'ultima versione scaricata. Il numero di versione è in fondo all'indice. Se una versione nuova arriva mentre l'app è aperta, lì compare il pulsante **Versione nuova: ricarica**. Per forzare l'aggiornamento: Ctrl, Maiusc e R insieme.

## Come è fatta la finestra

La finestra ha tre parti, come una pagina con le sue glosse.

- A sinistra l'**indice** delle sezioni. Su schermi stretti si riduce alle sole icone.
- Al centro la **sezione** in cui stai lavorando.
- A destra il **margine**: è dove si apre un testo quando lo richiami da una ricerca, da un passo, da una citazione. La sezione al centro resta dov'era.

![L'indice a sinistra, la sezione al centro, il testo richiamato nel margine a destra.](img/finestra.jpg)

### Oggi

All'apertura Socius mostra la pagina **Oggi**: le scadenze dei prossimi quattordici giorni, i pezzi in lavorazione, le note in attesa nell'inbox, l'ultima mappa e gli ultimi testi modificati. In cima c'è la ricerca nei tuoi testi e quattro azioni rapide.

![La pagina Oggi: scadenze, pezzi in lavorazione, note in attesa, ultimi testi.](img/oggi.jpg)

![Al primo avvio, «Per cominciare» elenca i passi e porta a ciascuno.](img/primo-avvio.jpg)

Finché manca qualcosa di essenziale, la pagina mostra anche **Per cominciare**: le cartelle dei testi, il vault, il modello linguistico, e tre passi facoltativi (Zotero, ricerca per significato, dettatura). Ogni riga dice a che cosa serve e porta al punto giusto. Quando l'essenziale è a posto il riquadro scende in fondo, e si può nascondere.

### Due sezioni affiancate

Puoi tenere aperte due sezioni insieme, per esempio la mappa e il Contraddittore.

- Tieni premuto **Alt** e fai clic su una sezione dell'indice, oppure premi il piccolo riquadro che compare a destra del nome: la sezione si apre a destra di quella corrente.
- La sezione in cui stai lavorando ha un filo rosso in alto. Un clic nell'indice cambia quella.
- La barra tra le due si trascina; il pulsante **×** in cima alla barra torna a una sola sezione.
- Sotto «Grafo», il menu **Disposizione** offre tre coppie pronte (Scrittura, Verifica, Studio) e ti lascia salvare le tue con un nome.

![La mappa a sinistra e il Contraddittore a destra; il filo rosso segna la sezione in uso.](img/affiancate.jpg)

### Azioni sul testo scelto

Dove leggi un testo (nel margine, in una scheda, in una risposta del Contraddittore, in una nota, nella guida), scegliere un brano con il mouse fa comparire una piccola barra con le stesse azioni ovunque:

![La barra che compare sul brano scelto in un testo a margine.](img/selezione.jpg)

- **Alla mappa**: aggiunge il brano al nodo scelto della mappa aperta, con il rinvio al punto esatto se viene da un tuo testo.
- **Allo zibaldone**: lo porta, tra caporali e con il nome del testo, in una nuova riflessione.
- **Cerca nei testi**: cerca dove altro ne hai scritto.
- **Metti alla prova**: lo porta nel Contraddittore.
- **Copia**.

Con due sezioni affiancate, l'azione apre la sua sezione nell'altra metà.

### Dettatura

Quando il cursore è in un campo di testo compare un microfono nell'angolo. Premilo, oppure usa **Ctrl M**, e parla: il testo entra dove sta il cursore. **Esc** ferma. Accanto al microfono scegli la lingua.

![Il microfono acceso nel campo: la lingua accanto, le parole provvisorie a sinistra.](img/dettatura.jpg)

La prima volta Socius chiede con quale motore dettare:

- **Sul computer**: la voce non lascia il PC. Riconosce italiano, inglese, francese, tedesco, spagnolo, portoghese e latino, e può riconoscere da sé la lingua. Scarica un modello la prima volta; il testo arriva a ogni pausa, non parola per parola.
- **Con il browser**: le parole compaiono mentre parli. L'audio passa dal servizio vocale di chi produce il browser (Microsoft per Edge, Google per Chrome). Con questo motore puoi attivare la punteggiatura a voce: «virgola», «punto fermo», «due punti», «a capo».

La scelta si cambia in **Impostazioni**.

### Il margine e le schede libere

Un testo aperto nel margine si può sfogliare tra le occorrenze con le due frecce. Il bordo sinistro del margine si trascina per allargarlo o restringerlo.

Aprendo un altro testo, quello nel margine viene sostituito. Per tenerlo, premi **Sgancia**: il testo diventa una scheda libera, che puoi trascinare per l'intestazione, ridimensionare dall'angolo in basso a destra e affiancare ad altre. Puoi averne quante vuoi: per esempio il manoscritto in una scheda e la fonte nel margine, per confrontare una citazione. **Aggancia** riporta la scheda nel margine; **Chiudi** la toglie.

![Un testo sganciato in una scheda libera, un altro nel margine.](img/schede.jpg)

### Cerca o vai a

Con **Ctrl K**, o dal riquadro in cima all'indice, si apre una riga di ricerca rapida. Da lì puoi andare a una sezione, aprire un documento scrivendone il nome, cercare una parola in tutti i tuoi testi o avviare le azioni più comuni.

![La ricerca rapida: una parola nei testi, un documento per nome, una sezione.](img/tavolozza.jpg)

Altre scorciatoie:

- La barra `/` porta alla ricerca della Memoria dell'opera.
- **Esc** chiude il testo nel margine.

### Tema

In fondo all'indice scegli il tema: chiaro, scuro, oppure come il sistema.

### Orientarsi

- Il nome **Socius** in cima all'indice riporta alla pagina Oggi.
- Il numero di versione in fondo all'indice apre informazioni e licenza.
- Nella finestra del grafo, **Socius** in alto a sinistra riporta alla finestra principale.
- La pagina delle verifiche tecniche ha in alto e in fondo **Torna a Socius**, che riapre la sezione da cui eri partito.

## Primo avvio: le fonti

Le fonti sono le cartelle che Socius può leggere. Senza fonti l'app è vuota.

![Due fonti: una cartella di scritti e un vault di note.](img/fonti.jpg)

1. Apri la sezione **Fonti** e premi **Aggiungi una cartella**.
2. Scegli la cartella e conferma la richiesta del browser.
3. Dai un nome alla fonte e scegli il tipo.
4. Socius legge i file e costruisce l'indice. La prima volta può richiedere qualche minuto per le cartelle grandi.

I tipi di fonte sono tre, e la scelta conta:

- **Opera**: i testi scritti da te.
- **Note**: un vault di Obsidian.
- **Altro materiale**: testi altrui, schede di lettura, materiali di studio.

Lo Schedario considera verificata una citazione solo se la ritrova in una fonte di tipo Note o Altro materiale, oppure in Zotero. Una cartella di schede di lettura va quindi aggiunta come Altro materiale, non come Opera.

Che cosa viene letto:

- I file .docx, .md e .txt, anche nelle sottocartelle.
- I vecchi file .doc non vengono letti: vanno salvati come .docx. La sezione Fonti dice quanti ne ha trovati.
- I file di OneDrive non scaricati sul disco possono risultare illeggibili: in Esplora file scegli **Mantieni sempre su questo dispositivo** per la cartella.

A ogni avvio Socius controlla le cartelle e rilegge solo i file cambiati. Il pulsante **Aggiorna l'indice** fa lo stesso controllo a richiesta.

Il browser può chiedere di riconfermare l'accesso alle cartelle. In quel caso compare un avviso in alto: basta premere **Riconferma l'accesso**. Nel frattempo la ricerca continua a funzionare sui testi già indicizzati.

## Memoria dell'opera

Serve a ritrovare dove hai già scritto di qualcosa.

### Cercare

- Scrivi una o più parole: Socius mostra i testi che le contengono tutte.
- Per una frase esatta usa le virgolette o i caporali: `«condizione umana»`.
- Maiuscole e accenti non contano: `algoretica` trova anche «Algorètica».
- Puoi restringere a una fonte e ordinare per pertinenza o per data.


![Una ricerca per parole: le occorrenze per anno, i passi, le parole evidenziate.](img/memoria.jpg)
### Cercare per significato

Sotto la casella di ricerca scegli tra **Parole** e **Significato**. Nel secondo modo scrivi una domanda o un'idea con parole tue: Socius mostra i passi che ne parlano, anche se usano altri termini o un'altra lingua, dal più affine.

![«Il dominio degli automi» trova un appunto che parla di chi decide che cosa le macchine eseguono.](img/significato.jpg)

Va attivata una volta in **Impostazioni**. Socius scarica un modello (tra 100 e 250 MB circa) e prepara i testi in sottofondo: i più recenti per primi, e puoi cercare mentre lavora. Da quel momento il calcolo avviene sul computer, sulla scheda grafica se c'è.

Una volta attiva, la ricerca per significato aggiunge i suoi passi anche a quelli del Contraddittore, agli appoggi delle mappe e ai collegamenti dello Zibaldone, indicandoli come tali.

Due avvertenze. L'affinità è una stima: un passo vicino per significato può non essere pertinente, e va letto. E per una citazione o un nome preciso resta più adatta la ricerca per parole.

Ogni risultato mostra fino a tre passi. Premendo un passo si apre il testo intero nel margine, con tutte le occorrenze evidenziate e due frecce per scorrerle.

### Nel tempo

Quando i risultati coprono più anni, sopra l'elenco compare una fila di colonne, una per anno. L'altezza indica quante occorrenze ci sono. Premendo una colonna restringi la ricerca a quell'anno; premendola di nuovo torni a tutti.

L'anno è quello dell'ultima modifica del file, non della stesura. Un vecchio testo riaperto e risalvato si sposta in avanti.

### Controllare un testo nuovo

Serve prima di una consegna, per sapere se un testo ripete passi già pubblicati.

![I passi di un testo nuovo che ripetono cose già scritte, documento per documento.](img/ripetizioni.jpg)

1. Premi **Controlla un testo nuovo**.
2. Incolla il testo oppure carica un file .docx, .md o .txt.
3. Premi **Cerca le ripetizioni**.

Socius elenca i documenti che contengono passi di almeno otto parole consecutive uguali a quelli del testo, e dice quante parole coincidono. Premendo un passo si apre il documento sul punto.

Da sapere:

- Sono contate anche le citazioni, perché sono sequenze di parole uguali.
- Se il testo è già tra le fonti, ritrova sé stesso: l'app lo segnala.
- La prima volta dopo un aggiornamento dell'indice il controllo richiede qualche secondo di preparazione.

## Zibaldone

Raccoglie le riflessioni e le collega a ciò che hai già scritto e letto.

La prima volta chiede di indicare il vault di Obsidian e il permesso di scrivervi. Socius scrive soltanto nella cartella `Socius` che crea dentro il vault.

### Scrivere una riflessione

1. Scrivi nel riquadro. Per dettare su Windows premi il tasto Windows insieme a H.
2. Premi **Proponi i collegamenti**.
3. Socius mostra i testi indicizzati più affini e, per ciascuno, i termini in comune.
4. Spunta quelli pertinenti, correggi il titolo se serve, premi **Salva nello zibaldone**.

![I collegamenti proposti per una riflessione: si spuntano quelli pertinenti.](img/zibaldone.jpg)

La nota finisce in `Socius/zibaldone`, con data e ora nel nome. I collegamenti alle note di Obsidian sono scritti come link di Obsidian; quelli ai documenti Word come rinvio al file.

### Raccogliere le note dal telefono

Sul telefono, in Obsidian, crea le note nella cartella `Socius/inbox`. Quando apri lo Zibaldone sul PC le trovi sotto **Da raccogliere**. Premendo **Raccogli** segui lo stesso percorso: collegamenti, conferma, salvataggio. La nota viene spostata da `inbox` a `zibaldone` solo dopo che la nuova copia è stata scritta e riletta.

I collegamenti sono proposti in base alle parole rare in comune, non al significato. Colgono i temi espliciti; un'affinità di pensiero espressa con altre parole può sfuggire.

## Contraddittore

Mette alla prova una tesi con le obiezioni più forti che si possono trarre dai testi indicizzati.

![Primo passo: i passi trovati nei tuoi testi, da spuntare.](img/contraddittore-passi.jpg)

1. Scrivi la tesi o il paragrafo.
2. Scegli da quali fonti prendere i passi.
3. Premi **Cerca i passi**. La ricerca avviene sul computer: nulla viene inviato.
4. Leggi i passi proposti e togli la spunta a quelli fuori tema.
5. Premi **Formula le obiezioni**. Al modello vanno soltanto la tesi e i passi spuntati.

![Le obiezioni, ciascuna con il rinvio ai passi su cui si fonda; in alto «Porta in una mappa».](img/contraddittore.jpg)

Le obiezioni arrivano numerate, con rinvii tra parentesi quadre ai passi usati. Premendo un rinvio si apre il testo su quel punto.

Come leggerle:

- Il modello ha l'ordine di fondare ogni obiezione sui passi, di non lodare e di non riscrivere la tesi.
- Un'obiezione che non ha appoggio nei passi deve comparire sotto il titolo «Senza appoggio nelle fonti».
- Un rinvio a un passo che non esiste viene segnalato in rosso.
- Le obiezioni vanno comunque verificate sui passi: un modello può fraintendere un testo.

Perché obietti a partire dagli autori, tra le fonti deve esserci una cartella con testi altrui o schede di lettura. Con le sole fonti di tipo Opera, il Contraddittore ti oppone te stesso.

Serve un modello scelto nella sezione **Impostazioni**.

## Schedario

Tiene insieme la biblioteca di Zotero e la verifica delle citazioni.

![Le citazioni di una bozza: verificata, diversa dalla fonte, solo in altri tuoi testi, da verificare.](img/schedario.jpg)

### Collegare Zotero

1. Su `zotero.org/settings/keys` crea una chiave nuova con il solo permesso **Allow library access**.
2. Nella sezione Schedario incolla la chiave e premi **Collega e leggi la biblioteca**.

Socius scarica opere, evidenziazioni e note, e ne tiene una copia nel browser. Non scrive nulla su Zotero. **Aggiorna da Zotero** rilegge tutto; **Scollega** cancella chiave e copia locale.

La biblioteca deve essere sincronizzata con il tuo account Zotero online: Socius legge da lì, non dal programma sul PC.

### Verificare le citazioni di un manoscritto

1. Scegli il documento tra quelli indicizzati. Il campo sopra l'elenco filtra per nome.
2. Premi **Controlla le citazioni**.

Sono considerate citazioni i passi tra caporali o tra virgolette, da cinque parole in su. Ognuna viene confrontata, parola per parola, con gli estratti di Zotero e con le fonti indicizzate. Il confronto ignora maiuscole, accenti e punteggiatura.

Gli stati possibili:

- **Verificata sul testo**: coincide con un'evidenziazione o una nota di Zotero, oppure con una fonte di tipo Note o Altro materiale. Per Zotero compaiono autore, titolo e pagina.
- **Differisce dalla fonte**: quasi uguale ma non identica. Accanto compare il passo della fonte, per vedere che cosa cambia.
- **Solo in altri tuoi testi**: l'hai già citata in un altro tuo scritto, ma manca il riscontro sull'originale.
- **Da verificare**: nessun riscontro.

Puoi segnare a mano una citazione come **Verificata a mano** oppure **Non reperita**. La casella **Mostra solo quelle da sistemare** nasconde le verificate.

Da sapere:

- Il riscontro vale quanto ciò che hai evidenziato o annotato. Una citazione esatta, presa da una pagina mai evidenziata, resta «da verificare».
- Il testo integrale dei PDF non viene letto.
- Gli stati segnati a mano sono conservati nel browser, non nel vault.

## Mappe

Il grafo mostra i legami che esistono nei tuoi testi; la mappa quelli che decidi tu. Serve a raccogliere le idee, a dar loro una struttura e a portarle fino alla bozza. A differenza di un programma di sole mappe, qui ogni nodo può poggiare su un passo preciso dei tuoi testi.

![Una mappa: la scaletta gemella a sinistra, la barretta del nodo in alto, il riquadro del nodo con i passi dei tuoi testi a destra.](img/mappe.jpg)

### Dove stanno le mappe

La prima volta Socius chiede dove tenerle:

- **Nel vault di Obsidian**, nella cartella `Socius/mappe`: accanto a riflessioni e pezzi.
- **In una cartella qualsiasi** del computer.
- **Nel browser**, senza cartelle: comodo per provare; le mappe si portano fuori con «Esporta».

Ogni mappa è un file `.canvas`, il formato aperto delle lavagne di Obsidian. Il posto si cambia dal menu **Vista**. Per usare le Mappe non servono né il vault né le altre sezioni.

### Cominciare

**Nuova mappa** chiede il titolo, che diventa il nodo centrale, e il genere:

- **Idee**: associazioni libere attorno a un tema.
- **Concetti**: come le idee, con l'abitudine di dare un nome ai legami («presuppone», «contraddice»).
- **Argomento**: una tesi con ragioni, obiezioni e repliche. Ogni ramo ha un ruolo, che Socius propone da sé.

![Una mappa appena creata: i «+» accanto al nodo, la barretta in alto e i primi passi.](img/mappe-inizio.jpg)

### Aggiungere e scrivere

Con il mouse:

- Il **«+»** pieno accanto al nodo scelto crea un ramo figlio; il **«+»** tratteggiato, sotto, un ramo fratello.
- **Doppio clic** su un nodo per scriverci; doppio clic sullo sfondo per un nuovo ramo dal centro.
- **Trascina** un nodo per metterlo dove vuoi; lasciato sopra un altro nodo, ne diventa un ramo.
- **Tasto destro** su un nodo, su una linea o sullo sfondo: tutti i comandi.

![Il menu del tasto destro su un nodo.](img/mappe-menu.jpg)

Con la tastiera:

- **Tab** ramo figlio, **Invio** ramo fratello.
- **F2**, o una lettera qualsiasi, per scrivere nel nodo. Invio conferma, Esc rinuncia.
- Le **frecce** portano al nodo più vicino in quella direzione.
- **Alt** con le frecce riordina, rientra o fa uscire di un livello.
- **Spazio** chiude o apre il ramo, **Canc** lo elimina.
- **Ctrl C**, **Ctrl X**, **Ctrl V** copiano, tagliano e incollano un ramo; **Ctrl D** lo duplica.
- **Ctrl Z** annulla, **Ctrl Y** ripete.
- **Ctrl** con le frecce sposta di poco il nodo scelto (con **Maiusc**, di più); **Ctrl A** sceglie tutti i nodi.

Incollando una scaletta di testo, ogni riga diventa un ramo e i rientri diventano livelli. Il pulsante **?** ricorda gesti e tasti.

### Posizione libera

La disposizione mette ogni nodo al suo posto da sola. Se vuoi un nodo altrove, **trascinalo**: resta dove lo lasci, e i suoi rami lo seguono. Il resto della mappa continua a disporsi da sé attorno.

- Un nodo spostato si ricorda di quanto l'hai scostato dal suo posto: se la mappa cresce, si muove con lei senza tornare indietro.
- **Rimetti al suo posto**, nel menu del tasto destro, annulla lo spostamento di quel nodo e dei suoi rami. **Rimetti in ordine tutta la mappa**, nel menu **Vista** o con il tasto destro sullo sfondo, lo fa per tutti.
- Se preferisci che i nodi non si spostino mai, togli la spunta a **Posizione libera** nel menu **Vista**: trascinare servirà solo a portare un nodo sotto un altro.
- Le posizioni sono scritte nel file della mappa: Obsidian le mostra come le vedi qui.

### Più nodi insieme

- **Ctrl** o **Maiusc** e un clic aggiungono un nodo alla scelta, o lo tolgono.
- **Maiusc** e trascina sullo sfondo: un rettangolo sceglie i nodi che tocca. **Ctrl A** li sceglie tutti.
- Trascinando uno dei nodi scelti si muovono tutti; lasciati sopra un altro nodo, diventano suoi rami.
- La barretta in alto cambia: **Stile**, **Etichette** e **Segni** valgono per tutti i nodi scelti; **Allinea** li mette in riga o in colonna; **Elimina** li toglie con i loro rami.
- **Esc**, o un clic sullo sfondo, lascia la scelta.

![Due nodi scelti insieme, con la barretta dei comandi comuni; un terzo nodo spostato a mano.](img/mappe-libera.jpg)

### La barretta del nodo

In alto al centro, per il nodo scelto:

- **Scrivi**: cambia il testo.
- **Stile**: la forma (rettangolo, arrotondato, pillola, ellisse, rombo, esagono, solo una linea, foglietto) e il colore, che vale anche per i rami che ne nascono.
- **Etichette**: parole colorate che raggruppano nodi di rami diversi. **Metti in luce** lascia in evidenza solo i nodi con quell'etichetta.
- **Segni**: priorità, importante, dubbio, da verificare e altri; il **compito**, con la casella da spuntare sul nodo; gli **sticker**.
- **Nota**: un appunto più lungo.
- **Fonte**: àncora il nodo a un testo, a un'opera di Zotero, a una riflessione o a un pezzo.
- **Altro**: immagine, riquadro, riepilogo, collegamento, messa a fuoco, copia, elimina.

![Forma e colore di un nodo.](img/mappe-stile.jpg)

![Segni, compito e sticker.](img/mappe-segni.jpg)

### Legami, riquadri, riepiloghi

- **Nome di un legame**: un clic sulla linea, e scrivi.
- **Collegare due nodi lontani**: trascina la freccetta in alto a destra del nodo scelto fino all'altro nodo, poi scrivi il nome del collegamento.
- **Riquadro**: una cornice attorno a un ramo, con un titolo, per dire che quei nodi stanno insieme.
- **Riepilogo**: una graffa che chiude i rami di un nodo con una frase di sintesi. Doppio clic per cambiarla.
- **Immagine**: sta dentro il nodo, rimpicciolita, ed è salvata nel file della mappa.

### Disposizioni e colori

Il menu accanto al genere cambia la disposizione senza toccare il contenuto:

- **A destra**: l'albero classico, che cresce verso destra.
- **Sui due lati**: il centro in mezzo, i rami a destra e a sinistra.
- **Ad albero**: dall'alto verso il basso, come un organigramma.
- **Linea del tempo**: i rami principali in fila, ciascuno con il suo elenco sotto.

![La stessa mappa sui due lati.](img/mappe-lati.jpg)

![La stessa mappa come linea del tempo.](img/mappe-tempo.jpg)

Dal menu **Vista** scegli il tema: un solo inchiostro, un colore per ramo, rami a tinta piena.

### Orientarsi nelle mappe grandi

- **Cerca** (Ctrl F) mette in luce i nodi che contengono le parole; Invio passa dall'uno all'altro.
- **Metti a fuoco questo ramo**, dal tasto destro, mostra solo quel ramo; in alto a sinistra la strada per tornare.
- La **mappa in miniatura** compare in basso a destra quando la mappa non sta tutta nella vista: un clic sposta.
- **Schermo intero** dal menu Vista.
- **Scaletta** e **Nodo** nascondono i due riquadri laterali e lasciano spazio alla mappa.

### La scaletta gemella

A sinistra la stessa mappa compare come scaletta: ciò che scrivi nell'una cambia l'altra. Nella scaletta Invio aggiunge una riga, Tab la rientra, Maiusc Tab la fa uscire.

### La mappa fondata sui testi

È ciò che distingue queste mappe.

**Margine vivo.** Quando scegli un nodo, nel riquadro di destra compaiono da soli i passi dei tuoi testi che ne parlano. **Attacca** li aggiunge come rami con il rinvio al punto esatto: un clic sul nome della fonte riapre il testo lì. Il nodo mostra quanti appoggi ha. Dal menu Vista, **Segnala i nodi senza appoggio** sottolinea in rosso quelli che non ne hanno.

![Il margine vivo: i passi per il nodo scelto, e i nodi senza appoggio sottolineati.](img/mappe-margine.jpg)

**Dal testo alla mappa.** Il pulsante **Dal testo** ricava la mappa di un tuo scritto, di un file (Word, Markdown, testo, PDF) o di un testo incollato.

- Senza modello linguistico Socius segue la forma: i titoli diventano rami, i capoversi nodi con la loro prima frase.
- Di un **file Word** i titoli sono quelli veri: gli stili «Titolo 1», «Titolo 2» e seguenti, con i loro livelli. Se non hai usato gli stili, vale come titolo una riga breve tutta in grassetto. Solo in mancanza di entrambi Socius va a occhio sulla forma delle righe.
- Di un **PDF** Socius ricostruisce il testo dalla pagina: legge le due colonne nell'ordine giusto, riunisce i capoversi spezzati dal cambio di colonna o di pagina, toglie testatine e numeri di pagina, mette da parte le note a piè di pagina e i loro richiami, e prende per titoli le righe in corpo maggiore. Alla fine dice che cosa ha trovato.
- Con il modello la mappa segue il ragionamento. Ogni citazione proposta dal modello viene poi ricercata nel testo: quelle non ritrovate sono segnate «da verificare».
- Se il testo è tra quelli indicizzati, ogni nodo resta ancorato al suo passo.

![Dal testo alla mappa: la scelta del testo.](img/mappe-dal-testo.jpg)

**Dalla mappa al testo.** Dopo aver lavorato sulla mappa, il pulsante **Al testo** la confronta con il testo da cui nasce (o con un altro che indichi).

- **Capoversi senza nodo**: le parti del testo che la mappa non rappresenta. Un clic apre il capoverso; **+ nodo** lo aggiunge alla mappa, dopo il nodo del capoverso che lo precede.
- **Nodi senza fonte nel testo**: le idee che sulla mappa ci sono e nel testo non ancora. Un clic mostra il nodo.
- **Parti che hanno cambiato posto**: quanto l'ordine della mappa si è allontanato da quello del testo.
- **Scarica il Word riordinato** ti dà una copia del documento con i capoversi nell'ordine della mappa. I capoversi sono spostati interi: corsivi, note a piè di pagina e tabelle restano i loro. Quelli senza nodo seguono il capoverso che li precedeva, così non si perde niente. Se vuoi, i nodi senza fonte compaiono nella copia come «[Da scrivere: …]», evidenziati, al posto che hanno nella mappa.

L'originale non viene mai toccato: la copia si chiama «titolo – riordinato» e finisce tra i file scaricati. Per un testo in Markdown o in testo semplice la copia è nello stesso formato; di un PDF si può fare il confronto, non la copia.

![Dalla mappa al testo: che cosa manca da una parte e dall'altra, e la copia riordinata.](img/mappe-ritorno.jpg)

**Metti alla prova.** Nel riquadro del nodo, sotto «Il socio», chiede al modello le obiezioni più forti a quel nodo, a partire dai passi dei tuoi testi. Arrivano come rami tratteggiati: accetti quelli che meritano una replica. **Proponi rami** fa lo stesso per sviluppare un'idea.

![Le obiezioni a un nodo, tratteggiate finché non le accetti.](img/mappe-prova.jpg)

**Dalla mappa alla bozza.** In **Esporta**, «Bozza in Word, con le fonti in nota» produce un documento con i rami come titoli, le citazioni rientrate e ogni fonte a piè di pagina.

Una mappa può nascere anche dal **Contraddittore** («Porta in una mappa»: tesi, obiezioni e passi citati) e dal **Grafo** («Fanne una mappa»: un nodo con i suoi vicini).

![Una mappa argomentativa nata dalle obiezioni del Contraddittore.](img/mappa-argomento.jpg)

### Dettare una mappa

**Detta** accende il microfono: ogni frase diventa un nodo sotto quello scelto. Di' «sotto» per scendere di un livello, «sopra» per risalire. Usa il motore di dettatura scelto in Impostazioni.

### Presentare

**Presenta** mostra la mappa a tutto schermo, un ramo alla volta: prima l'insieme, poi ogni ramo principale con gli altri in ombra. Freccia destra o barra spaziatrice per avanzare, Esc per uscire.

![La presentazione: un ramo alla volta.](img/mappe-presenta.jpg)

### Importare ed esportare

**Importa** apre mappe di Xmind, FreeMind e Freeplane, file OPML, scalette in Markdown o di testo. Si ottiene una copia: il file d'origine non viene toccato.

**Esporta** offre:

- per scrivere: bozza in Word con le fonti in nota, scaletta in Word, scaletta negli appunti, nuovo pezzo nell'Officina;
- come disegno: immagine PNG, PDF, SVG, sempre su fondo chiaro;
- per altri programmi: Markdown, OPML, il file `.canvas`.

Da sapere:

- La mappa si salva da sola.
- In Obsidian la mappa si apre come lavagna libera: lì non esiste l'idea di albero. Se sposti i nodi a mano, alla riapertura in Socius l'ordine torna quello della struttura. Forme, segni ed etichette si vedono solo in Socius.
- Da Xmind arrivano rami, note, etichette, alcuni segni, riepiloghi e collegamenti; non lo stile grafico.
- Senza la ricerca per significato attivata, i passi del margine vivo sono scelti per termini in comune.
- Dal PDF si legge il testo; un PDF fatto di sole immagini non ne ha.

## Officina

Mostra a che punto è ogni pezzo lungo la filiera.

![Tre pezzi lungo la filiera: ogni tappa ha il suo stato.](img/officina.jpg)

1. Scrivi il titolo o il tema e premi **Aggiungi**.
2. Il pezzo nasce con l'idea segnata come fatta e le altre tappe da fare.
3. Premi una tappa per cambiarne lo stato: da fare, in corso, fatto, non previsto.

Le tappe sono Idea, Op-ed, Substack, Podcast, Podcast EN, LinkedIn. Per ogni pezzo vedi che cosa è in corso e che cosa manca, e puoi fissare una scadenza.

Sotto il pezzo compaiono i file indicizzati che portano quel titolo nel nome: sono le versioni già sul disco. Il riconoscimento avviene sul nome del file, non sul contenuto.

Ogni pezzo è una nota in `Socius/pezzi`. Puoi aprirla e modificarla da Obsidian: ciò che scrivi nel corpo della nota resta intatto.

## Cruscotto

Riunisce tutte le scadenze in una vista, raggruppate per urgenza: in ritardo, entro sette giorni, entro trenta, più avanti.

![Le scadenze per urgenza, con il progetto a cui appartengono.](img/cruscotto.jpg)

Le scadenze arrivano da tre parti:

- Quelle che aggiungi dal Cruscotto: che cosa scade, data, tipo, progetto. Diventano note in `Socius/scadenze`. Si spostano cambiando la data e si chiudono con **Fatta**.
- I pezzi dell'Officina che hanno una scadenza, con le tappe che mancano.
- Le note del vault indicizzate che hanno una scadenza nell'intestazione.

Per far comparire una nota di progetto scritta in Obsidian, mettile in testa un'intestazione così:

```
---
titolo: Prefazione al volume
tipo: prefazione
progetto: Prefazioni
scadenza: 2027-01-08
---
```

Solo `scadenza` è obbligatoria. Con `stato: fatta` la nota esce dalle scadenze aperte. Perché queste note compaiano, il vault deve essere tra le fonti.

Il Cruscotto è una vista da aprire: non invia promemoria e non legge il calendario.

## Grafo

Il grafo mostra come si legano tra loro testi, riflessioni, opere e pezzi. Si apre dall'indice, alla voce **Grafo**, in una seconda finestra: puoi spostarla su un altro schermo e tenerla accanto a Socius.

![Il grafo di tutto: testi, riflessioni, pezzi e le loro tappe.](img/grafo.jpg)

La finestra principale deve restare aperta: è da lì che il grafo prende i dati.

### Che cosa mostrare

In alto scegli la vista:

- **Memoria dell'opera**: i tuoi testi. Sono legati quando condividono interi passi, oppure molti termini caratteristici.
- **Zibaldone**: le riflessioni e i testi a cui le hai collegate.
- **Schedario**: autori, opere e collezioni di Zotero, più i manoscritti di cui hai controllato le citazioni, legati alle opere in cui hanno trovato riscontro.
- **Officina**: i pezzi, le loro tappe e i file che ne portano il titolo.
- **Tutto**: le quattro viste insieme, con un colore per provenienza.

### Come guardarlo

- **Spazio** disegna il grafo in tre dimensioni: trascina per ruotare, usa la rotella per avvicinarti, il tasto destro per spostarti. **Ruota** lo fa girare da solo.
- **Piano** lo disegna in due dimensioni: i nomi si leggono meglio.

Le disposizioni sono cinque:

- **Insieme**: tutto il grafo, disposto dai legami.
- **Dintorni**: un nodo e i suoi vicini, fino a uno, due o tre passi.
- **Tempo**: i nodi allineati lungo gli anni.
- **Famiglie**: i gruppi di nodi fittamente legati tra loro, un colore per gruppo.
- **Filiera**, solo per l'Officina: da sinistra a destra lungo le tappe.

I pulsanti in alto a sinistra avvicinano, allontanano, inquadrano tutto il grafo e mostrano o nascondono i nomi. Il campo **Trova un nodo** mette in luce i nodi con quel nome; Invio porta sul primo.

### Nodi e legami

Premendo un nodo si apre una scheda con ciò che lo riguarda e l'elenco dei suoi legami. Da lì puoi aprirlo in Socius, dove compare nel margine, o passare ai suoi dintorni.

Ogni legame si spiega. Premendolo vedi di che tipo è e su che cosa si fonda: i termini in comune, oppure il passo condiviso. Per i passi, **Confronta in Socius** apre i due testi affiancati, ciascuno sul punto comune.

I legami sono di due specie, e il disegno le distingue:

- **Certi**, a linea piena: un passo condiviso, un collegamento che hai confermato, un autore, una citazione con riscontro.
- **Dedotti dalle parole**, più tenui e tratteggiati nel Piano: due testi che usano gli stessi termini rari. Sono indizi, non prove. Il cursore in basso a sinistra stabilisce quanti termini in comune servono perché il legame compaia.

Le posizioni dei nodi vengono ricordate: riaprendo il grafo lo ritrovi come l'avevi lasciato.

Da sapere:

- Nella Memoria dell'opera i testi senza alcun legame non sono mostrati.
- Il primo calcolo dei legami tra i testi può richiedere qualche secondo; poi resta in memoria finché l'indice non cambia.
- Quando i testi cambiano, il pulsante **Aggiorna** lo segnala.
- I manoscritti compaiono nello Schedario solo dopo che ne hai controllato le citazioni.

## Impostazioni

### Modello linguistico

Qui scegli il modello linguistico usato dal Contraddittore e dalle proposte delle mappe. La ricerca non lo usa.

- **Locale, LM Studio**: nulla lascia il computer. In LM Studio avvia il server locale, attiva CORS nelle impostazioni del server e carica un modello.
- **Cloud, Anthropic**: con una chiave API creata su `console.anthropic.com`.
- **Cloud, servizio compatibile OpenAI**: un altro fornitore o un router proprio, indicando indirizzo e chiave.

Per tutte: premi **Carica i modelli**, scegline uno, premi **Prova** per vedere se risponde.

La chiave resta nel browser di questo computer. **Cancella la chiave** la rimuove.

### Ricerca per significato

**Attiva** scarica il modello e avvia la preparazione dei testi; la riga di stato dice su che cosa lavora (scheda grafica o processore), quanti testi sono pronti e a che velocità. **Sospendi** la ferma senza perdere il lavoro fatto. **Cancella i vettori** libera lo spazio.

![Le impostazioni della ricerca per significato e della dettatura.](img/impostazioni.jpg)

«Dove calcolare» di norma resta su Automatico. Il nome del modello si può cambiare: i vettori vanno allora ricalcolati.

### Dettatura

Il motore, la lingua e, per la dettatura sul computer, la grandezza del modello vocale: più grande vuol dire più accurato e più lento. **Scarica e prepara ora** evita l'attesa alla prima dettatura.

### Questo computer

Che cosa il browser vede: processore, scheda grafica, microfono. Per misurare la velocità reale dei modelli c'è la prova 6 della pagina delle verifiche.

## Che cosa scrive Socius nel vault

Socius scrive soltanto nella cartella `Socius` del vault:

- `Socius/inbox`: le note da raccogliere, lasciate da te.
- `Socius/zibaldone`: le riflessioni raccolte.
- `Socius/pezzi`: una nota per ogni pezzo dell'Officina.
- `Socius/mappe`: un file .canvas per ogni mappa, se hai scelto di tenerle nel vault.
- `Socius/scadenze`: una nota per ogni scadenza aggiunta dal Cruscotto.

Sono tutte note Markdown leggibili e modificabili da Obsidian. Se smetti di usare Socius, restano tue e complete.

Le cartelle indicate come fonti non vengono mai modificate.

## Riservatezza

Resta sul computer:

- I tuoi file, che Socius legge senza spostarli.
- L'indice dei testi, conservato nell'archivio del browser.
- Le chiavi API e la copia della biblioteca di Zotero.
- Tutta la ricerca, anche quella per significato, il controllo delle ripetizioni, la verifica delle citazioni, la scelta dei passi e dei collegamenti.
- La voce, con la dettatura sul computer.

Esce dal computer, e solo quando lo chiedi:

- Con un modello cloud, la tesi e i passi che hai spuntato nel Contraddittore vanno al fornitore del modello.
- Nelle Mappe, con un modello cloud: «Proponi rami» manda il percorso del ramo; «Metti alla prova» manda il ramo e i passi trovati; «Dal testo», solo se spunti la casella del modello, manda il testo. Ogni volta la sezione lo scrive prima di procedere.
- Collegando Zotero, la tua chiave viene inviata a Zotero per leggere la biblioteca.
- Con la dettatura del browser, l'audio va al servizio vocale di Microsoft (Edge) o di Google (Chrome).

Attivando la ricerca per significato o la dettatura sul computer, Socius scarica una volta i pesi del modello da `huggingface.co`: è una richiesta di file, che non porta con sé nulla dei tuoi testi né della tua voce.

Online c'è soltanto il codice dell'app. L'app non raccoglie statistiche e non ha un server proprio.

## Copie e cambio di computer

L'indice, le chiavi, la biblioteca di Zotero e gli stati manuali dello Schedario stanno nell'archivio del browser. Cancellando i dati di navigazione del sito si perdono; i file e le note del vault no.

Su un altro computer, o in un altro browser, vanno ripetuti l'aggiunta delle fonti, la scelta del vault e l'inserimento delle chiavi. Le note in `Socius` viaggiano con il vault.

## Problemi frequenti

- **«Questo browser non può aprire le cartelle»**: stai usando Firefox, Safari o un telefono. Usa Edge o Chrome su PC.
- **Compare l'avviso di riconfermare l'accesso**: è il browser che lo richiede periodicamente. Premi il pulsante dell'avviso.
- **File non leggibili in una fonte**: sono aperti in Word, oppure non scaricati da OneDrive.
- **Un documento non compare**: è un .doc, un PDF o un altro formato non letto.
- **LM Studio non risponde**: il server locale non è avviato, oppure CORS non è attivo.
- **Il modello della ricerca per significato o della voce non parte**: serve la rete al primo avvio; se il nome del modello è stato cambiato, controlla che esista. Su una scheda grafica che non regge il modello Socius ripiega sul processore e lo scrive.
- **La preparazione dei testi è lenta**: sul processore è normale. In Impostazioni, «Questo computer» dice se la scheda grafica è vista dal browser.
- **Il microfono non parte**: il browser chiede il permesso la prima volta; se è stato negato, si riattiva dall'icona accanto all'indirizzo del sito.
- **Zotero rifiuta la chiave**: la chiave non ha il permesso di lettura della biblioteca.
- **Il modello cloud risponde 401 o 403**: la chiave è errata o scaduta. Con 429 hai superato un limite di richieste o esaurito il credito.

## Limiti noti

- Senza la ricerca per significato attivata, ricerca, collegamenti e scelta dei passi lavorano sulle parole.
- La ricerca per significato confronta passi di qualche riga: non ragiona, accosta. I legami del grafo restano per parole.
- La dettatura sul computer scrive a ogni pausa, non parola per parola, e non esegue comandi vocali.
- Sul processore, senza scheda grafica, i modelli locali usano un solo filo e sono lenti.
- Nel grafo, i legami tra testi dedotti dalle parole possono segnalare parentele che sono solo di vocabolario.
- I PDF e i vecchi .doc non entrano nell'indice dei testi. Un PDF si può però leggere al momento per ricavarne una mappa.
- Nelle mappe non c'è il lavoro a più mani sulla stessa mappa. Le linee tra i nodi non si piegano a mano.
- «Dal testo alla mappa» senza modello segue la forma del testo, non il senso: in un Word senza stili di titolo né titoli in grassetto i capoversi finiscono in fila.
- Dei PDF si leggono al più due colonne. I PDF fatti di sole immagini (scansioni) non hanno testo. Tabelle, formule e didascalie possono finire tra i capoversi; le note sono riconosciute dal corpo più piccolo in fondo alla pagina, e un'impaginazione insolita può ingannare.
- Il Word riordinato sposta i capoversi interi e non ritocca il resto: se un titolo cambia livello sulla mappa, nel documento conserva il suo stile; segnalibri e commenti che abbracciano più capoversi possono restare spaiati.
- Le date sono quelle di modifica dei file.
- Le tappe dell'Officina sono fisse.
- La scelta del modello vale per tutta l'app: non si può riservare una singola fonte al solo modello locale.
- L'app funziona su PC; sul telefono serve solo Obsidian, per lasciare note nell'inbox.

## Licenza

Socius è di Paolo Benanti ed è distribuito con la licenza PolyForm Noncommercial 1.0.0. L'uso personale, di studio e di ricerca è consentito. Ogni uso commerciale è vietato senza autorizzazione scritta dell'autore. Il testo completo è nel file `LICENSE.md` del repository; la sintesi e i contatti sono in `NOTICE.md`.
