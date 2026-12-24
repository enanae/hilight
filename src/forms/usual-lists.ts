/**
 * The lists of usual words that readers had before today's (usual.ts), where a list was changed after a version was
 * published. The list decides which word a spelling follows, and so whose level it shows: with the first Arabic list
 * (23 Dec 2026), 219 spellings went over to another word, and one the reader had marked without opening its definition
 * would have been shown as Unknown after the update. So the words a reader has marked stay with the word they followed
 * before (app/keep-shown-levels.ts), and for that the earlier list has to be known.
 *
 * WHEN YOU CHANGE A LIST, add a function here at the end of its language's row, and the new fingerprint to
 * tests/usual-lists.test.ts, which fails until then. The function gives the list as it was, from today's: undo your
 * change on a copy. Changes made between two published versions can share one function.
 */
type Usual = ReadonlyMap<string, string>;

/** The Russian spellings the list named no word for, or another one, before 24 Dec 2026 (строгая "strict" was строгать "to plane"). */
const RUSSIAN_SINCE_24_DEC = [
  'бухая', 'вещая', 'витая', 'заезжая', 'какая', 'личной', 'некая', 'нищая', 'округ', 'округе', 'округу', 'порой',
  'приезжая', 'проезжая', 'скупая', 'строгая', 'хворая', 'хромая',
];

/** The Swedish spellings the list named no word for before 24 Dec 2026 (skydd "protection" was a form of sky, son "son" of so "sow"). */
const SWEDISH_SINCE_24_DEC = `
  andas anförande antagande avlägsna avslöjande avundsjuka bakomliggande banan beaktande bemötande berättigande
  beslutsfattande betydande betänkande blivande bot botten bredd brons brottas bubbla byggande böter dags dans data
  dator designer dominans dricks eko erbjudande erfaren erkännande farao fasad fett flytt format framförande
  framstående frihetsberövande fästa följd fördömande föreläggande företagande förfogande förhärligande förhör
  förordnande förs förtydligande förverkande genomförande genomgående gifta gifter glädjas godkännande golf granne
  grevinna grov grunda grävande gudinna gången gås het heta historiker införande ingripande kapten kassa katt klara
  klargörande kläder knep koks konstaterande kors krama kunnande körs leende lopp lyckas lyfta lägg maskerad
  matte meddelande medelålders medgivande misslyckande misstroende mogna mognad mos motsatt mottagande mätta månen
  mått nedslående nämnd närmande ofredande omgifte omhändertagande omnämnande ordnar orättvisa parad parkering
  pastor peppar planet politiker prinsessa påstående race radar rang raps redo rike ruttna rättfärdiga rättvisa
  rådande rådde rån råna rök sax skeende skiljas skott skrapa skumma skydd skydda skära skärps sköterska slakt slips
  snor son spana spetälska stackars strida strävan studerande stöds stötta svans svartsjuka svält synas syns sätts
  sår sås sökande tekniker tillkännagivande trä trädde träna tvungen tyckas täcka täcke tänk tänkande tävlande
  underhåll uppförande upphävande uppmärksamma upprätta upprättande upprätthållande uppträdande uteslutande
  utförande utmärkt utnyttjande utseende uttalande uttrycks vakna vana verkningar verkningarna vrede väljare
  välkomnande väninna värma växlar vållande yrkande yttrande ägande åtagande återinförande återseende överdriven
  övervägande
`.trim().split(/\s+/);

