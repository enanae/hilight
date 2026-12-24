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
const russianBefore24Dec = (today: Usual): Usual => {
  const before = new Map([...today].filter(([spelling]) => !RUSSIAN_SINCE_24_DEC.includes(spelling)));
  return before.set('чаще', 'чаща');
};

/** The Swedish spellings the list named no word for before 24 Dec 2026 (skydd "protection" was a form of sky, son "son" of so "sow"). */
const SWEDISH_SINCE_24_DEC = `
  andas anförande antagande avlägsna avslöjande avundsjuka bakomliggande banan beaktande bemötande berättigande
  beslutsfattande betydande betänkande blivande bot botten bredd brons brottas bubbla byggande böter dags dans data
  dator designer dominans dricks eko erbjudande erfaren erkännande farao fasad fett flytt format framförande
  framstående frihetsberövande fästa följd fördömande föreläggande företagande förfogande förhärligande förhör
  förordnande förs förtydligande förverkande genomförande genomgående gifta gifter glädjas godkännande golf granne
  grevinna grov grunda grävande gudinna gången gås het heta historiker införande ingripande kapten kassa katt klara
  klargörande kläder knep koks konstaterande kors krama kunnande körs leende lopp lyckas lyfta läcker lägg maskerad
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
const swedishBefore24Dec = (today: Usual): Usual => new Map([...today].filter(([spelling]) => !SWEDISH_SINCE_24_DEC.includes(spelling)));

const EARLIER_LISTS: Readonly<Record<string, readonly ((today: Usual) => Usual)[]>> = {
  // There was no Arabic list before 23 Dec 2026.
  ar: [() => new Map()],
  ru: [russianBefore24Dec],
  sv: [swedishBefore24Dec],
};

/** The number of the language's list today: how many earlier ones there were. */
export const usualListNumber = (language: string): number => EARLIER_LISTS[language]?.length ?? 0;

/** The language's list when it had this number. */
export const usualListAt = (language: string, number: number, today: Usual): Usual => EARLIER_LISTS[language]?.[number]?.(today) ?? today;
