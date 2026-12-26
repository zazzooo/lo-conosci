# 🕹️ Lo conosci?

**Cosa conoscono davvero _tutti_ gli italiani?**

Un gioco web in stile cabinato arcade anni '90: ognuno propone qualcosa che secondo lui
conoscono tutti (un meme, un personaggio, un evento, un programma TV, una canzone…)
e gli altri votano quanto lo conoscevano. Voto dopo voto viene fuori la classifica
della cultura pop condivisa del Paese.

<h2 align="center">
  <a href="https://zazzooo.github.io/lo-conosci/">▶️&nbsp;&nbsp;GIOCA ORA&nbsp;&nbsp;◀️</a>
</h2>
<p align="center">
  <a href="https://zazzooo.github.io/lo-conosci/"><b>zazzooo.github.io/lo-conosci</b></a>
  <br><br>
  🇬🇷 Versione greca (prova): <a href="https://zazzooo.github.io/lo-conosci/gr/"><i>Το ξέρεις;</i></a>
</p>

---

## Come si gioca

| Pulsante | Cosa fai |
|---|---|
| 🟢 **Vota** | Ti appare una foto o un video. Rispondi "Quanto lo conosci?" da 1 (*mai visto*) a 5 (*benissimo*) e scopri subito che percentuale di italiani lo conosce. |
| ⚪ **Proponi** | Carichi una foto o incolli un link YouTube, scrivi cos'è, aggiungi una descrizione e fino a 5 tag. Se esiste già, il gioco ti porta a votare l'originale. |
| 🔴 **Classifica** | La *HIGH SCORES* di ciò che conoscono tutti, filtrabile per categoria o per tag, oppure la **word cloud**: tutta Italia o regione per regione. |
| ❔ **Perché** | Il motivo del progetto: cosa ci tiene insieme in una società divisa in bolle. |
| 🪙 **Profilo** | Facoltativo e anonimo, uno per paese: anno di nascita, regione, genere. Serve a scoprire *chi* conosce *cosa* (es. "i meme del 2010 li conoscono solo gli under 30"). |

La bandierina nell'insegna cambia paese: ogni paese ha le sue proposte, la sua classifica,
le sue regioni, la sua lingua e i suoi colori (tricolore per l'Italia, blu e bianco per la Grecia).

Non serve registrarsi: ogni browser riceve in automatico un'identità anonima,
così ognuno conta una volta sola per proposta. Il gioco è infinito: finite le novità,
ti ripropone quelle già votate e puoi **cambiare idea** (il nuovo voto sostituisce il vecchio).

## Paesi

Un solo sito e un solo database: il paese è un dato, non una copia del sistema.

| Cosa | Dove |
|---|---|
| Testi, mappa pixel dell'insegna | `countries/<xx>.js` (l'italiano è il riferimento completo) |
| Elenco dei paesi | `countries/index.js` + la lista nello script in `<head>` di `index.html` |
| Colori e font | blocco `html[data-country="XX"]` in `style.css` |
| Paese e regioni | tabelle `countries` e `regions` in `supabase/schema.sql` |
| Link breve | cartella `<xx>/` che rimanda a `?c=<xx>` |

Il paese si sceglie così: `?c=gr` nell'indirizzo, altrimenti l'ultima scelta salvata nel browser,
altrimenti la lingua del browser (greco → Grecia), altrimenti l'Italia.
I doppioni sono bloccati dentro lo stesso paese: lo stesso video può essere in gioco in Italia e in Grecia.

Il paese è la **versione del gioco**, non dove abita chi vota: un italiano che gioca alla versione
greca conta nei risultati greci. Per questo anche il profilo è **uno per paese** (con le regioni
di quel paese), e le statistiche per regione ed età usano il profilo del paese della proposta.

## Com'è fatto

```
 Browser (sito statico su GitHub Pages: HTML + CSS + JS, nessuna build)
   │  supabase-js + chiave pubblica
   ▼
 Supabase (piano gratuito, regione UE)
   ├─ Auth anonima   → un ID per browser, senza login
   ├─ Storage        → bucket "images" (foto ridotte a ~1024px, max 2 MB)
   └─ Postgres
        ├─ countries   i paesi in gioco (IT, GR)
        ├─ items       le proposte (foto o video YouTube, descrizione, categoria, paese)
        ├─ tags / item_tags   tag liberi, normalizzati ("Anni '90" = "anni-90")
        ├─ votes       voto 1–5 + scala usata (aggregato su 1–10)
        ├─ profiles    dati demografici facoltativi, uno per persona e paese
        ├─ reports     segnalazioni
        └─ regions     regioni per paese (ISTAT per l'Italia, ISO 3166-2 per gli altri)
```

La chiave in `config.js` è **pubblica per design**: tutta la sicurezza sta nelle regole
*Row Level Security* del database (`supabase/schema.sql`).

- Chiunque può leggere proposte e classifiche.
- Si vota e si propone solo come se stessi; del proprio voto si può cambiare solo il punteggio, e nessuno può modificare o cancellare dati altrui.
- I voti dei singoli e i profili non sono mai leggibili da altri: escono solo aggregati.
- Le proposte si creano solo tramite la funzione `create_item`, che fa i controlli anti-duplicato.

