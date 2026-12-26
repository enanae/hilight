/** Other sentences of the open book with a marked phrase in them, for More examples in the phrase's panel. */
import { exampleQuality, fitsExample } from '../text/examples';
import { slicePauses } from '../reader/slices';
import type { PhrasePlace } from './also-seen';

/** Where the reader is: the phrase's sentence, and its section of the book. */
export interface ReadingPlace {
  sentence: string;
  sectionIndex: number;
}

/**
 * The places in the order they are shown: those already read, the latest first, then those to come (a reader is not told
 * more of the story than needed). Each sentence once, and never the one the reader is at.
 */
export function nearestFirst(places: readonly PhrasePlace[], here: ReadingPlace): PhrasePlace[] {
  const at = places.findIndex((place) => place.sectionIndex === here.sectionIndex && place.sentence === here.sentence);
  const next = places.findIndex((place) => place.sectionIndex > here.sectionIndex);
  const split = at >= 0 ? at : next >= 0 ? next : places.length;
  const seen = new Set([here.sentence]);
  return [...places.slice(0, split).reverse(), ...places.slice(split)].filter(({ sentence }) => !seen.has(sentence) && seen.add(sentence));
}

/** The first `most` places whose sentence is whole running text that an example shows uncut; null when aborted. */
export async function goodExamples(places: readonly PhrasePlace[], language: string, most: number, signal: AbortSignal): Promise<PhrasePlace[] | null> {
  const good: PhrasePlace[] = [];
  const pause = slicePauses();
  for (const place of places) {
    if (good.length === most) break;
    if (fitsExample(place.sentence, language) && exampleQuality(place.sentence, language) !== null) good.push(place);
    await pause();
    if (signal.aborted) return null;
  }
  return good;
}