/** The Italian spellings the list named no word for before 24 Dec 2026 (sole "sun" was a form of solo "alone", prodotto "product" of produrre). */
const ITALIAN_SINCE_24_DEC = `
  accetto accusa agente aggiunta alba allarmante allegato alternativa amante amare assistente attesa attestato
  attore attrice avanzata bandito basato battuta bimbo botte brama brevemente brillante bucato caduta calma cantante
  capita caratteristica cattura cavolo censura chimica classica clinica collega comandante compagna compagne
  comparsa competente componente compromesso comunicato concordato condanna condotta conferma conquista consegna
  conseguente conserva consolato conta conte contenuto contesa convincente coperta coperte copia corrente corretto
  corsa corse corto crescente critica cuba cucina dai danno data date dati dea dee delitto denominato denuncia
  desidero destra detenuto dettato dia dinamica dipendente dipinto direttiva dirigente disciplina disfatta diverse
  divisa dominante dritto edilizia elettronica emigrato ero espresso etica fabbricato fame fatti ferita ferite
  ferito fertilizzante fidanzata fidanzato figlia fila filmato firma fisica folle formula galla gatto giunta giurato
  imboscata impegnato impiegato imposta imputato incredibilmente indagato indulto informatica informativa insegnante
  intesa intitolato intuito legato letto leva logica manca mandato manifesta marchese marcia marino matematica
  meccanica merita messa minimo modifica mole morso mosca mossa narrativa nato negoziato neo nomina nonna nonno nota
  nove novella offesa operai ottica padrone partita partite passa peggio perdono perito pesca pianto poetica
  polemica politica pontificato portata portiere porto posa posata posate posta poste potente pratica prima
  principessa prodotto promessa pronuncia proposta protesta prova pulizia punta puntata puramente puro quadrato
  raccolta raccomandata ragazza ragazzina ragazzino ragazzo rappresentante recita regia regina regola regolarmente
  replica riassunto richiamo richiesta ricordo ricorso rimpianto rinuncia riso rotta rotte rovina sale san scelta
  scomparsa sconfitta scoperta scossa seguente sete signora signore situato so soldi sole solitamente sopravvissuto
  sorgente sorpresa sorriso sorte sparse spesa spia spinta sposa sposi statistica stia sveglia svizzera svolta
  taglia tematica tenente tesi tessuto testa tinta tipico torre torta tortura traccia tratta trattato tutela udito
  vale valuta vapore vedova velo venti verifica veste vestito viola visita vivente volante zia
`.trim().split(/\s+/);
/** The French spellings the list named no word for before 24 Dec 2026 (fumée "smoke" was a form of fumer, réfugié "refugee" of réfugier). */
const FRENCH_SINCE_24_DEC = `
  abonné allié aperçu avancée avions blindé bordée bouchée censure coiffeur coiffeuse comprimé compromis coordonnée
  cornée directrice données droite déchet défilé délégué démenti dérivé détenu employé expatrié faits fessée fiancé
  fiancée fondue foulée frappé frite fumée gelée habitué immigré insurgé jetée jetées juré nièce ottoman partis
  portée portées poussée poussées produits préjugé raccourci rangée recommandé renommée revenu réfugié résumé teint
  teinte teintes tracé tranchée vernis écrits émigré énoncé équipée équipées étendue
`.trim().split(/\s+/);
/** The Portuguese spellings the list named no word for before 24 Dec 2026 (imposto "tax" was a form of impor, ruído "noise" of ruir). */
const PORTUGUESE_SINCE_24_DEC = `
  achado achados aliado aposentado arguido atestado calçada certificado comprimido comunicado comunicados convidado
  ditado empregada empregadas empregado enunciado ferida feridas ferido imposto jurado licenciado mandado mandados
  meado meados namorada namorado penteado pressuposto refugiado reinado resfriado ruído traçado traçados vestido
`.trim().split(/\s+/);

/** Today's list without the spellings added since. */
const before = (added: readonly string[]) => (today: Usual): Usual => new Map([...today].filter(([spelling]) => !added.includes(spelling)));

const EARLIER_LISTS: Readonly<Record<string, readonly ((today: Usual) => Usual)[]>> = {
  // There was no Arabic list before 23 Dec 2026.
  ar: [() => new Map()],
  // чаще "more often" was a form of чаща "thicket".
  ru: [(today) => new Map(before(RUSSIAN_SINCE_24_DEC)(today)).set('чаще', 'чаща')],
  sv: [before(SWEDISH_SINCE_24_DEC)],
  it: [before(ITALIAN_SINCE_24_DEC)],
  fr: [before(FRENCH_SINCE_24_DEC)],
  pt: [before(PORTUGUESE_SINCE_24_DEC)],
};

/** The number of the language's list today: how many earlier ones there were. */
export const usualListNumber = (language: string): number => EARLIER_LISTS[language]?.length ?? 0;

/** The language's list when it had this number. */
export const usualListAt = (language: string, number: number, today: Usual): Usual => EARLIER_LISTS[language]?.[number]?.(today) ?? today;

/**
 * The number of the list from which on a participle's agreeing forms follow its verb (participle-rows.ts): with the
 * earlier ones, Italian "considerata" followed considerato.
 */
const PARTICIPLES_UNDER_VERBS_SINCE: Readonly<Record<string, number>> = { it: 1, fr: 1, pt: 1 };

/** Whether participles followed their verb when the language's list had this number. */
export const participlesUnderVerbsAt = (language: string, number: number): boolean => number >= (PARTICIPLES_UNDER_VERBS_SINCE[language] ?? 0);
