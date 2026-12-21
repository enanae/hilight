/**
 * Whether a word in the text looks like a name, and how much of the text around it is the same name (stories NM2 and
 * NM3). Only the text is read here: the caller says which words are ordinary words of the language.
 *
 * A word looks like a name when it starts with a capital letter and is not only the first word of a sentence. A word
 * written all in capitals (a shout, a sign, a heading: "¡VENGAN A VER A LA SERPIENTE!") looks like a name only when it
 * is not an ordinary word of the language (DUDLEY). A run of
 * such words, with the language's linking words inside it (Villanueva del Río), is one name. Linking words never start
 * or end a run, and a run never crosses punctuation: only spaces may stand between its words. The caller gives the
 * words of one block, so a run never crosses a paragraph either.
 *
 * Two words side by side, with no linking word between them, join only when both are ordinary words of the language
 * or neither is: "suficiente, Ginny Ahora estáte quieta" (a book that left out the full stop after Ginny) gives the
 * name Ginny, not "Ginny Ahora", so that ignoring Ginny doesn't take "ahora" with it (Ane, 13 Dec 2026). Names made of
 * ordinary words (Piedra Filosofal), of words the language doesn't have (Harry Potter), or of both with a linking
 * word between (Terrenos de Hogwarts, Villanueva del Río) are still one run each.
 */

/** A word of a block of text, in order. */
export interface TextWord {
  printed: string;
  /** The text between this word and the next one in the block ('' after the last). */
  after: string;
}

/** The small words that may sit inside a name of several words, per language (story NM3). */
const LINKING_WORDS: Record<string, readonly string[]> = {
  es: ['de', 'del', 'la', 'las', 'los'],
  pt: ['da', 'do', 'das', 'dos', 'de'],
  fr: ['de', 'du', 'des', 'la', 'le'],
  it: ['di', 'del', 'della', 'de'],
  nl: ['van', 'der', 'de'],
};

/** Languages where a capital letter says nothing about names: every German noun has one. */
const CAPITALS_MEAN_NOTHING = new Set(['de']);

const primary = (language: string) => language.toLowerCase().split('-')[0] ?? '';

/** Whether the language's capital letters can show a name (German: no; a script without capitals: never true anyway). */
export function capitalsShowNames(language: string): boolean {
  return !CAPITALS_MEAN_NOTHING.has(primary(language));
}

/** The language's linking words, lower case; none for a language without a list. */
export function linkingWords(language: string): ReadonlySet<string> {
  return new Set(LINKING_WORDS[primary(language)] ?? []);
}

/** Whether a word starts with a capital letter (a script without capitals has none). */
export function startsWithCapital(word: string): boolean {
  return /^\p{Lu}/u.test(word.trim());
}

/** Whether a word has letters and none of them is lower case: "SERPIENTE", "A". */
export function allCapitals(word: string): boolean {
  return /\p{Lu}/u.test(word) && !/\p{Ll}/u.test(word);
}

/** Whether only spaces stand between two neighbouring words (a line break counts as a space). */
function spaced(between: string): boolean {
  return /^\s+$/u.test(between);
}

/** Whether a word starts a sentence: the first of its block, or after a full stop, question or exclamation mark (Spanish's opening ¿ and ¡ too). */
export function startsSentence(words: readonly TextWord[], index: number): boolean {
  const before = words[index - 1];
  return before === undefined || /[.!?…¿¡]/u.test(before.after);
}

/**
 * The run of words that look like one name, around the word at `index`: the first and last word's index, or null when
 * that word does not look like a name by its capital. `isWord(i)` says whether word i is an ordinary word of the
 * language (in the dictionary or among its common words); it decides whether a word that starts a sentence or is
 * written in capitals throughout looks like a name, and which neighbours are of the same kind as the word in focus.
 */
export function nameRun(words: readonly TextWord[], index: number, language: string, isWord: (index: number) => boolean): { start: number; end: number } | null {
  if (!capitalsShowNames(language)) return null;
  const linking = linkingWords(language);
  const isLinking = (i: number) => linking.has(words[i]?.printed.toLowerCase() ?? '');
  const looks = (i: number) => {
    const word = words[i];
    if (word === undefined || !startsWithCapital(word.printed) || isLinking(i)) return false;
    // At a sentence's start, or in capitals throughout, the capital is not a sign of a name: only a word the language
    // doesn't have is one there.
    return !((startsSentence(words, i) || allCapitals(word.printed)) && isWord(i));
  };
  const linked = (a: number, b: number) => a >= 0 && b < words.length && spaced(words[a]!.after);
  if (!looks(index)) return null;
  // A word right beside the run's end joins it when it looks like a name and is of the same kind (see above).
  const joins = (inside: number, beside: number) => looks(beside) && isWord(beside) === isWord(inside);
  let start = index;
  let end = index;
  for (;;) {
    if (linked(start - 1, start) && joins(start, start - 1)) start -= 1;
    else if (linked(start - 1, start) && linked(start - 2, start - 1) && isLinking(start - 1) && looks(start - 2)) start -= 2;
    else break;
  }
  for (;;) {
    if (linked(end, end + 1) && joins(end, end + 1)) end += 1;
    else if (linked(end, end + 1) && linked(end + 1, end + 2) && isLinking(end + 1) && looks(end + 2)) end += 2;
    else break;
  }
  return { start, end };
}

/** The text of words `start` to `end`, with what stands between them. */
export function runText(words: readonly TextWord[], start: number, end: number): string {
  return words
    .slice(start, end + 1)
    .map((word, i, run) => (i + 1 < run.length ? word.printed + word.after : word.printed))
    .join('');
}

/**
 * Where a name the name finder suggested (Chinese) covers the word at `index`: the first and last word's index, when
 * the name starts at a word's start and ends at a word's end. Null when no suggested name covers it.
 */
export function suggestedRun(words: readonly TextWord[], index: number, names: Iterable<string>): { start: number; end: number } | null {
  for (const name of names) {
    for (let start = Math.max(0, index - [...name].length); start <= index; start++) {
      let text = '';
      for (let end = start; end < words.length && text.length < name.length; end++) {
        text += words[end]!.printed;
        if (text === name && end >= index) return { start, end };
        if (!name.startsWith(text)) break;
        text += words[end]!.after;
      }
    }
  }
  return null;
}
