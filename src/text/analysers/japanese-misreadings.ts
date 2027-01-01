/**
 * Misreadings of IPADIC's that show a reader the definition of another word (Japanese starter book, 27 Dec 2026):
 *
 * - a word in katakana it does not know, cut where a word it knows happens to stand in it: キャッサバ "cassava" was キャッ
 *   "eek!" + サバ "mackerel", and アナンシ "Anansi" ended in シ, "the syllable shi". No word ends in a small ッ inside a run
 *   of katakana, and a lone katakana is no word there, so such a run is one word;
 * - かれ "he" in hiragana before a particle, read as a form of かれる "to dry up" (かれの戸口 "his door");
 * - 降り after rain or snow, read as おり, "to get off": it is ふり, "to fall" (雨が降りそう "it looks like rain");
 * - そう after a whole verb or adjective or a past, sometimes read as the "looks" of 面白そう: there it is always "I hear"
 *   (難しいそうだ "I hear it is difficult", 町があったそうな "there was, they say, a town");
 * - 夢みたい "like a dream", read as 夢みる "to dream" and たい "want to".
 */
import { field, type LinderaPiece } from './lindera';

const KATAKANA_ONLY = /^[ァ-ヺー]+$/u;
const HE = 'かれ';
const HE_READ: readonly string[] = ['名詞', '代名詞', '一般', '*', '*', '*', HE, 'カレ', 'カレ'];

const FALLS_FROM_THE_SKY = /(?:雨|雪|雹|霰|霜|あられ|みぞれ|ひょう)$/u;
const FALLING_READ: readonly string[] = ['動詞', '自立', '*', '*', '五段・ラ行', '連用形', '降る', 'フリ', 'フリ'];

const HEARSAY_READ: readonly string[] = ['名詞', '特殊', '助動詞語幹', '*', '*', '*', 'そう', 'ソウ', 'ソー'];
const WHOLE_FORM = '基本形';

const DREAM_READ: readonly string[] = ['名詞', '一般', '*', '*', '*', '*', '夢', 'ユメ', 'ユメ'];
const LIKE_READ: readonly string[] = ['名詞', '非自立', '形容動詞語幹', '*', '*', '*', 'みたい', 'ミタイ', 'ミタイ'];
/** How many bytes a kanji takes in the text lindera reads. */
const KANJI_BYTES = 3;

const touches = (piece: LinderaPiece, next: LinderaPiece | undefined) => next?.byte_start === piece.byte_end;
const isCutWrongly = (run: readonly LinderaPiece[]) =>
  run.some(({ surface }, at) => [...surface].length === 1 || (at < run.length - 1 && surface.endsWith('ッ')));

/** The pieces in katakana from `start` that stand right next to each other. */
function katakanaRun(pieces: readonly LinderaPiece[], start: number): LinderaPiece[] {
  let end = start;
  while (end < pieces.length && KATAKANA_ONLY.test(pieces[end]!.surface) && (end === start || touches(pieces[end - 1]!, pieces[end]))) end++;
  return pieces.slice(start, end);
}

/** The run as one word that IPADIC does not know. */
const joined = (run: readonly LinderaPiece[]): LinderaPiece => ({
  surface: run.map((piece) => piece.surface).join(''),
  details: ['名詞', '一般', '*', '*', '*', '*', '*'],
  byte_start: run[0]!.byte_start,
  byte_end: run.at(-1)!.byte_end,
  is_unknown: true,
});

const isHeBeforeParticle = (piece: LinderaPiece, next: LinderaPiece | undefined) =>
  piece.surface === HE && field(piece, 0) === '動詞' && touches(piece, next) && field(next!, 0) === '助詞' && !['て', 'ば', 'つつ', 'ながら'].includes(next!.surface);

const isFallingRain = (piece: LinderaPiece, particle: LinderaPiece | undefined, noun: LinderaPiece | undefined) =>
  piece.surface === '降り' && noun !== undefined && particle !== undefined && field(particle, 0) === '助詞' && FALLS_FROM_THE_SKY.test(noun.surface);

const isHearsay = (piece: LinderaPiece, before: LinderaPiece | undefined) =>
  piece.surface === 'そう' && field(piece, 2) === '助動詞語幹' && before !== undefined && field(before, 5) === WHOLE_FORM && touches(before, piece);

const isLikeADream = (piece: LinderaPiece, next: LinderaPiece | undefined) =>
  piece.surface === '夢み' && next?.surface === 'たい' && touches(piece, next);

/** 夢み and たい cut again, as 夢 and みたい. */
function likeADream(dream: LinderaPiece, want: LinderaPiece): LinderaPiece[] {
  const cut = dream.byte_start + KANJI_BYTES;
  return [
    { ...dream, surface: '夢', details: [...DREAM_READ], byte_end: cut },
    { ...want, surface: 'みたい', details: [...LIKE_READ], byte_start: cut },
  ];
}

/** The piece as it is read here. */
function readInPlace(pieces: readonly LinderaPiece[], at: number): LinderaPiece {
  const piece = pieces[at]!;
  if (isHeBeforeParticle(piece, pieces[at + 1])) return { ...piece, details: [...HE_READ] };
  if (isFallingRain(piece, pieces[at - 1], pieces[at - 2])) return { ...piece, details: [...FALLING_READ] };
  if (isHearsay(piece, pieces[at - 1])) return { ...piece, details: [...HEARSAY_READ] };
  return piece;
}

/** lindera's pieces with these misreadings mended. */
export function mendMisreadings(pieces: readonly LinderaPiece[]): LinderaPiece[] {
  const mended: LinderaPiece[] = [];
  for (let i = 0; i < pieces.length; i++) {
    if (isLikeADream(pieces[i]!, pieces[i + 1])) {
      mended.push(...likeADream(pieces[i]!, pieces[i + 1]!));
      i += 1;
      continue;
    }
    const run = katakanaRun(pieces, i);
    if (run.length > 1) {
      mended.push(...(isCutWrongly(run) ? [joined(run)] : run));
      i += run.length - 1;
    } else mended.push(readInPlace(pieces, i));
  }
  return mended;
}
