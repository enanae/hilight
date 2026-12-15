/**
 * Where an Arabic root's letters stand in a word (story WF5): كتب in مَكْتَبَة is the ك, the ت and the ب, the
 * rest is what the pattern adds. The Family tab draws those letters dark and the others pale, the build of the family
 * file (tools/build-families.mjs) checks with it that a word it was not told the root of really has its letters.
 *
 * A root is written as Wiktionary names it: its letters with a space between ("ك ت ب"), hamza as ء.
 * Some root letters can be missing from a word, as Arabic writes it:
 * - a weak letter (و or ي) turns into another long vowel or drops out (قال from ق و ل);
 * - hamza sits on a seat (أ إ ؤ ئ) or merges into a long alef (آ);
 * - a doubled last letter is written once with a shadda (مَدّ from م د د).
 * Every other letter must be there, in order, or the word is not the root's.
 */
import { isArabicMark } from '../text/arabic-marks.ts';

/** The forms hamza takes in writing, and the long alef a hamza can merge into. */
const HAMZA_FORMS = new Set(['ء', 'أ', 'إ', 'ؤ', 'ئ', 'آ', 'ا', 'ٱ']);
/** The letters a weak root letter (و, ي) may be written as. */
const WEAK_FORMS = new Set(['و', 'ي', 'ا', 'ى', 'آ', 'ئ', 'ؤ']);
/** How far past the last letter found a weak letter or a hamza may stand and still be the root's (one pattern letter between). */
const SOFT_REACH = 2;

/** One letter of a root, and how it may be written in a word. */
interface RootLetter {
  letter: string;
  /** Whether a word may leave it out (weak, hamza, or the second of a doubled pair). */
  mayBeMissing: boolean;
  matches: (char: string) => boolean;
}

/** The root's letters: "ك ت ب" → ك, ت, ب. */
export function rootLetters(root: string): string[] {
  return root.split(/\s+/u).filter(Boolean);
}

function describe(root: string): RootLetter[] {
  return rootLetters(root).map((letter, i, all) => {
    if (letter === 'ء') return { letter, mayBeMissing: true, matches: (c) => HAMZA_FORMS.has(c) };
    if (letter === 'و' || letter === 'ي') return { letter, mayBeMissing: true, matches: (c) => WEAK_FORMS.has(c) };
    return { letter, mayBeMissing: i > 0 && all[i - 1] === letter, matches: (c) => c === letter };
  });
}

/** The word's letters with their places in the written word, marks skipped. */
function lettersOf(word: string): { char: string; at: number }[] {
  const letters: { char: string; at: number }[] = [];
  let at = 0;
  for (const char of word) {
    if (!isArabicMark(char)) letters.push({ char, at });
    at += char.length;
  }
  return letters;
}

/**
 * The places (UTF-16 offsets into `word`, vowel marks and all) of the root's letters in the word, or null when a
 * letter that cannot be missing is not there in order. Of several ways to find them, the one with the most letters,
 * then the tightest: in مَمْلَكَة the
 * root م ل ك is the second م, not the first, which the pattern adds.
 */
export function rootLetterPlaces(word: string, root: string): number[] | null {
  const wanted = describe(root);
  const letters = lettersOf(word);
  if (wanted.length === 0) return null;
  let best: number[] | null = null;
  let bestSpan = Infinity;
  for (let start = 0; start < letters.length; start++) {
    const found = matchFrom(letters, wanted, start);
    if (!found || found.length === 0) continue;
    const span = found[found.length - 1]! - found[0]!;
    // More of the root's letters first (أكل is ء ك ل, all three), then the tightest.
    if (!best || found.length > best.length || (found.length === best.length && span < bestSpan)) {
      best = found;
      bestSpan = span;
    }
  }
  return best && best.map((i) => letters[i]!.at);
}

/** The letters' indexes found going forward from `start`, the first root letter (or the first that is there) at `start`; null when that fails. */
function matchFrom(letters: { char: string }[], wanted: RootLetter[], start: number): number[] | null {
  const found: number[] = [];
  let next = start;
  for (const [n, root] of wanted.entries()) {
    const isFirst = found.length === 0;
    const reach = isFirst ? next + 1 : root.mayBeMissing ? Math.min(letters.length, next + SOFT_REACH) : letters.length;
    let at = -1;
    for (let i = next; i < reach; i++) {
      if (root.matches(letters[i]!.char)) {
        at = i;
        break;
      }
    }
    if (at < 0) {
      // The first letter must sit at `start`, unless it may be missing and the next one does.
      if (root.mayBeMissing && !(isFirst && n === wanted.length - 1)) continue;
      return null;
    }
    found.push(at);
    next = at + 1;
  }
  return found;
}

/** Whether the word holds the root's letters, in order (those that may be missing aside). */
export function fitsRoot(word: string, root: string): boolean {
  return rootLetterPlaces(word, root) !== null;
}
