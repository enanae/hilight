/**
 * A word panel the reader has put together (Ane, 27 Dec 2026: "i prefer something like arrange the panel yourself"): what
 * is on it, where each thing stands and how it looks. Only the rules are here, nothing is drawn.
 *
 * - The word's own line: the word, the short definition and any buttons the reader wants there, in the reader's order; a
 *   button can also stand at the line's end. The article, the dictionary form and the reading belong to the word and are
 *   only there or not.
 * - Information that is shown for every word, under that line.
 * - Rows of buttons, last. What a button opens comes above them all, so that the buttons stay under the finger.
 *
 * The levels and Previous with Next are always there. Everything else can be taken away.
 */

/** Information that a button opens, or that is shown for every word. */
export type InfoId = 'sentence' | 'definitions' | 'times';
export type ButtonId = InfoId | 'more' | 'fix' | 'list' | 'page' | 'ignore' | 'listen' | 'levels' | 'moves' | 'close';

/** What does something with the word or goes somewhere, and can be found under "More about this word". */
export type ActionId = 'listen' | 'fix' | 'list' | 'page' | 'ignore';

/** Only an icon, only words, or both. The levels as an icon are their colours on "Aa", and the moves are arrows. */
export type ButtonLook = 'icon' | 'text' | 'large';

/** Where an icon stands in a row that has nothing but icons, which does not fill the panel's width. */
export type Side = 'start' | 'end';

export interface PanelButton {
  id: ButtonId;
  look: ButtonLook;
  /** In the centre when absent. */
  side?: Side;
}

/** Beside the word, on a line of its own under it, or behind a button until the reader asks for it. */
export type DefinitionPlace = 'beside' | 'below' | 'asked';

/** Any button but the levels and the moves, which are pressed all the time and stay where the thumb is. */
export type LineButtonId = Exclude<ButtonId, 'levels' | 'moves'>;

export interface LineButton {
  id: LineButtonId;
  look: ButtonLook;
  /** At the line's end, whatever else is on the line; else in its place in the order. */
  side?: 'end';
}

export type LinePart = { id: 'word' } | { id: 'definition'; place: DefinitionPlace } | LineButton;

/** 0 small, 1 usual, 2 larger, 3 largest. */
export type LetterSize = 0 | 1 | 2 | 3;

export interface PanelArrangement {
  wordSize: LetterSize;
  /** The definition, the information and the names on the buttons. */
  textSize: LetterSize;
  line: readonly LinePart[];
  article: boolean;
  /** The dictionary form, and what a dictionary prints after it. */
  form: boolean;
  /** How the word is read: kana, pinyin. */
  reading: boolean;
  always: readonly InfoId[];
  rows: readonly (readonly PanelButton[])[];
}

/** The reader has picked HiLight's own panel, in one language or in all. */
export const HILIGHTS_OWN = 'hilight';
export type ChosenPanel = PanelArrangement | typeof HILIGHTS_OWN;

/** One panel for every language, and those the reader chose for one language only. */
export interface StoredArrangements {
  all?: ChosenPanel;
  only?: Readonly<Record<string, ChosenPanel>>;
}

const INFO: readonly InfoId[] = ['sentence', 'definitions', 'times'];
const BUTTONS: readonly ButtonId[] = [...INFO, 'more', 'fix', 'list', 'page', 'ignore', 'listen', 'levels', 'moves', 'close'];
const ALWAYS_THERE: readonly ButtonId[] = ['levels', 'moves'];
/** What "More about this word" opens besides information: a button for each of these that is not on the panel. */
const UNDER_MORE: readonly ActionId[] = ['listen', 'fix', 'list', 'page', 'ignore'];
/** The first row with one of these begins the lighter foot of the panel. */
const FOOT: readonly ButtonId[] = ['levels', 'moves', 'close'];
const LOOKS: readonly ButtonLook[] = ['icon', 'text', 'large'];
const PLACES: readonly DefinitionPlace[] = ['beside', 'below', 'asked'];

const isInfo = (id: ButtonId): id is InfoId => (INFO as readonly ButtonId[]).includes(id);

export function isOnPanel(panel: PanelArrangement, id: ButtonId): boolean {
  return (isInfo(id) && panel.always.includes(id)) || panel.line.some((part) => part.id === id) || panel.rows.some((row) => row.some((button) => button.id === id));
}

/** What "More about this word" brings: everything about the word that has no place on the panel. */
export function underMore(panel: PanelArrangement): { info: InfoId[]; buttons: ActionId[] } {
  const missing = <T extends ButtonId>(ids: readonly T[]) => ids.filter((id) => !isOnPanel(panel, id));
  return { info: missing(INFO), buttons: missing(UNDER_MORE) };
}

/** What stands on the word's own line, in order. The dictionary form has no place of its own: it follows the word. */
export type LineSlot = 'word' | 'form' | 'definition' | LineButton;

const LISTEN_BESIDE: LineButton = { id: 'listen', look: 'icon' };

/** The line from its start: HiLight's own order, or the reader's. The form stands after Listen where Listen is beside the word. */
export function lineOrder(panel: PanelArrangement | null): LineSlot[] {
  if (!panel) return ['word', LISTEN_BESIDE, 'form', 'definition'];
  const parts = panel.line.filter((part) => !isAtEnd(part));
  const order: LineSlot[] = parts.map((part) => (part.id === 'word' || part.id === 'definition' ? part.id : part));
  const afterWord = parts.findIndex((part) => part.id === 'word') + 1;
  if (panel.form) order.splice(parts[afterWord]?.id === 'listen' ? afterWord + 1 : afterWord, 0, 'form');
  return order;
}

