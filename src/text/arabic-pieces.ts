/**
 * The pieces Arabic writes onto a word, for the word panel's row of parts (Ane, 18 Dec 2026: وَجَدَّتِي showed only
 * "grandmother"). Arabic writes "and", "for", "with", "the" and "will" onto the front of the next word and "my", "her",
 * "their" onto its end, so one printed word is often a whole phrase: وَجَدَّتِي is وَ "and" + جَدَّة "grandmother" + ـي
 * "my". The lookup already finds the word inside (fallback-forms.ts); this names what is around it.
 *
 * Only pieces from the lists below are named. When the letters around the word are anything else (a verb's person
 * letters, a plural ending), no row is shown rather than a guess.
 */
import type { WordPart } from '../families/word-parts';

/** Short vowels, tanween, shadda, sukun and the superscript alef. */
const MARK = /[\u064B-\u0652\u0670]/u;
const TATWEEL = '\u0640';

/** Pieces written onto the front, in the order they come: a conjunction, then the future's سَ or a preposition, then the article. */
const CONJUNCTIONS: Record<string, string> = { و: 'and', ف: 'so, then' };
const FUTURE = 'س';
const PREPOSITIONS: Record<string, string> = { ب: 'with, by, in', ل: 'for, to', ك: 'like, as' };
const ARTICLE = 'ال';
/** After لِ the article's alif is not written: لِلْبَيْتِ is لِ + الْبَيْت. */
const ARTICLE_AFTER_LI = 'ل';

/** Pronouns written onto the end, longest first so that ـهما is not read as ـها. */
const PRONOUNS: [ending: string, meaning: string][] = [
  ['كما', 'your, you (two)'],
  ['هما', 'their, them (two)'],
  ['كم', 'your, you (all)'],
  ['كن', 'your, you (women)'],
  ['هم', 'their, them'],
  ['هن', 'their, them (women)'],
  ['ها', 'her, its'],
  ['نا', 'our, us'],
  ['ني', 'me'],
  ['ه', 'his, him, its'],
  ['ك', 'your, you'],
  ['ي', 'my'],
];

/** What لِ says before a verb in the present: "so that, to", or "let" as an order. */
const LI_BEFORE_VERB = 'so that, to; let';

/** The future's سَ comes before a verb's person letter: سَأَقْرَأُ, سَتَذْهَبُ, سَيَكْتُبُ, سَنَلْعَبُ. */
const PERSON_LETTERS = /^[أاتين]/u;

/** A printed word as its letters, each with the marks written on it. */
function units(printed: string): { letter: string; marks: string }[] {
  const out: { letter: string; marks: string }[] = [];
  for (const char of printed.normalize('NFC')) {
    if (char === TATWEEL) continue;
    if (MARK.test(char)) {
      const last = out[out.length - 1];
      if (last) last.marks += char;
    } else out.push({ letter: char, marks: '' });
  }
  return out;
}

/** Where the dictionary word sits in the printed letters: its start and length. A ة or ى at its end is written ت or ي before a pronoun. */
function findWord(letters: string, word: string): { at: number; length: number } | null {
  const spellings = [word];
  if (word.endsWith('ة')) spellings.push(`${word.slice(0, -1)}ت`);
  if (word.endsWith('ى')) spellings.push(`${word.slice(0, -1)}ي`, `${word.slice(0, -1)}ا`);
  let best: { at: number; length: number } | null = null;
  for (const spelling of spellings) {
    // The last place it occurs, so that a front piece that looks like the word's first letter stays a front piece.
    const at = letters.lastIndexOf(spelling);
    if (at >= 0 && (best === null || spelling.length > best.length)) best = { at, length: spelling.length };
  }
  return best;
}

/** The front letters as named pieces, or null when any letter is not one of them. */
function frontPieces(front: string, word: string, verb = false): { letters: string; meaning: string }[] | null {
  const pieces: { letters: string; meaning: string }[] = [];
  let rest = front;
  const take = (letters: string, meaning: string) => {
    pieces.push({ letters, meaning });
    rest = rest.slice(letters.length);
  };
  const conjunction = CONJUNCTIONS[rest[0] ?? ''];
  if (conjunction) take(rest[0]!, conjunction);
  if (rest === FUTURE && PERSON_LETTERS.test(word)) take(FUTURE, 'will');
  const preposition = PREPOSITIONS[rest[0] ?? ''];
  if (preposition) {
    const li = rest[0] === 'ل';
    // لِ before a verb in the present is "so that, to" or, as an order, "let" (لِنَعُدَّ "let us count"; Arabic story
    // check, 18 Dec 2026): never "for".
    take(rest[0]!, li && verb && PERSON_LETTERS.test(word) ? LI_BEFORE_VERB : preposition);
    if (li && rest === ARTICLE_AFTER_LI) take(ARTICLE_AFTER_LI, 'the');
  }
  if (rest === ARTICLE) take(ARTICLE, 'the');
  return rest === '' ? pieces : null;
}

