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

const EARLIER_LISTS: Readonly<Record<string, readonly ((today: Usual) => Usual)[]>> = {
  // There was no Arabic list before 23 Dec 2026.
  ar: [() => new Map()],
  ru: [russianBefore24Dec],
};

/** The number of the language's list today: how many earlier ones there were. */
export const usualListNumber = (language: string): number => EARLIER_LISTS[language]?.length ?? 0;

/** The language's list when it had this number. */
export const usualListAt = (language: string, number: number, today: Usual): Usual => EARLIER_LISTS[language]?.[number]?.(today) ?? today;
