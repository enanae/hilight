/**
 * How much a phone's keyboard may help in a field, chosen by what the reader types there. Every text field takes one of
 * these, so no field is left to the browser's own guess (tests/typing-help.test.ts).
 */

/**
 * Words of the language the reader is learning: a word looked for, or the title of a book. The keyboard is mostly set to
 * another language, and it would "correct" them into words of that language.
 */
export const LEARNED_WORD = {
  dir: 'auto',
  autocomplete: 'off',
  // With the capital: `autocorrect` is a yes-or-no property in the browser, where the text 'off' counts as yes.
  autoCorrect: 'off',
  autocapitalize: 'off',
  spellcheck: false,
} as const;

/** The reader's own words (a note, a name, a definition): the keyboard helps as it does in any other app. */
export const OWN_WORDS = { dir: 'auto', autocomplete: 'off' } as const;

/** A web address: always from left to right, and never corrected. */
export const WEB_ADDRESS = { ...LEARNED_WORD, dir: 'ltr', type: 'url' } as const;
