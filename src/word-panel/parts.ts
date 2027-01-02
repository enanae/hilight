/**
 * What a word panel can hold. One panel serves words and phrases, and a part that has nothing to say about one of the two
 * is left out there. Two rules hold for every part: it is a button only when a press does or shows something, and what
 * there is to read can also be shown in full.
 */

/**
 * How a part looks: a button with an icon, its name, or both; `short`, a button that already says the most important
 * thing; `line`, written out with the word; `full`, everything there is to read, in a row of its own.
 */
export type Look = 'icon' | 'name' | 'both' | 'short' | 'line' | 'full';
export type ButtonLook = Exclude<Look, 'line' | 'full'>;
export type Kind = 'word' | 'phrase';

interface Part {
  /** The least room a button needs in each of its looks, in px, with its text on two lines at most. Measured in the browser. */
  buttons: Partial<Record<ButtonLook, number>>;
  /** There is something to read, so it can be shown in full. */
  reads?: true;
  /** It can be written out with the word. */
  onLine?: true;
  /** It cannot be taken away, and it never stands on the word's line: it is pressed all the time. */
  fixed?: true;
  /** The first row with one of these begins the lighter foot of the panel. */
  foot?: true;
  /** For words only, or for phrases only. */
  only?: Kind;
  /** An icon that has words or a number on it, and so gets wider with the letters. */
  wideIcon?: true;
}

const ICON = 46;
const button = (name: number, both: number, icon = ICON): Part['buttons'] => ({ icon, name, both });

export const PARTS = {
  levels: { buttons: { icon: 118, name: 270 }, fixed: true, foot: true, wideIcon: true },
  previous: { buttons: { icon: 44, name: 84 }, fixed: true, foot: true, wideIcon: true },
  next: { buttons: { icon: 80, name: 134 }, fixed: true, foot: true, wideIcon: true },
  close: { buttons: button(76, 100), foot: true },
  more: { buttons: button(118, 164) },
  sentence: { buttons: button(112, 172), reads: true },
  definitions: { buttons: button(116, 168, 68), reads: true, only: 'word' },
  forms: { buttons: { ...button(84, 130), short: 155 }, reads: true, only: 'word' },
  family: { buttons: { ...button(114, 176), short: 109 }, reads: true, only: 'word' },
  history: { buttons: { ...button(90, 140), short: 117 }, reads: true, only: 'word' },
  note: { buttons: button(78, 122), reads: true, only: 'word' },
  inPhrase: { buttons: button(120, 146), reads: true, only: 'word' },
  examples: { buttons: button(110, 162), reads: true, only: 'phrase' },
  wordByWord: { buttons: button(100, 160), reads: true, only: 'phrase' },
  lists: { buttons: button(72, 110), only: 'word' },
  vocabulary: { buttons: button(114, 154) },
  fix: { buttons: button(72, 100), only: 'word' },
  ignore: { buttons: button(64, 96) },
  edit: { buttons: button(72, 122) },
  listen: { buttons: button(68, 96) },
  word: { buttons: {}, fixed: true },
  definition: { buttons: button(110, 162), reads: true, onLine: true },
  article: { buttons: {}, reads: true, onLine: true, only: 'word' },
  dictionaryForm: { buttons: { icon: ICON }, reads: true, onLine: true, only: 'word' },
  wordParts: { buttons: { icon: ICON }, reads: true, onLine: true, only: 'word' },
  times: { buttons: { icon: 68 }, reads: true, onLine: true, only: 'word' },
  phraseTimes: { buttons: { icon: 68 }, reads: true, onLine: true, only: 'phrase' },
  pattern: { buttons: {}, reads: true, onLine: true, only: 'phrase' },
} as const satisfies Record<string, Part>;

export type PartId = keyof typeof PARTS;

export const part = (id: PartId): Part => PARTS[id];
export const isPart = (id: unknown): id is PartId => typeof id === 'string' && Object.hasOwn(PARTS, id);

/** Every look a part can have. */
export function looksOf(id: PartId): Look[] {
  const { buttons, reads, onLine } = part(id);
  // The definition is short: written out with the word, it is shown in full already.
  return [...(Object.keys(buttons) as ButtonLook[]), ...(reads && id !== 'definition' ? (['full'] as const) : []), ...(onLine ? (['line'] as const) : [])];
}

/** Under More, and between things shown in full, the definition stands as they do, though it is not offered as a look of its own. */
export const canBeInFull = (id: PartId): boolean => part(id).reads === true;
export const isButton = (look: Look): look is ButtonLook => look !== 'line' && look !== 'full';
export const canStandOnLine = (id: PartId): boolean => !part(id).fixed;
/** What can stand under "More about this word". Without More and Close there, the reader always finds the way back. */
export const canStandUnderMore = (id: PartId): boolean => !part(id).fixed && id !== 'more' && id !== 'close';
export const isFor = (id: PartId, kind: Kind): boolean => (part(id).only ?? kind) === kind;
