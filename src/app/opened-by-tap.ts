/**
 * Words the reader opened themselves, by a tap or a click on the page (actions.ts), since the book was opened: page-turn
 * marking leaves them out (read-past.ts). A word the panel moved to on its own (on after marking, Next) is not one of
 * them: it is treated like any other word on the page (R21 design A, rosa-11).
 */
const opened = new Map<string, Set<string>>();

/** The reader opened this word (its dictionary form) in this language. */
export function noteOpenedByTap(language: string, word: string): void {
  let words = opened.get(language);
  if (!words) opened.set(language, (words = new Set()));
  words.add(word);
}

/** Whether the reader opened this word (its dictionary form) themselves since the book was opened. */
export function wasOpenedByTap(language: string, word: string): boolean {
  return opened.get(language)?.has(word) ?? false;
}

/** Another book or language: start again. */
export function forgetOpenedByTap(): void {
  opened.clear();
}
