/**
 * A word the reader has marked stays that word in both Japanese language packs.
 *
 * The packs (IPADIC and Sudachi, see index.ts) read about 1 word in 100 under another dictionary form (すみません is
 * すみません in one and すむ in the other) and cut about 8 in 100 otherwise (神様, or 神 + 様). A level is saved under
 * the word as the pack in use read it, so with the other pack the mark was gone from the page, or another word's level
 * stood there (22 Dec 2026). Nothing saved is rewritten: the words the pack in use gives are read as the saved word
 * where they can only be it. The rules were measured on 24 novels read with both packs, half of the words marked: of
 * the marked words the packs read otherwise, about two in three keep their level that did not before. What is left are mostly words the packs
 * read as another part of speech in that sentence (遊び the noun, or a form of 遊ぶ), which are two words in either pack.
 *
 * Only for readers who have used both packs (src/app/both-japanese-packs.ts); for everyone else a word is what the
 * pack says. The words are those saved when the pack started, so that no mark changes how the page is cut.
 */
import { textHash } from '../text-hash';
import type { Token } from '../tokenizer';

/** At most this many words are joined into one saved word (あっ + という + 間 + に). */
const MOST_JOINED = 6;
const HAN = /\p{Script=Han}/u;
/** Question words take particles in every sentence (何 + でも, 誰 + か): joined with them only at the start of a clause. */
const QUESTION_WORD = /^[何誰]/u;
/** The ending of a verb's continuative or an adjective's adverb, and what its dictionary form ends in (焼き, 焼く; 早く, 早い). */
const CONTINUATIVE: Readonly<Record<string, string>> = { い: 'う', き: 'く', ぎ: 'ぐ', し: 'す', ち: 'つ', に: 'ぬ', び: 'ぶ', み: 'む', り: 'る', く: 'い' };

let marked: ReadonlySet<string> = new Set();
/** The words made of each list the analyser gave, which it gives again for the same text. */
let made = new WeakMap<readonly Token[], Token[]>();
/** What the marked words are in japaneseMarkedWordsKey, once asked for. */
let markedKey: string | null = null;

/** The saved words that Japanese text is read by from now on; none: as the pack in use reads it. */
export function readByMarkedWords(words: ReadonlySet<string>): void {
  marked = words;
  made = new WeakMap();
  markedKey = null;
}

/**
 * The marked words that Japanese is read by now, for splitting-key.ts: the same however they were saved in order, and
 * as long as they are the same words. A mark made while reading is not among them until the pack starts again, and
 * another level for a saved word changes nothing.
 */
export function japaneseMarkedWordsKey(language: string): string {
  if (language !== 'ja' || marked.size === 0) return '';
  return (markedKey ??= String(textHash([...marked].sort().join('\n'))));
}

/** The pack's words of a text, with the reader's marked words among them kept as they were marked. */
export function withMarkedWords(tokens: Token[]): Token[] {
  if (marked.size === 0) return tokens;
  let found = made.get(tokens);
  if (!found) made.set(tokens, (found = readAsMarked(tokens, marked)));
  return found;
}

export function readAsMarked(tokens: readonly Token[], words: ReadonlySet<string>): Token[] {
  const out: Token[] = [];
  for (let at = 0; at < tokens.length; ) {
    const joined = joinedAt(tokens, at, words);
    out.push(joined?.token ?? asSaved(tokens[at]!, words));
    at += joined?.count ?? 1;
  }
  return out;
}

const formOf = (token: Token): string => token.lemma ?? token.text;

/** The longest saved word that the words from `at` on spell together, the last one in any of its forms (気 + が + 付いた is 気が付く). */
function joinedAt(tokens: readonly Token[], at: number, words: ReadonlySet<string>): { token: Token; count: number } | null {
  if (!tokens[at]!.isWord) return null;
  const startsClause = tokens[at - 1]?.isWord !== true;
  let longest: { token: Token; count: number } | null = null;
  let before = tokens[at]!.text;
  for (let end = at + 1; end < Math.min(tokens.length, at + MOST_JOINED) && tokens[end]!.isWord; end++) {
    const last = tokens[end]!;
    const text = before + last.text;
    const saved = [text, ...(last.isGrammar ? [] : [before + formOf(last)])].find((word) => words.has(word));
    const parts = tokens.slice(at, end + 1);
    if (saved !== undefined && canJoin(parts, saved, startsClause)) longest = { token: joinedToken(parts, text, saved), count: parts.length };
    before = text;
  }
  return longest;
}

