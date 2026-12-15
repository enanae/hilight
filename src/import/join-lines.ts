/**
 * Joining the lines of a paragraph that a file broke at the edge of its page (a PDF, a plain text file wrapped at 70
 * characters, a subtitle cue on two lines) back into one run of text.
 */

/** Scripts written without spaces between words: their lines join with nothing between. */
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}　-〿＀-￯]/u;

const HANGUL = /\p{Script=Hangul}/u;

export interface JoinOptions {
  /**
   * Korean lines may break inside a word, between any two syllables, as PDFs set them: such lines join with no
   * space. A word boundary that fell at the line's end is then lost, which HiLight's Korean word finder mends
   * ("한마리" reads as two words).
   */
  hangulInsideWords?: boolean;
}

/** A word broken at the line's end: letters, then a hyphen (or a soft hyphen). */
const BROKEN_WORD = /(\p{L}+)[-­‐]$/u;
const HYPHENS = new Set(['-', '­', '‐']);
/** How much of a line's end is searched for a broken word: longer than any word. */
const WORD_END_CHARACTERS = 80;
const LOWER_START = /^\p{Ll}/u;
const ALL_CAPITALS = /^\p{Lu}+$/u;

/**
 * Words that the text writes with a hyphen in the middle of a line ("well-known"), lower-cased: when one of them is
 * broken at its hyphen, the hyphen stays.
 */
export function hyphenatedWords(text: string): Set<string> {
  const words = new Set<string>();
  const letter = /\p{L}/u;
  // From each hyphen out to the letters on both sides: a search for the pattern over a whole book costs much more.
  for (let at = text.indexOf('-'); at !== -1; at = text.indexOf('-', at + 1)) {
    let start = at;
    while (start > 0 && letter.test(text[start - 1]!)) start--;
    let end = at + 1;
    while (end < text.length && letter.test(text[end]!)) end++;
    if (start < at && end > at + 1) words.add(text.slice(start, end).toLowerCase());
  }
  return words;
}

/**
 * The lines as one paragraph. A word broken by a hyphen at a line's end is mended ("Kinder-" + "garten" reads
 * "Kindergarten"), unless the next line starts with a capital ("Nord-" + "Korea", though a word all in capitals mends) or the text writes the word with
 * its hyphen elsewhere ("well-known"). Lines of Chinese, Japanese or Thai join with no space.
 * In Korean see JoinOptions.
 */
export function joinLines(lines: string[], keepHyphen: Set<string> = new Set(), options: JoinOptions = {}): string {
  let joined = '';
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (!joined) {
      joined = line;
      continue;
    }
    // Only the end of the text so far is looked at: a paragraph of many lines would be searched again for each line.
    const broken = HYPHENS.has(joined.slice(-1)) ? BROKEN_WORD.exec(joined.slice(-WORD_END_CHARACTERS)) : null;
    const nextPart = /^\p{L}+/u.exec(line)?.[0] ?? '';
    // A word in capitals broken in two ("MÁ-" + "LAGA") mends like one in small letters.
    const capitals = broken !== null && ALL_CAPITALS.test(broken[1]!) && ALL_CAPITALS.test(nextPart) && nextPart.length > 1;
    if (broken && (LOWER_START.test(line) || capitals)) {
      const softHyphen = joined.endsWith('­');
      if (softHyphen || !keepHyphen.has(`${broken[1]}-${nextPart}`.toLowerCase())) {
        joined = joined.slice(0, -1) + line;
        continue;
      }
      joined += line;
      continue;
    }
    if (broken) {
      joined += line;
      continue;
    }
    const hangul = options.hangulInsideWords === true && HANGUL.test(joined.slice(-1)) && HANGUL.test(line[0] ?? '');
    const noSpace = hangul || (NO_SPACES.test(joined.slice(-1)) && NO_SPACES.test(line[0] ?? ''));
    joined += (noSpace ? '' : ' ') + line;
  }
  return joined.replace(/­/gu, '');
}