const isAtEnd = (part: LinePart): boolean => 'side' in part && part.side === 'end';

/** The buttons at the end of the word's line. */
export const lineEnd = (panel: PanelArrangement): LineButton[] => panel.line.flatMap((part) => (part.id !== 'word' && part.id !== 'definition' && isAtEnd(part) ? [part] : []));

/** Where the definition stands; null when the reader has taken it away. */
export const definitionPlace = (panel: PanelArrangement): DefinitionPlace | null => panel.line.find((part) => part.id === 'definition')?.place ?? null;

/** The rows above the panel's foot, and those on it. */
export function rowsByPlace(panel: PanelArrangement): { above: PanelArrangement['rows']; foot: PanelArrangement['rows'] } {
  const first = panel.rows.findIndex((row) => row.some((button) => FOOT.includes(button.id)));
  return { above: panel.rows.slice(0, first), foot: panel.rows.slice(first) };
}

/** A row of icons alone does not fill the panel's width, so its icons have a side. */
export function hasOnlyIcons(row: readonly PanelButton[]): boolean {
  return row.every((button) => button.look === 'icon' && !ALWAYS_THERE.includes(button.id));
}

/** The arrangement for a book in this language; null for a reader who has made none, whose panel is HiLight's own. */
export function arrangementIn(stored: StoredArrangements, language: string): PanelArrangement | null {
  const chosen = stored.only?.[language] ?? stored.all ?? HILIGHTS_OWN;
  return chosen === HILIGHTS_OWN ? null : chosen;
}

/** Which books a panel is for. */
export type PanelScope = 'all' | 'language';

export const scopeIn = (stored: StoredArrangements, language: string): PanelScope => (stored.only?.[language] ? 'language' : 'all');

/** What is stored once the reader has chosen a panel, for books in this language only or for all of them. */
export function withPanel(stored: StoredArrangements, language: string, panel: PanelArrangement | null, scope: PanelScope): StoredArrangements {
  const chosen = panel ?? HILIGHTS_OWN;
  if (scope === 'language') return { ...stored, only: { ...stored.only, [language]: chosen } };
  const { [language]: _replaced, ...only } = stored.only ?? {};
  return { all: chosen, ...(Object.keys(only).length > 0 && { only }) };
}

/** What is stored after a backup is restored: the backup's panels, and those for languages it has none for. */
export function mergeArrangements(stored: StoredArrangements, restored: StoredArrangements): StoredArrangements {
  const only = { ...stored.only, ...restored.only };
  return { ...stored, ...restored, ...(Object.keys(only).length > 0 && { only }) };
}

/**
 * What is stored, as far as it makes a panel that can be used: an arrangement from another version of HiLight, or one
 * without the levels or the moves, is left out, and the reader then has HiLight's own panel.
 */
export function readArrangements(value: unknown): StoredArrangements {
  if (!isRecord(value)) return {};
  const all = readChosen(value.all);
  const only = Object.entries(isRecord(value.only) ? value.only : {}).flatMap(([language, one]) => {
    const read = readChosen(one);
    return read ? [[language, read] as const] : [];
  });
  return { ...(all && { all }), ...(only.length > 0 && { only: Object.fromEntries(only) }) };
}

const readChosen = (value: unknown): ChosenPanel | null => (value === HILIGHTS_OWN ? HILIGHTS_OWN : readArrangement(value));

function readArrangement(value: unknown): PanelArrangement | null {
  if (!isRecord(value) || !Array.isArray(value.line) || !Array.isArray(value.always) || !Array.isArray(value.rows)) return null;
  const line = value.line.map(readLinePart);
  const rows = value.rows.map((row: unknown) => (Array.isArray(row) ? row.map(readButton) : [null]));
  if (line.includes(null) || rows.some((row) => row.length === 0 || row.includes(null)) || !value.always.every((id: unknown) => INFO.includes(id as InfoId))) return null;
  const panel: PanelArrangement = {
    wordSize: readSize(value.wordSize),
    textSize: readSize(value.textSize),
    line: line as LinePart[],
    article: value.article !== false,
    form: value.form !== false,
    reading: value.reading !== false,
    always: value.always as InfoId[],
    rows: rows as PanelButton[][],
  };
  return canBeUsed(panel) ? panel : null;
}

/** Each thing once, and the word, the levels and the moves there. */
function canBeUsed(panel: PanelArrangement): boolean {
  const ids: string[] = [...panel.line.map((part) => part.id), ...panel.always, ...panel.rows.flat().map((button) => button.id)];
  return new Set(ids).size === ids.length && ['word', ...ALWAYS_THERE].every((id) => ids.includes(id));
}

function readButton(value: unknown): PanelButton | null {
  if (!isRecord(value) || !BUTTONS.includes(value.id as ButtonId) || !LOOKS.includes(value.look as ButtonLook)) return null;
  const side = value.side === 'start' || value.side === 'end' ? value.side : undefined;
  return { id: value.id as ButtonId, look: value.look as ButtonLook, ...(side && { side }) };
}

function readLinePart(value: unknown): LinePart | null {
  if (!isRecord(value)) return null;
  if (value.id === 'word') return { id: 'word' };
  if (value.id === 'definition') return PLACES.includes(value.place as DefinitionPlace) ? { id: 'definition', place: value.place as DefinitionPlace } : null;
  const button = readButton(value);
  if (!button || button.id === 'levels' || button.id === 'moves') return null;
  return { id: button.id, look: button.look, ...(button.side === 'end' && { side: 'end' as const }) };
}

const readSize = (value: unknown): LetterSize => (value === 0 || value === 2 || value === 3 ? value : 1);

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