/** The end letters as a named pronoun, or null when they are not one. */
function backPiece(back: string): { letters: string; meaning: string } | null {
  const found = PRONOUNS.find(([ending]) => ending === back);
  return found ? { letters: found[0], meaning: found[1] } : null;
}

/**
 * Whether an end ي is the word's own letter, not "my": on a number (ثَمَانِي is ثَمَان "eight", Arabic story check,
 * 18 Dec 2026), and after a fatha, where it ends a dual or plural before the word it belongs to (مِلْيُونَيْ "two
 * million"); "my" follows a kasra (جَدَّتِي).
 */
function ownLastYa(back: string, partOfSpeech: string | null, marksBefore: string): boolean {
  if (back !== 'ي') return false;
  return /^(?:numeral|number)$/iu.test(partOfSpeech ?? '') || (marksBefore.includes('\u064E') && !marksBefore.includes('\u0650'));
}

/** ـي on a noun is "my" (جَدَّتِي); on a preposition or particle it is "me" (لِي "to me", عَلَيَّ "on me"). */
function endMeaning(meaning: string, partOfSpeech: string | null): string {
  const onNoun = partOfSpeech === null || /^(?:noun|proper noun|adjective)$/iu.test(partOfSpeech);
  return meaning === 'my' && !onNoun ? 'me' : meaning;
}

/**
 * The pieces of an Arabic word as printed, around `word` (the form the dictionary found it under, without vowel
 * marks): each front piece with its printed vowels and a joining stroke after it (وَـ), the word with the print's
 * vowels, then the end piece with a stroke before it (ـي). `partOfSpeech`: the word's class, for ـي "my" or "me". Null when nothing is written onto the word, when the word
 * is not inside the print, or when anything around it is not a known piece.
 */
export function arabicPieces(printed: string, word: string, partOfSpeech: string | null = null): WordPart[] | null {
  const marked = units(printed);
  const letters = marked.map((unit) => unit.letter).join('');
  const bareWord = [...word.normalize('NFC')].filter((char) => !MARK.test(char) && char !== TATWEEL).join('');
  if (bareWord.length < 2) return null;
  const found = findWord(letters, bareWord);
  if (!found) return null;
  let back = letters.slice(found.at + found.length);
  // A ي that is the word's own letter stays with the word (ثَمَانِي), not shown as "my".
  const ownYa = ownLastYa(back, partOfSpeech, marked[found.at + found.length - 1]?.marks ?? '');
  const place = ownYa ? { at: found.at, length: found.length + 1 } : found;
  const kept = ownYa ? `${bareWord}ي` : bareWord;
  if (ownYa) back = '';
  const front = letters.slice(0, place.at);
  if (front === '' && back === '') return null;
  const fronts = frontPieces(front, kept, /^verb$/iu.test(partOfSpeech ?? ''));
  const end = back === '' ? null : backPiece(back);
  if (!fronts || (back !== '' && !end)) return null;
  const shown = (from: number, to: number) => marked.slice(from, to).map((unit) => unit.letter + unit.marks).join('');
  const parts: WordPart[] = [];
  let at = 0;
  for (const piece of fronts) {
    parts.push({ text: `${shown(at, at + piece.letters.length)}${TATWEEL}`, meaning: piece.meaning });
    at += piece.letters.length;
  }
  // The word as the dictionary writes it, with the print's vowels on the letters they share (جَدَّتِ is جَدَّة), and
  // without the case vowel on its last letter, which belongs to the sentence (كِتَابُهُ: كِتَاب).
  const own = marked.slice(place.at, place.at + place.length);
  const last = kept.length - 1;
  const marksOf = (letter: string, i: number) => {
    const marks = own[i]?.letter === letter ? (own[i]?.marks ?? '') : '';
    return i === last ? marks.replace(/[^\u0651]/gu, '') : marks;
  };
  parts.push({ text: [...kept].map((letter, i) => letter + marksOf(letter, i)).join(''), meaning: null });
  if (end) parts.push({ text: `${TATWEEL}${shown(place.at + place.length, marked.length)}`, meaning: endMeaning(end.meaning, partOfSpeech) });
  return parts;
}
