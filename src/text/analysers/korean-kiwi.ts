/**
 * Korean words from Kiwi (Korean Intelligent Word Identifier), the larger and
 * more accurate of the two Korean analysers (see index.ts).
 *
 * Kiwi cuts the text into morphemes, each with its dictionary form and tag:
 * 물었습니다 is 묻/VV-I + 었/EP + 습니다/EF, so it knows 물었다 is "asked"
 * (묻다) and not "bit" (물다). A reader sees one word between spaces, so the
 * morphemes join into one token again, as in the lindera adapter (korean.ts):
 * morphemes with no gap between them are one word, and only punctuation and
 * symbols (tags starting with S, other than SL for Latin letters, SH for
 * Hanja and SN for digits, and Kiwi's W_ tags for addresses and emoji) break
 * it. A run with no letter in it is not a word.
 *
 * The word's dictionary form comes from the same rules as the lindera
 * adapter's (koreanDictionaryLemma in korean.ts, with the headwords the
 * dictionary lists whole: 듯싶다, 크디크다), read from Kiwi's morphemes:
 *
 * - The tag's irregular-conjugation mark is dropped (VV-I is VV): Kiwi already
 *   gives the stem in its dictionary spelling (묻, 아름답).
 * - Nouns, roots, Latin and Hanja written together are one compound, saved
 *   whole and listing its parts for looking up when the whole has no entry:
 *   금도끼를 → 금도끼 (금 + 도끼). Kiwi, unlike ko-dic, does not chop names it
 *   does not know into fragments, so none of the lindera adapter's repairs
 *   for that are needed.
 * - Hanja printed after a Hangul word as a gloss (출창出窓을) is left out of the
 *   dictionary form, as in the lindera adapter.
 * - Kiwi's marks for a normalised final consonant (Z_ tags) carry no meaning
 *   and are passed over.
 * - Kiwi cuts finer than a dictionary's headwords in a few regular ways, so
 *   those pieces join again: number words (열 + 여덟 → 열여덟, 열 + 두 →
 *   열두), a counting noun after a noun (주인 + 놈 → 주인놈), a doubled
 *   adverb (가끔 + 가끔 → 가끔가끔), an adverb before 하다, 되다 or 나다
 *   (못하다, 잘나다, 두근두근하다; not 안, which negates the verb after it),
 *   아니 before 하다 (아니하다), and a noun before 없이 (두말없이).
 * - A verb whose stem ends in ㄹ drops it before some endings (알다: 아는, 아세요), and Kiwi then sometimes reads the
 *   stem left as another word: 아는 as 아 "a (the letter)" + the particle 는, 아세요 as the cry 아 + an ending. An
 *   ending can only follow a verb, and 아는 before a noun is always "who knows", so both are read as the verb
 *   (see rieulVerbs).
 */
import type { Analyser, Token } from '../tokenizer';
import { normalizeWord } from '../tokenizer';
import { downloadAll } from './download';
import { analyserRefined, type LoadedAnalyser } from './index';
import type { KiwiBuildRequest } from './kiwi.worker';
import { koreanDictionaryLemma, koreanHead, koreanWordClass, type Morpheme } from './korean';
import { KIWI_DOWNLOAD_SHARE, KIWI_WASM, kiwiModelFiles, type KiwiFile } from './kiwi-urls';
import { ownBuffer, PreparedAnalyser, readyForBook, startAnalyserWorker, type PiecesBackend, type Segment } from './prepared';

/** What the adapter reads of one of Kiwi's morphemes; positions are in UTF-16 code units, like JavaScript's. */
export interface KiwiMorpheme {
  str: string;
  tag: string;
  position: number;
  length: number;
}

