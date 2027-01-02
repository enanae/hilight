/**
 * Words on the page that are shown as part of the word before them (a Japanese particle: 本を). Which ones those are is
 * the app's to say (src/app/joined-particles.ts). The reader asks here, so that a press on one is a press on the word it
 * belongs to, and a step from word to word passes it over. Until it is told, every word stands on its own.
 */
type ShownAs = (span: HTMLElement) => HTMLElement;

let answer: ShownAs = (span) => span;

/** Say which word each span is shown as, once, before a book is opened. */
export function answerShownAs(given: ShownAs): void {
  answer = given;
}

/** The word a span is shown as: the word it belongs to, or itself. */
export const shownAs: ShownAs = (span) => answer(span);
