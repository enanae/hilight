/**
 * A guess at which field of a kind of note holds the word: the one whose cards most often give a word that the
 * language's dictionary has. The reader sees the guess with their own cards in it, and can choose another.
 */
import type { AnkiNote } from './read-package';
import { wordOnCard, type InDictionary } from './word-on-card';

export interface FieldScore {
  field: number;
  /** The share of the cards tried that give a word in the dictionary, 0..1. */
  share: number;
}

/** How many of a kind's notes are tried, spread over all of them. */
const TRIED = 60;
/** Fields this near the best are as good: the first of them is taken, as cards begin with the word. */
const AS_GOOD = 0.1;
/** Under this share no field is taken to hold words. */
export const LEAST_SHARE = 0.3;

export function scoreFields(fields: number, notes: readonly AnkiNote[], language: string, inDictionary: InDictionary): FieldScore[] {
  const step = Math.max(1, notes.length / TRIED);
  const sample = Array.from({ length: Math.min(TRIED, notes.length) }, (_, i) => notes[Math.floor(i * step)]!);
  return Array.from({ length: fields }, (_, field) => {
    const words = new Set<string>();
    for (const note of sample) {
      const found = wordOnCard(note.fields[field] ?? '', language, inDictionary);
      if (found.kind === 'word' && found.inDictionary) words.add(found.word);
    }
    // Different words only: a field that says "noun" on every card holds no words to learn.
    return { field, share: sample.length > 0 ? words.size / sample.length : 0 };
  });
}

export function guessWordField(scores: readonly FieldScore[]): FieldScore | null {
  const best = Math.max(0, ...scores.map(({ share }) => share));
  return best < LEAST_SHARE ? null : (scores.find(({ share }) => share >= best - AS_GOOD) ?? null);
}
