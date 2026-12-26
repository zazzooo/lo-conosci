// Italia: versione di riferimento. Ogni paese nuovo copia questo file e traduce
// TUTTE le chiavi (quelle mancanti ricadono sull'italiano).
// Le chiavi che finiscono in "Html" contengono markup; le liste [uno, tanti] sono plurali.
export default {
  code: 'IT',
  lang: 'it',
  flag: '🇮🇹',
  name: 'Italia',
  map: null, // lo stivale è già disegnato in index.html

  strings: {
    title: 'Lo conosci?',
    description: 'Cosa conoscono davvero tutti gli italiani? Vota meme, personaggi, eventi e programmi TV.',
    taglineHtml: 'Cosa conoscono davvero <em>tutti</em> gli italiani',

    // Vota
    question: 'Quanto lo conosci?',
    score1: 'Mai visto',
    score2: 'Forse',
    score3: 'Mi dice qualcosa',
    score4: 'Lo conosco',
    score5Html: 'Benis&shy;simo',
    next: 'Prossimo →',
    report: 'Segnala',
    emptyHtml: '<p>Per ora non c\'è altro da votare 🎉</p><p>Aiuta il gioco: <a href="#" data-goto="proponi">proponi qualcosa</a> che secondo te conoscono tutti.</p>',
    prevVote: 'Avevi votato {b}. Hai cambiato idea? Il nuovo voto sostituisce il vecchio.',
    voteConfirmed: 'Voto confermato. ',
    voteChanged: 'Voto cambiato da {a} a {b}. ',
    result: 'Lo conosce il {pct}% di chi ha votato · media {avg}/10 su {votes}',
    votesIn: ['{n} voto', '{n} voti'],
    votesCount: ['{n} voto', '{n} voti'],
    voteSaved: 'Voto registrato!',
    voteFailed: 'Voto non salvato, riprova.',
    loadError: 'Errore nel caricamento. Riprova tra poco.',
    itemUnavailable: 'Proposta non disponibile.',
    mine: 'TUO',

    // Categorie (singolare sulla scheda, plurale nei filtri)
    cat_meme: 'Meme', cat_personaggio: 'Personaggio', cat_evento: 'Evento', cat_tv: 'Programma TV',
    cat_musica: 'Musica', cat_sport: 'Sport', cat_altro: 'Altro',
    f_all: 'Tutto', f_meme: 'Meme', f_personaggio: 'Personaggi', f_evento: 'Eventi', f_tv: 'TV',
    f_musica: 'Musica', f_sport: 'Sport', f_altro: 'Altro',

    // Proponi
    proposeTitle: 'Proponi qualcosa che conoscono tutti',
    typePhoto: 'Foto',
    typeVideo: 'Video YouTube',
    dropHint: 'Tocca per scegliere una foto',
    ytLabel: 'Link YouTube',
    whatLabel: 'Cos\'è?',
    whatPlaceholder: 'es. Ugo Fantozzi',
    descLabelHtml: 'Descrizione <small>(facoltativa)</small>',
    descPlaceholder: 'Due righe di contesto: da dove viene, perché è famoso…',
    catLabel: 'Categoria',
    tagLabelHtml: 'Tag <small>(fino a 5, premi Invio o virgola)</small>',
    tagPlaceholder: 'es. anni 90, cinema',
    tagMax: 'Massimo 5 tag',
    tagRemove: 'Rimuovi {t}',
    proposeHint: 'Usa solo contenuti che puoi condividere. Niente dati di persone non famose.',
    submit: 'Invia proposta',
    dupBlock: 'È già in gioco! Non puoi riproporlo, ma puoi votarlo:',
    dupMaybe: 'Forse esiste già? Se è uno di questi, votalo invece di riproporlo:',
    voteIt: 'Vota →',
    badImage: 'Formato immagine non supportato.',
    needPhoto: 'Scegli una foto.',
    badYoutube: 'Link YouTube non valido.',
    needTitle: 'Scrivi cos\'è (almeno 2 caratteri).',
    sending: 'Invio in corso…',
    existsGo: 'Esiste già! Ti portiamo a votarlo.',
    proposed: 'Grazie! La tua proposta è in gioco.',
    alreadyProposed: 'Questo contenuto è già stato proposto.',
    dailyLimit: 'Hai già fatto 20 proposte oggi, riprova domani.',
    unknownError: 'errore sconosciuto',
    sendFailed: 'Invio fallito: {msg}',

    // Classifica e word cloud
    hiscore: 'HIGH SCORES',
    cloudHeading: 'COSA CONOSCE L\'ITALIA',
    modeList: 'High scores',
    modeCloud: 'Word cloud',
    tagFilter: 'Tag: #{t} ',
    remove: 'rimuovi',
    boardFailed: 'Classifica non disponibile.',
    boardEmpty: 'Ancora nessun voto qui.',
    boardMeta: '{cat} · {avg}/10 · {votes}',
    regionLabel: 'Regione',
    wholeCountry: 'Tutta Italia',
    cloudCountry: ['{n} proposta votata in tutta Italia.', '{n} proposte votate in tutta Italia.'],
    cloudEmpty: 'Ancora nessun voto: inizia tu!',
    people: ['{n} persona', '{n} persone'],
    cloudRegion: '{region}: hanno votato {who} con questa regione nel profilo.',
    cloudRegionWait: '{region}: finora {who} con questa regione nel profilo. Una proposta compare qui quando almeno 5 di loro l\'hanno votata. ',
    setRegion: 'Indica la tua regione',
    cloudFailed: 'Word cloud non disponibile per ora. Riprova tra poco.',
    wordTitle: '{title}: lo conosce il {pct}% su {votes}',
    legendHtml: 'Più grande = lo conoscono in più. <span class="w-hi">Bianco</span> quasi tutti · <span class="w-mid">verde</span> tanti · <span class="w-lo">rosso</span> pochi. Tocca una parola per votarla.',

    // Perché
    aboutHtml: `<h2>Perche' "Lo conosci?"</h2>
<p>Ho creato questo gioco per rispondere a una domanda semplice: <strong>cosa accomuna davvero gli italiani?</strong></p>
<p>Viviamo in una società sempre più frammentata. Ognuno ha il suo feed, le sue serie, i suoi creator, i suoi meme. Gli algoritmi ci mostrano quello che già ci piace e, quasi senza accorgercene, finiamo ognuno nella propria bolla. I mezzi che arrivano a tutti sono sempre meno.</p>
<p>Eppure ci sono cose che, chissà come, conosciamo tutti. Fantozzi e la sua nuvoletta. La Pimpa. Le tagliatelle di nonna Pina. Non le abbiamo studiate a scuola e nessuno ce le ha imposte: sono arrivate da sole, passando di casa in casa e di generazione in generazione. Ho il sospetto che oggi siano proprio questi riferimenti pop, più di tante altre cose, a tenerci insieme: un linguaggio comune che ci fa capire al volo, da Bolzano a Palermo.</p>
<p><em>Lo conosci?</em> prova a disegnare la mappa di questo linguaggio. Ognuno propone qualcosa che secondo lui conoscono tutti, gli altri dicono quanto lo conoscono davvero. Non conta cosa è bello o importante: conta cosa è <strong>condiviso</strong>. Voto dopo voto viene fuori il ritratto di quello che ci unisce, sorprese comprese. Ci saranno cose che credevamo di tutti e invece no, e cose che credevamo dimenticate e invece sono ancora lì.</p>
<p>I risultati saranno di tutti: presto potrai esplorarli in una mappa regione per regione, per scoprire cosa conosce il resto d'Italia.</p>
<p>Quindi gioca, proponi, vota. E se ti va, dimmi da dove vieni e quanti anni hai: in forma anonima, solo per capire meglio chi conosce cosa.</p>
<p class="about-end">Scopriamolo insieme.</p>`,
    play: '▶ Gioca',
    proposeBtn: 'Proponi',

    // Pulsantiera
    tabVote: 'Vota',
    tabPropose: 'Proponi',
    tabBoard: 'Classifica',
    tabWhy: 'Perche\'',
    tabWhyAria: 'Perché questo gioco',
    profile: 'Profilo',
    countryAria: 'Cambia paese',
    countryTitle: 'In che paese giochi?',
    close: 'Chiudi',

    // Profilo
    profileTitle: 'Ci aiuti a capire chi conosce cosa?',
    profileHint: 'Facoltativo e anonimo: niente nome né email. Usiamo questi dati solo in forma aggregata (es. "lo conosce l\'80% dei lombardi"), mai per gruppi sotto le 10 persone.',
    yearLabel: 'Anno di nascita',
    genderLabel: 'Genere',
    g_donna: 'Donna', g_uomo: 'Uomo', g_nb: 'Non binario', g_na: 'Preferisco non dirlo',
    skip: 'Non ora',
    save: 'Salva',
    profileFailed: 'Profilo non salvato.',
    profileSaved: 'Grazie! Profilo salvato.',

    // Segnalazione
    reportTitle: 'Cosa non va?',
    r_dup: 'È un duplicato',
    r_inap: 'Contenuto inappropriato',
    r_copy: 'Violazione di copyright',
    r_other: 'Altro',
    notesLabelHtml: 'Note <small>(facoltative)</small>',
    cancel: 'Annulla',
    send: 'Invia',
    reportFailed: 'Segnalazione non inviata, riprova.',
    reportThanks: 'Grazie, la controlleremo.',

    // Connessione
    captchaFail: 'Verifica anti-bot non riuscita: ricarica la pagina.',
    captchaTimeout: 'Verifica anti-bot scaduta: ricarica la pagina.',
    connectFailed: 'Impossibile collegarsi. Riprova tra poco.',
  },
};
