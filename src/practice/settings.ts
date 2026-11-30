/** The practice settings (Settings → Practice), kept in localStorage like the other settings. */
import { effect, signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';

/** word: the word first, the meaning to recall; meaning: the reverse; mixed: the two in turn. */
export const DIRECTIONS = ['word', 'meaning', 'mixed'] as const;
export type Direction = (typeof DIRECTIONS)[number];
export const CARD_COUNTS = [10, 20, 30, 50] as const;
export const DEFAULT_CARDS = 20;

const storedDirection = readStored('hilight-practice-direction');
export const practiceDirection = signal<Direction>(DIRECTIONS.includes(storedDirection as Direction) ? (storedDirection as Direction) : 'word');
/** Show a sentence with the word on the card. */
export const practiceSentence = signal(readStored('hilight-practice-sentence') !== 'off');
const storedCards = Number(readStored('hilight-practice-cards'));
export const practiceCards = signal<number>(CARD_COUNTS.includes(storedCards as never) ? storedCards : DEFAULT_CARDS);
/** On: a correct answer from the last box marks the word known. Off by default. */
export const practiceSetsLevel = signal(readStored('hilight-practice-sets-level') === 'on');

/** Saved phrases in practice: after the words, mixed in with them (in turn), or not at all. */
export const PHRASE_ORDERS = ['after', 'mixed', 'off'] as const;
export type PhraseOrder = (typeof PHRASE_ORDERS)[number];
export const PRACTICE_PHRASES_KEY = 'hilight-practice-phrases';
const storedPhrases = readStored(PRACTICE_PHRASES_KEY);
export const practicePhrases = signal<PhraseOrder>(PHRASE_ORDERS.includes(storedPhrases as PhraseOrder) ? (storedPhrases as PhraseOrder) : 'after');

effect(() => void writeStored('hilight-practice-direction', practiceDirection.value));
effect(() => void writeStored(PRACTICE_PHRASES_KEY, practicePhrases.value));
effect(() => void writeStored('hilight-practice-sentence', practiceSentence.value ? 'on' : 'off'));
effect(() => void writeStored('hilight-practice-cards', String(practiceCards.value)));
effect(() => void writeStored('hilight-practice-sets-level', practiceSetsLevel.value ? 'on' : 'off'));

/**
 * The cards of a session from the due words and the due phrases, each in its
 * own order: the phrases after all the words, or the two in turn (a word,
 * then a phrase) until one runs out, or the words alone.
 */
export function mixCards<T>(words: readonly T[], phrases: readonly T[], order: PhraseOrder): T[] {
  if (order === 'off') return [...words];
  if (order === 'after') return [...words, ...phrases];
  const out: T[] = [];
  for (let i = 0; i < Math.max(words.length, phrases.length); i++) {
    if (i < words.length) out.push(words[i]!);
    if (i < phrases.length) out.push(phrases[i]!);
  }
  return out;
}

/** The direction of the card at `index` in a session (mixed: word first, then meaning first, in turn). */
export function cardDirection(direction: Direction, index: number): 'word' | 'meaning' {
  if (direction === 'mixed') return index % 2 === 0 ? 'word' : 'meaning';
  return direction;
}
