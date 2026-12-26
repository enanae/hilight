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
  const [places, setPlaces] = useState<{ book: Book; key: string; places: readonly PhrasePlace[] } | null>(null);
  useEffect(() => {
    if (!wanted || !book || !source || known !== null) return;
    const controller = new AbortController();
    void forms
      .load(lang)
      .then(() => placesInBook({ book, language: lang, splitting }, source, (word) => forms.formOf(lang, word), controller.signal, forms.settled(lang), (printed) => forms.candidates(lang, printed)))
      .then((found) => {
        if (found !== null && !controller.signal.aborted) setPlaces({ book, key, places: found });
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [book, key, wanted]);
  if (!wanted || !book || !source) return null;
  return known ?? (places?.key === key && places.book === book ? places.places : null);
}
