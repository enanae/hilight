/**
 * Everyday words written in hiragana, kept whole (round 16, 15 Dec 2026). IPADIC knows とちゅう "on the way" only as
 * 途中, so written in hiragana it is cut into the longest pieces it knows: とち "to flub" + ゅう. Children's books and
 * easy readers write many words this way (うしろ, ぶきみ, おうらい), and each cut shows two wrong definitions.
 *
 * japanese-kana-words.txt (written by tools/build-japanese-kana-words.py from Wiktionary's kana pages and word counts)
 * lists the hiragana spellings of common words. Pieces are joined into a listed word only where IPADIC's cut looks
 * wrong, so that a particle and the word after it (こと + に) are not taken for a word they happen to spell:
 *
 * - a piece IPADIC does not know, a piece that starts with a small kana or ん (ゅう), a lone kana read as a noun or a
 *   filler (ろ, あ), or a verb in a form that needs a word after it (とち, むこ + う), shows a misreading, and the
 *   listed word may then take in grammar pieces;
 * - a verb or adjective read in an ordinary form is one (ないような is ない + ような, not 内容 + な), and a word right after て or で helps the verb before it (かりて + いこう);
 * - otherwise the pieces must all be words of their own (あ + ばら).
 *
 * The kana after a misread word were often misread with it (ぶきみなこえ: ぶ + きみ + なこ + え): once the word is joined,
 * they are read again as they stand after a word IPADIC knows (ぶきみ + な + こえ).
 */
import listed from './japanese-kana-words.txt?raw';
import { field, type LinderaPiece } from './lindera';

/** IPADIC's part of speech and its first subdivision for each class the list names. */
const DETAILS: Record<string, [string, string]> = {
  noun: ['名詞', '一般'],
  adverb: ['副詞', '一般'],
  adjective: ['名詞', '形容動詞語幹'],
};

/** The listed words, with their class. */
const KANA_WORDS: ReadonlyMap<string, string> = new Map(
  listed
    .split('\n')
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const [kana, wordClass = 'noun'] = line.split('\t');
      return [kana!, wordClass];
    }),
);

const LONGEST = Math.max(...[...KANA_WORDS.keys()].map((word) => word.length));
const HIRAGANA_ONLY = /^\p{Script=Hiragana}+$/u;
const STARTS_CLINGING = /^[ぁぃぅぇぉっゃゅょゎん]/u;
/** Verb forms that need a word after them: IPADIC gives them to kana it could not read otherwise (とち, ぶ, むこ). */
const LEANING_FORMS = new Set(['体言接続特殊', '体言接続特殊２', '未然ウ接続', '未然レル接続']);

/** Particles, auxiliaries and the nouns that only follow another word (よう, こと, もの). */
const isGrammar = (piece: LinderaPiece) =>
  !piece.is_unknown && (['助詞', '助動詞'].includes(field(piece, 0) ?? '') || (field(piece, 0) === '名詞' && field(piece, 1) === '非自立'));
/** Words that inflect: read in an ordinary form, they are what IPADIC says (ないよう is ない + よう, not 内容). */
const INFLECTING = new Set(['動詞', '形容詞']);

/** Whether IPADIC's reading of this piece shows that it could not read the kana around it. */
function isMisread(piece: LinderaPiece): boolean {
  if (piece.is_unknown || STARTS_CLINGING.test(piece.surface)) return true;
  if (field(piece, 0) === '動詞' && LEANING_FORMS.has(field(piece, 5) ?? '')) return true;
  // A lone kana read as a noun or a filler (ろ "furnace", あ): a lone kana of a verb is its stem (し, い, き).
  return [...piece.surface].length === 1 && ['名詞', 'フィラー', '感動詞'].includes(field(piece, 0) ?? '');
}

const katakana = (hiragana: string) => hiragana.replace(/[ぁ-ゖ]/gu, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));