/** Tags of nouns that join into one compound when written together. */
const COMPOUNDING = new Set(['NNG', 'NNP', 'NNB', 'NR', 'XR', 'SL', 'SH', 'UNKNOWN']);
/** One-syllable verb stems that make one dictionary verb with the adverb before them. */
const ADVERB_VERBS = new Set(['하', '되', '나']);
const VERB_STEMS = new Set(['VV', 'VX', 'XSV', 'XSA']);
/** Tags a part needs to be offered for looking up on its own. */
const PART_TAGS = new Set(['NNG', 'NNP', 'XR']);
const HANJA_ONLY = /^\p{Script=Han}+$/u;
const HANGUL = /\p{Script=Hangul}/u;

/** The tag without Kiwi's marks for irregular (-I) and regular (-R) conjugation; UN, an unknown morpheme, as the lindera adapter names it. */
function plainTag(tag: string): string {
  const plain = tag.replace(/-[A-Z]$/, '');
  return plain === 'UN' ? 'UNKNOWN' : plain;
}

/** Punctuation, symbols, and Kiwi's addresses, emoji and the like: none is part of a word. */
function breaksWord(morpheme: KiwiMorpheme): boolean {
  const tag = plainTag(morpheme.tag);
  if (tag.startsWith('W_')) return true;
  return tag.startsWith('S') && tag !== 'SL' && tag !== 'SH' && tag !== 'SN';
}

/** The word's morphemes as the lemma rules read them: Z_ marks dropped, a Hanja gloss after Hangul dropped. */
function readable(morphemes: readonly KiwiMorpheme[]): Morpheme[] {
  const plain = morphemes.map((m) => ({ surface: m.str, tag: plainTag(m.tag) })).filter((m) => !m.tag.startsWith('Z'));
  const firstHangul = plain.findIndex((m) => HANGUL.test(m.surface));
  if (firstHangul < 0) return plain;
  return plain.filter((m, i) => i <= firstHangul || !(m.tag === 'SH' && HANJA_ONLY.test(m.surface)));
}

/** Stems of common verbs ending in ㄹ, by the syllable left when the ㄹ drops (알다: 아는, 아세요). */
const RIEUL_STEMS: Record<string, string> = { 아: '알', 어: '얼', 여: '열', 우: '울', 노: '놀', 사: '살', 파: '팔', 부: '불', 드: '들', 무: '물' };
/** Tags of the words Kiwi takes such a syllable for instead: the cry 아, the noun 아, the old pronoun 여. */
const MISREAD_AS = new Set(['IC', 'NNG', 'NP']);
/** Ending tags, which only ever follow a verb's stem. */
const isEnding = (tag: string) => tag === 'EP' || tag === 'EF' || tag === 'EC' || tag === 'ETM' || tag === 'ETN';
/** Words Kiwi reads as a noun with the particle 는 that are always a ㄹ verb before a noun (아는 사람 "a person who knows"). */
const RIEUL_BEFORE_NOUN = new Set(['아', '어', '여']);

/**
 * A ㄹ verb that Kiwi read as another word (see the list at the top of this file): its stem given back, with the
 * ending 는 that makes it describe a noun.
 */
function rieulVerbs(morphemes: readonly Morpheme[]): Morpheme[] {
  const [first, second] = morphemes;
  if (!first || !second || !MISREAD_AS.has(first.tag)) return [...morphemes];
  const stem = RIEUL_STEMS[first.surface];
  if (!stem) return [...morphemes];
  if (isEnding(second.tag)) return [{ surface: stem, tag: 'VV' }, ...morphemes.slice(1)];
  if (morphemes.length === 2 && second.surface === '는' && RIEUL_BEFORE_NOUN.has(first.surface)) return [{ surface: stem, tag: 'VV' }, { surface: '는', tag: 'ETM' }];
  return [...morphemes];
}

