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
 * adapter's (koreanLemma in korean.ts), read from Kiwi's morphemes:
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
 */
import type { KiwiBuilder } from 'kiwi-nlp';
import type { Analyser, Token } from '../tokenizer';
import { normalizeWord } from '../tokenizer';
import { download } from './download';
import type { LoadedAnalyser } from './index';
import { koreanLemma, type Morpheme } from './korean';
import { KIWI_WASM, kiwiModelFiles, type KiwiFile } from './kiwi-urls';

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
const VERB_STEMS = new Set(['VV', 'VX', 'XSV']);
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
      out[out.length - 1] = { surface: last.surface + morpheme.surface, tag: 'VV' };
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
  const { joined, parts } = joinCompounds(joinHeadwords(readable(morphemes)));
  const lemma = koreanLemma(joined) ?? text;
  const token: Token = { text, isWord: true, lemma: normalizeWord(lemma, 'ko') };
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

/**
 * Download every file, reporting the fraction of all their bytes; 1 is
 * reported once, when the last file is in memory.
 */
async function downloadAll(files: KiwiFile[], onProgress: (fraction: number) => void): Promise<Uint8Array[]> {
  const total = files.reduce((sum, file) => sum + file.bytes, 0);
  const got = new Map<string, number>();
  const report = () => {
    const done = [...got.values()].reduce((sum, bytes) => sum + bytes, 0);
    onProgress(Math.min(done / total, 0.999));
  };
  const bytes = await Promise.all(
    files.map((file) =>
      download(file.url, (fraction) => {
        got.set(file.url, fraction * file.bytes);
        report();
      }),
    ),
  );
  onProgress(1);
  return bytes;
}

/** Download Kiwi and its model (reporting progress), build it, and return the analyser. */
export async function loadKiwi(onProgress: (fraction: number) => void): Promise<LoadedAnalyser> {
  const model = kiwiModelFiles();
  const [wasm, ...modelBytes] = await downloadAll([KIWI_WASM, ...model], onProgress);
  const { KiwiBuilder } = await import('kiwi-nlp');
  // Kiwi fetches its WebAssembly by address: given the stored bytes, so it is not downloaded twice.
  const wasmAddress = URL.createObjectURL(new Blob([wasm as BlobPart], { type: 'application/wasm' }));
  let builder: KiwiBuilder;
  try {
    builder = await KiwiBuilder.create(wasmAddress);
  } finally {
    URL.revokeObjectURL(wasmAddress);
  }
  const modelFiles = Object.fromEntries(model.map((file, i) => [file.name, modelBytes[i]!]));
  const kiwi = await builder.build({ modelFiles, modelType: 'cong', loadMultiDict: false, loadTypoDict: false });
  // Kiwi frees nothing on request: its memory stays until the page reloads, like lindera's (see analyserWasStarted).
  return { analyser: kiwiAnalyser(kiwi as unknown as KiwiTokenizer), release: () => {} };
}
