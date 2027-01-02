/**
 * Every place a phrase is in a book (phrases/also-seen.ts placesInBook), found after the screen has drawn and in
 * slices, so that it never holds a panel up; null until found. A phrase found before shows its places at once. The
 * phrase panel's count and the phrase page's Context both use it, so the two always agree (Ane, 10 Dec).
 */
import { useEffect, useState } from 'preact/hooks';
import { placesBefore, placesInBook, type PhrasePlace } from '../../phrases/also-seen';
import type { SavedPhrase } from '../../phrases/db';
import { forms } from '../../phrases/forms';
import type { Book } from '../../types';
import { bookSplitting } from '../state';
import { useAnswer } from '../use-answer';

export function usePhrasePlaces(book: Book | null, lang: string, source: SavedPhrase | null, wanted = true): readonly PhrasePlace[] | null {
  // Places found before the language's table of forms is in use miss the forms only the table knows ("volviera" of
  // volver): they are looked for again once it is.
  const [settled, setSettled] = useState(() => forms.settled(lang));
  useEffect(() => {
    setSettled(forms.settled(lang));
    if (forms.settled(lang)) return;
    return forms.subscribe((language, _words, all) => {
      if (language === lang && all && forms.settled(lang)) setSettled(true);
    });
  }, [lang]);
  const splitting = bookSplitting.value;
  const key = source ? `${splitting}|${source.language}|${source.id}|${source.variants?.length ?? 0}|${settled}` : '';
  const known = wanted && book && source ? placesBefore({ book, language: lang, splitting }, source) : null;
  const places = useAnswer({
    about: [book, key],
    known: known ?? undefined,
    isLong: true,
    ask: wanted && book && source ? (signal) => findPlaces(book, lang, splitting, source, signal) : null,
  });
  return places ?? null;
}

/** Null when it was stopped, or could not be done. */
async function findPlaces(book: Book, lang: string, splitting: number, source: SavedPhrase, signal: AbortSignal): Promise<readonly PhrasePlace[] | null> {
  try {
    await forms.load(lang);
    return await placesInBook({ book, language: lang, splitting }, source, (word) => forms.formOf(lang, word), signal, forms.settled(lang), (printed) => forms.candidates(lang, printed));
  } catch {
    return null;
  }
}