/** Join what Kiwi cut finer than a dictionary's headword (see the list at the top of this file), other than noun compounds. */
function joinHeadwords(morphemes: readonly Morpheme[]): Morpheme[] {
  const out: Morpheme[] = [];
  for (const morpheme of morphemes) {
    const last = out[out.length - 1];
    if (last && last.tag === 'MAG' && morpheme.tag === 'MAG' && morpheme.surface !== '없이') {
      out[out.length - 1] = { surface: last.surface + morpheme.surface, tag: 'MAG' };
    } else if (
      last &&
      VERB_STEMS.has(morpheme.tag) &&
      ADVERB_VERBS.has(morpheme.surface) &&
      ((last.tag === 'MAG' && last.surface !== '안') || (last.tag === 'IC' && last.surface === '아니' && morpheme.surface === '하'))
    ) {
      // 하 as an adjective-forming suffix makes an adjective (캄캄 + 하: 캄캄하다 "pitch-dark").
      out[out.length - 1] = { surface: last.surface + morpheme.surface, tag: morpheme.tag === 'XSA' ? 'VA' : 'VV' };
    } else if (last && last.tag === 'NR' && morpheme.tag === 'MM') {
      out[out.length - 1] = { surface: last.surface + morpheme.surface, tag: 'NR' };
    } else {
      out.push(morpheme);
    }
  }
  return out;
}

/**
 * The morphemes with each run of compounding nouns joined into one noun, and
 * the parts of the first such run when it had more than one.
 */
function joinCompounds(morphemes: readonly Morpheme[]): { joined: Morpheme[]; parts?: string[] } {
  const joined: Morpheme[] = [];
  let parts: string[] | undefined;
  let run: Morpheme[] = [];
  const flush = () => {
    if (run.length === 0) return;
    if (run.length > 1 && parts === undefined && run.every((m) => PART_TAGS.has(m.tag))) parts = run.map((m) => normalizeWord(m.surface, 'ko'));
    joined.push({ surface: run.map((m) => m.surface).join(''), tag: run.length > 1 ? 'NNG' : run[0]!.tag });
    run = [];
  };
  for (const [i, morpheme] of morphemes.entries()) {
    const next = morphemes[i + 1];
    // A suffix between two nouns is inside the compound (저작 + 자 + 표시); one at the end is not (사람들 is 사람).
    const insideCompound = morpheme.tag === 'XSN' && run.length > 0 && next !== undefined && COMPOUNDING.has(next.tag);
    if (COMPOUNDING.has(morpheme.tag) || insideCompound) {
      run.push(morpheme);
    } else if (morpheme.tag === 'MAG' && morpheme.surface === '없이' && run.length > 0) {
      run.push(morpheme);
      // A determiner just before belongs to it too (두 + 말 + 없이 → 두말없이).
      const before = joined[joined.length - 1]?.tag === 'MM' ? joined.pop()!.surface : '';
      const surface = before + run.map((m) => m.surface).join('');
      run = [];
      joined.push({ surface, tag: 'MAG' });
    } else {
      flush();
      joined.push(morpheme);
    }
  }
  flush();
  return parts ? { joined, parts } : { joined };
}

function runToken(text: string, morphemes: readonly KiwiMorpheme[]): Token {
  if (!/\p{L}/u.test(text)) return { text, isWord: false };
  const { joined, parts } = joinCompounds(joinHeadwords(rieulVerbs(readable(morphemes))));
  const lemma = koreanDictionaryLemma(joined) ?? text;
  const token: Token = { text, isWord: true, lemma: normalizeWord(lemma, 'ko') };
  const head = koreanHead(joined);
  if (head) token.head = normalizeWord(head, 'ko');
  const wordClass = koreanWordClass(joined);
  if (wordClass) token.wordClass = wordClass;
  // Parts only for a word saved as the compound itself, not one that goes on with 하다 or 되다.
  if (parts && normalizeWord(parts.join(''), 'ko') === token.lemma) token.parts = parts;
  return token;
}

/**
 * Turn Kiwi's morphemes for a text into tokens that cover the text exactly,
 * one word per run of touching morphemes (see the rule at the top of this
 * file). Text that no morpheme covers becomes non-word tokens.
 */