/** One piece for a listed word, read as IPADIC would read it had it known the word. */
function listedPiece(word: string, from: LinderaPiece, byteEnd: number): LinderaPiece {
  const [pos, kind] = DETAILS[KANA_WORDS.get(word)!]!;
  return { surface: word, details: [pos, kind, '*', '*', '*', '*', word, katakana(word), katakana(word)], byte_start: from.byte_start, byte_end: byteEnd, is_unknown: false };
}

/** The number of pieces from `start` that make the longest listed word that may be joined there, or 0. */
function joinedLength(pieces: readonly LinderaPiece[], start: number): number {
  // After て or で comes a verb that helps the one before (かりていこう: かりて + いこう "go and borrow").
  const before = pieces[start - 1];
  if (before && before.byte_end === pieces[start]!.byte_start && isGrammar(before) && /^[てで]$/u.test(before.surface)) return 0;
  let text = '';
  let misread = false;
  let grammar = false;
  let found = 0;
  for (let end = start; end < pieces.length; end++) {
    const piece = pieces[end]!;
    if (!HIRAGANA_ONLY.test(piece.surface) || (end > start && piece.byte_start !== pieces[end - 1]!.byte_end)) break;
    text += piece.surface;
    if ([...text].length > LONGEST) break;
    // A verb read in an ordinary form is a verb (たいていました is たいて + いました "was heating", こうきた is こう + きた).
    if (INFLECTING.has(field(piece, 0) ?? '') && !isMisread(piece)) break;
    misread ||= isMisread(piece);
    grammar ||= isGrammar(piece);
    if (end > start && KANA_WORDS.has(text) && (misread || !grammar)) found = end - start + 1;
  }
  return found;
}

/** A word IPADIC knows of each class, put before kana to read them as they stand after the listed word. */
const STAND_IN: Record<string, string> = { noun: '猫', adverb: 'すぐ', adjective: '静か' };
const bytesOf = (text: string) => new TextEncoder().encode(text).length;

/** The hiragana pieces from `start` that touch each other, read again after a word IPADIC knows. */
function readAgain(pieces: readonly LinderaPiece[], start: number, wordClass: string, tokenize: (text: string) => LinderaPiece[]): { pieces: LinderaPiece[]; end: number } {
  const standIn = STAND_IN[wordClass]!;
  let end = start;
  while (end < pieces.length && HIRAGANA_ONLY.test(pieces[end]!.surface) && pieces[end]!.byte_start === pieces[end - 1]!.byte_end) end++;
  const kana = pieces.slice(start, end).map((p) => p.surface).join('');
  const shift = pieces[start]!.byte_start - bytesOf(standIn);
  const read = tokenize(standIn + kana).slice(1);
  return { pieces: read.map((p) => ({ ...p, byte_start: p.byte_start + shift, byte_end: p.byte_end + shift })), end };
}

/** lindera's pieces with each listed hiragana word IPADIC cut apart joined again (see above). */
export function keepKanaWords(pieces: readonly LinderaPiece[], tokenize: (text: string) => LinderaPiece[]): LinderaPiece[] {
  let rest = [...pieces];
  const kept: LinderaPiece[] = [];
  for (let i = 0; i < rest.length; i++) {
    const piece = rest[i]!;
    // The word must start a word: not the tail of a particle or ending before it.
    const length = isGrammar(piece) ? 0 : joinedLength(rest, i);
    if (length < 2) {
      kept.push(piece);
      continue;
    }
    const last = rest[i + length - 1]!;
    const word = rest.slice(i, i + length).map((p) => p.surface).join('');
    kept.push(listedPiece(word, piece, last.byte_end));
    const next = i + length;
    if (next < rest.length && isMisread(rest[next]!) && rest[next]!.byte_start === last.byte_end && HIRAGANA_ONLY.test(rest[next]!.surface)) {
      const again = readAgain(rest, next, KANA_WORDS.get(word)!, tokenize);
      rest = [...rest.slice(0, next), ...again.pieces, ...rest.slice(again.end)];
    }
    i = next - 1;
  }
  return kept;
}
