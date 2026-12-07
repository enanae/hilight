/**
 * How a message names what it is about (style guide part 9, shared parts SP1): "hermana: Learning" is about the word
 * "hermana" in the level Learning, and its Undo reads "Undo hermana"; "Marked 164 words Known" is undone as
 * "Undo 164 words".
 */
import type { LevelConfig } from '../levels/config';
import type { Level } from '../types';

/** "hermana: Learning" split at its colon, or null for a message that is not about one word. */
export function wordAndState(message: string): { word: string; state: string } | null {
  const at = message.indexOf(': ');
  if (at <= 0) return null;
  return { word: message.slice(0, at), state: message.slice(at + 2) };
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