export function kiwiTokens(text: string, morphemes: readonly KiwiMorpheme[]): Token[] {
  const tokens: Token[] = [];
  let position = 0;
  let run: KiwiMorpheme[] = [];
  let runStart = 0;
  let runEnd = 0;
  const gap = (end: number) => {
    if (end > position) tokens.push({ text: text.slice(position, end), isWord: false });
    position = Math.max(position, end);
  };
  const flushRun = () => {
    if (run.length === 0) return;
    gap(runStart);
    tokens.push(runToken(text.slice(runStart, runEnd), run));
    position = runEnd;
    run = [];
  };
  const sorted = [...morphemes].sort((a, b) => a.position - b.position);
  for (const morpheme of sorted) {
    const start = morpheme.position;
    const end = morpheme.position + morpheme.length;
    if (start < position || end > text.length) continue;
    if (breaksWord(morpheme)) {
      flushRun();
      continue;
    }
    // Kiwi's morphemes can overlap (주 + ᆷ세 both start at 줌), so a run goes on while the next starts within it.
    if (run.length > 0 && start <= runEnd) {
      run.push(morpheme);
      runEnd = Math.max(runEnd, end);
      continue;
    }
    flushRun();
    run = [morpheme];
    runStart = start;
    runEnd = end;
  }
  flushRun();
  gap(text.length);
  return tokens;
}

/** What the adapter needs of a built Kiwi. */
export interface KiwiTokenizer {
  tokenize(text: string): KiwiMorpheme[];
}

export function kiwiAnalyser(kiwi: KiwiTokenizer): Analyser {
  return {
    tokenize(text) {
      return kiwiTokens(text, kiwi.tokenize(text));
    },
  };
}

/** A run of letters, digits and marks: what the page splits a text it has not had back from Kiwi yet into. */
const RUN = /[\p{L}\p{N}\p{M}]+/gu;

/** The runs of letters of a Korean text: its words, as spaces part them. */
function letterRuns(text: string): Segment[] {
  return [...text.matchAll(RUN)].map((match) => ({ index: match.index, segment: match[0] }));
}

/** Korean words from Kiwi running in a worker (kiwi.worker.ts); see PreparedAnalyser. */
export class PreparedKiwi extends PreparedAnalyser<KiwiMorpheme> {
  constructor(backend: PiecesBackend<KiwiMorpheme>, refined: (texts: readonly string[]) => void) {
    super(backend, refined, { name: 'Kiwi', tokens: kiwiTokens, segments: letterRuns });
  }
}

/** Share of the progress bar each step takes: downloading, starting Kiwi, then splitting the shown book. */
const DOWNLOAD_SHARE = KIWI_DOWNLOAD_SHARE;
const START_SHARE = 0.1;

/** Start the worker, hand it the files, and resolve once Kiwi is built there. */
async function startWorker(wasm: Uint8Array, model: KiwiFile[], modelBytes: Uint8Array[]): Promise<{ worker: Worker; backend: PiecesBackend<KiwiMorpheme> }> {
  const worker = new Worker(new URL('./kiwi.worker.ts', import.meta.url), { type: 'module' });
  const files = Object.fromEntries(model.map((file, i) => [file.name, ownBuffer(modelBytes[i]!)]));
  const wasmBuffer = ownBuffer(wasm);
  const message: KiwiBuildRequest = { type: 'build', wasm: wasmBuffer, files };
  return { worker, backend: await startAnalyserWorker<KiwiMorpheme>(worker, { message, transfer: [wasmBuffer, ...Object.values(files)] }, 'Kiwi') };
}

/**
 * Download Kiwi and its model, build it in a worker, split the shown book
 * there, and return the analyser; progress covers all three steps.
 */
export async function loadKiwi(onProgress: (fraction: number) => void): Promise<LoadedAnalyser> {
  const model = kiwiModelFiles();
  const [wasm, ...modelBytes] = await downloadAll([KIWI_WASM, ...model], (fraction) => onProgress(fraction * DOWNLOAD_SHARE));
  const { worker, backend } = await startWorker(wasm!, model, modelBytes);
  const analyser = new PreparedKiwi(backend, (texts) => analyserRefined.notify('ko', texts));
  return readyForBook(analyser, worker, DOWNLOAD_SHARE + START_SHARE, onProgress);
}
