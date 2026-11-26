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

effect(() => void writeStored('hilight-practice-direction', practiceDirection.value));
effect(() => void writeStored('hilight-practice-sentence', practiceSentence.value ? 'on' : 'off'));
effect(() => void writeStored('hilight-practice-cards', String(practiceCards.value)));
effect(() => void writeStored('hilight-practice-sets-level', practiceSetsLevel.value ? 'on' : 'off'));

/** The direction of the card at `index` in a session (mixed: word first, then meaning first, in turn). */
export function cardDirection(direction: Direction, index: number): 'word' | 'meaning' {
  if (direction === 'mixed') return index % 2 === 0 ? 'word' : 'meaning';
  return direction;
}