/**
 * Whether words that spell a saved word are that word. With a particle or auxiliary among them they may be a phrase
 * instead (それ + に, "to it", and それに, "besides"): they are the word at the start of a clause, and elsewhere where
 * the word is long enough and holds a kanji (一気に, 徐々に).
 */
function canJoin(parts: readonly Token[], saved: string, startsClause: boolean): boolean {
  if (startsClause || !parts.some((part) => part.isGrammar)) return true;
  return !parts[0]!.isGrammar && saved.length >= 3 && HAN.test(saved) && !QUESTION_WORD.test(saved);
}

function joinedToken(parts: readonly Token[], text: string, lemma: string): Token {
  const last = parts.at(-1)!;
  const token: Token = { text, isWord: true, lemma, parts: parts.map((part, i) => (i === parts.length - 1 ? formOf(part) : part.text)) };
  if (parts.some((part) => part.reading)) token.reading = parts.map((part) => part.reading ?? part.text).join('');
  if (last.wordClass && !last.isGrammar) token.wordClass = last.wordClass;
  if (last.endings) token.endings = last.endings;
  return token;
}

/** One word of the pack's, under the saved word where that is the same word under the other pack's dictionary form. */
function asSaved(token: Token, words: ReadonlySet<string>): Token {
  if (!token.isWord || token.isGrammar) return token;
  const form = formOf(token);
  const saved = verbInText(token.text, form, words) ?? (words.has(form) ? undefined : savedAsPrinted(token.text, form, words) ?? otherSpelling(form, words));
  return saved === undefined ? token : { ...token, lemma: saved };
}

/** A saved verb or adjective longer than the pack's, whose stem the printed word starts with: 済ませた, a form of 済む to one pack and of 済ませる to the other. */
function verbInText(text: string, form: string, words: ReadonlySet<string>): string | undefined {
  const stemOfForm = form.slice(0, -1);
  for (let length = text.length - 1; length >= Math.max(2, form.length); length--) {
    const stem = text.slice(0, length);
    if (!stem.startsWith(stemOfForm)) return undefined;
    // In kana a short stem fits too many words (いかな of いかない: いく, いかなる); before ば it is a conditional (行けば is 行く, not 行ける).
    if ((!HAN.test(stem) && length < 4) || text.startsWith('ば', length)) continue;
    const saved = [`${stem}る`, `${stem}い`].find((word) => word !== form && words.has(word));
    if (saved !== undefined) return saved;
  }
  return undefined;
}

/** The word as printed, where it was saved so (すみません, 思わず): not a plain form of the pack's word, which can be a noun of its own (焼き). */
function savedAsPrinted(text: string, form: string, words: ReadonlySet<string>): string | undefined {
  if (text === form || text.length < 2 || form === 'する' || !words.has(text)) return undefined;
  const stem = text.slice(0, -1);
  const isPlainForm = `${text}る` === form || stem + CONTINUATIVE[text.at(-1)!] === form;
  return isPlainForm ? undefined : text;
}

/** One word's other dictionary form, where it was saved so: 感ずる for 感じる, 愛する for 愛す, Latin letters in full width or not. */
function otherSpelling(form: string, words: ReadonlySet<string>): string | undefined {
  return otherSpellings(form).find((spelling) => spelling !== form && words.has(spelling));
}

function otherSpellings(form: string): string[] {
  if (/[a-zａ-ｚ]/u.test(form)) return [form.normalize('NFKC'), form.replace(/[a-z]/g, (letter) => String.fromCharCode(letter.charCodeAt(0) + 0xfee0))];
  const ending = /^(.+)(じる|ずる)$/u.exec(form);
  if (ending) return [ending[1]! + (ending[2] === 'じる' ? 'ずる' : 'じる')];
  const oneKanji = /^(\p{Script=Han})(す|する)$/u.exec(form);
  return oneKanji ? [oneKanji[1]! + (oneKanji[2] === 'す' ? 'する' : 'す')] : [];
}