### Riconoscere i duplicati

| Caso | Come | Risultato |
|---|---|---|
| Stesso video YouTube | ID del video unico | bloccato → vai all'originale |
| Stesso file | impronta SHA-256 calcolata nel browser | bloccato |
| Stessa foto ridimensionata/ricompressa | *hash percettivo* (dHash a 64 bit) + distanza di Hamming | bloccato o "è questo?" |
| Stesso soggetto, foto diversa | somiglianza del titolo (`pg_trgm`) + tag in comune | suggerimento mentre scrivi |
| Ciò che sfugge | `merge_items()` sposta voti e tag sull'originale | a mano |

### Punteggi

- Ogni voto è salvato grezzo (`score` + `scale`) e normalizzato su 1–10: `1 + 9·(score−1)/(scale−1)`.
- **% che lo conosce** = quota di voti 4 o 5.
- La classifica usa una **media bayesiana** (con pochi voti tende a 5,5), così una proposta
  con un solo voto da 5 non finisce in cima.

### Privacy

- Nessun nome, email o account: solo un ID anonimo per browser.
- Il profilo è facoltativo; le statistiche per regione ed età (`item_stats_by_region`,
  `item_stats_by_age`) mostrano solo gruppi con **almeno 10 votanti**; la word cloud
  per regione (`item_cloud_by_region`) mostra una proposta da **almeno 5 votanti** della regione.
- I video sono incorporati con `youtube-nocookie.com`.

### Anti-spam

- **Captcha invisibile** ([Cloudflare Turnstile](https://www.cloudflare.com/products/turnstile/)):
  scatta solo quando un browser nuovo riceve la sua identità anonima. Cloudflare rilascia un token,
  Supabase lo verifica con la secret key (che sta solo su Supabase): senza token valido niente
  identità, quindi niente voti né proposte. Le persone di solito non vedono nulla.
- Supabase limita le nuove identità anonime per indirizzo IP.
- Ogni utente può fare al massimo 20 proposte al giorno.

In locale (`localhost`) il sito usa la chiave di prova di Cloudflare, che Supabase rifiuta:
per sviluppare usa un browser dove hai già giocato, che ha già la sua identità.

### Moderazione

Le proposte sono pubblicate subito. Con **3 segnalazioni** da utenti diversi vengono
nascoste automaticamente, in attesa di revisione.

## Struttura del progetto

```
index.html            il cabinato: insegna, schermo, pulsantiera
style.css             tema arcade (fuori tricolore, dentro pixel bianco e nero)
app.js                logica: voto, proposte, duplicati, classifica, profilo
i18n.js               paese e lingua: testi, mappa pixel, scelta del paese
countries/            un file per paese (testi, mappa) + elenco dei paesi
gr/, it/              link brevi ai paesi
config.js             URL e chiave pubblica di Supabase
supabase/schema.sql   tabelle, regole di sicurezza, viste, funzioni
```

## Farlo girare in locale

```bash
python3 -m http.server 8000
# poi apri http://localhost:8000
```

## Usare un tuo progetto Supabase

1. Crea un progetto su [supabase.com](https://supabase.com) (il piano gratuito basta).
2. **SQL Editor** → incolla `supabase/schema.sql` → *Run* (si può rieseguire senza perdere dati).
3. **Authentication → Sign In / Providers** → attiva *Allow anonymous sign-ins*.
4. **Project Settings → API Keys** → copia URL e *Publishable key* in `config.js`.
5. *(Anti-spam, facoltativo)* Crea un widget **Turnstile** su Cloudflare in modalità *Invisible*,
   metti la **site key** in `config.js` (`TURNSTILE_SITE_KEY`), pubblica il sito e solo dopo
   attiva **Authentication → Attack Protection → Captcha** su Supabase con la **secret key**.

### Amministrazione (dal SQL Editor)

```sql
-- ripubblicare una proposta nascosta
update public.items set approved = true where id = 42;

-- unire un duplicato nell'originale (sposta voti e tag)
select public.merge_items(<id_duplicato>, <id_originale>);

-- chi conosce cosa, per regione
select i.title, s.region, s.pct_known, s.votes
from public.item_stats_by_region s join public.items i on i.id = s.item_id
order by i.title, s.pct_known desc;
```

## Prossimi passi

- [x] Captcha invisibile (Cloudflare Turnstile)
- [x] Word cloud di ciò che conoscono gli italiani, anche regione per regione
- [ ] Pagina statistiche per regione ed età
- [x] Secondo paese di prova: Grecia (testi da far rileggere a una persona madrelingua)
- [ ] Altri paesi; riconoscimento automatico del paese dalla rete (Cloudflare) invece che dalla lingua del browser
- [ ] Riconoscimento dello stesso soggetto in foto diverse (embedding + `pgvector`)

## Crediti

Font: [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) e
[VT323](https://fonts.google.com/specimen/VT323) da Google Fonts (licenza OFL).
I contenuti caricati appartengono ai rispettivi autori.
