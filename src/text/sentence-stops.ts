/**
 * Where a saved phrase may not run on: punctuation that ends a sentence or sets off speech, quotes and brackets. "Tenemos
 * que irnos. Hay mucho que comprar" holds no phrase "irnos hay" (Ane, 12 Dec 2026: a saved phrase was drawn across the
 * full stop and named "irnos. Hay"). A comma does not stop one: "Sí, señor" is a phrase. A fixed expression is held to
 * a clause already (expression-here.ts); this is the same idea for the reader's own phrases, in every language.
 */

/** Full stops, question and exclamation marks (Spanish opening ones too), ellipses, semicolons, colons, dashes that set off speech, quotes and brackets, in the scripts the app reads. */
const STOP = /[.!?…;:—–―¡¿«»“”„"()[\]{}。．！？；：「」『』（）【】《》〈〉؟؛۔।॥။።፧]/u;

/** Whether the text between two words holds a stop. */
export function holdsStop(text: string): boolean {
  return STOP.test(text);
}

/** For each word among `tokens` (a block's, in order), whether a stop stands between it and the next word. */
export function stopsAfterWords(tokens: readonly { text: string; isWord: boolean }[]): boolean[] {
  const stops: boolean[] = [];
  let between = '';
  for (const token of tokens) {
    if (!token.isWord) {
      between += token.text;
      continue;
    }
    if (stops.length > 0) stops[stops.length - 1] = holdsStop(between);
    stops.push(false);
    between = '';
  }
  return stops;
}
