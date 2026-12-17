/**
 * Senses that only name a letter of the alphabet: Spanish ese "The name of the Latin-script letter S/s.", de "D", te
 * "T". In a book the word is almost always the other word written the same (esos "those", de "of"), so a letter's name
 * goes after every other sense of an entry and is never the sense picked for a sentence while there is another (Ane's
 * Practice card asked esos as "The name of the Latin script letter S/s.", 10 Dec 2026). A spelling-alphabet word counts too:
 * William showed "radiotelephony clear-code word for the letter W." in a novel (English check, 17 Dec 2026).
 */
const LETTER_NAME = /^(?:the )?name of the (?:[\p{L}-]+ ){0,3}letter\b|^the \p{L}+ letter of the\b|^(?:\(?radiotelephony\)? )?(?:clear-code|code) word for the letter\b/iu;

/** Whether a sense only names a letter. */
export function isLetterName(text: string): boolean {
  return LETTER_NAME.test(text.trim());
}

/** The senses with letter names last, the others in their order. */
export function lettersLast<T extends { text: string }>(senses: readonly T[]): T[] {
  return [...senses.filter((sense) => !isLetterName(sense.text)), ...senses.filter((sense) => isLetterName(sense.text))];
}
