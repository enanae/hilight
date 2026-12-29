/**
 * How a message names what it is about (style guide part 9, shared parts SP1): "hermana: Learning" is about the word
 * "hermana" in the level Learning, and its Undo reads "Undo hermana"; "Marked 164 words Known" is undone as
 * "Undo 164 words".
 */
import type { LevelConfig } from '../levels/config';
import type { Level } from '../types';

/** What a correction did to a word, said as the end of a full sentence: "Albus is now one word" (Ane, 8 Dec). */
const CORRECTION_SAID = /^(.+?) (is now one word|is no longer one word|is now looked up as it is written, but only here|now has its own level|is no longer split|is no longer ignored)$/u;

/** Begins what is said of an undone change that is not about one word; its colon does not follow a word. */
const TAKEN_BACK = 'Taken back: ';

/**
 * "hermana: Learning" split at its colon, or a correction's sentence ("Albus is now one word") split before what
 * happened, or null for a message that is not about one word. `joiner` is what stands between the two.
 */
export function wordAndState(message: string): { word: string; state: string; joiner: string } | null {
  if (message.startsWith(TAKEN_BACK)) return null;
  const said = CORRECTION_SAID.exec(message);
  if (said) return { word: said[1]!, state: said[2]!, joiner: ' ' };
  const at = message.indexOf(': ');
  if (at <= 0) return null;
  return { word: message.slice(0, at), state: message.slice(at + 2), joiner: ': ' };
}

/** A count of words in the message ("164 words", "1 word"), or null. */
function wordCount(message: string): string | null {
  return /(\d[\d,.  ]*\d|\d) (words?)\b/.exec(message)?.slice(1, 3).join(' ') ?? null;
}


/** Past this many letters a word in an Undo is shortened, so the button keeps its words whole beside the message. */
const NAME_MAX = 10;

/** A word or phrase as an Undo names it: "hermana", "Sin darse…". */
function shortName(word: string): string {
  const letters = [...word];
  return letters.length > NAME_MAX ? `${letters.slice(0, NAME_MAX - 1).join('').trimEnd()}…` : word;
}

/** What an Undo for this message takes back, for its label: the word, else the count of words, else nothing. */
function undoName(message: string): string {
  const word = wordAndState(message)?.word;
  return word ? shortName(word) : (wordCount(message) ?? '');
}

/** The label of the Undo for this message: "Undo hermana", "Undo 164 words", "Undo Sin decir…", or "Undo" alone. */
export function undoLabel(message: string): string {
  const name = undoName(message);
  return name ? `Undo ${name}` : 'Undo';
}

/** Where a level's name first stands in the text, as a whole word (or words), or -1. */
function nameAt(text: string, name: string): number {
  const escaped = name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.toLowerCase().search(new RegExp(`(?<!\\p{L})${escaped}(?!\\p{L})`, 'u'));
}

/**
 * The level a message is about ("hermana: Learning", "Marked 164 words Known, 2 Learning kept"): the level named first
 * in what happened, or null.
 */
export function levelInMessage(message: string, levels: LevelConfig): Level | null {
  const state = wordAndState(message)?.state ?? message;
  let first: { id: Level; at: number } | null = null;
  for (const level of levels) {
    const at = nameAt(state, level.name);
    if (at >= 0 && (first === null || at < first.at)) first = { id: level.id, at };
  }
  return first?.id ?? null;
}

/**
 * What the message line says once Undo has taken a change back (motion round 9, 2B: 42 of 66 readers): "casa: back to
 * Unknown" when the level it went back to is known (`backTo`), else the message's word and state taken back, else the
 * message itself. It stays until the reader's next step, with × and no button, so a second press finds nothing to undo
 * again by mistake.
 */
export function undoneMessage(message: string, backTo?: string): string {
  const said = wordAndState(message);
  if (said && backTo) return `${said.word}: back to ${backTo}`;
  if (said && said.joiner === ': ') return `Undid ${said.state} for ${said.word}.`;
  return `${TAKEN_BACK}${message}`;
}

/** From this many letters on, a message beside a button runs down a phone's screen in a narrow column. */
const LONG_MESSAGE = 80;

/** Whether a message is so long that its button stands under it, and the words get the line's whole width. */
export function isLongMessage(text: string): boolean {
  return text.length > LONG_MESSAGE;
}
