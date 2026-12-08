/**
 * Chinese words from the lindera analyser with the CC-CEDICT dictionary.
 *
 * Each piece lindera cuts is one token. A piece is a word when it has a
 * letter (\p{L}): Han characters, and Latin words, which lindera does not know
 * and gives one piece each (the spaces between them fall in the gaps and
 * become non-word tokens). Punctuation, digits and spaces are not words.
 * Chinese does not inflect, so a word's saved form (lemma) is the word itself,
 * written in the script the reader chose (chinese-script.ts): 电话 printed in
 * a mainland book is saved as 電話 when the reader reads Chinese as written in
 * Taiwan, so it shares a level with 電話 printed in a Taiwanese book. A word
 * the dictionary does not know is saved as printed.
 *
 * The dictionary's columns per piece are: [4] pinyin with tone numbers
 * ("dian4 hua4"), [5] traditional form, [6] simplified form, [7...] the
 * CC-CEDICT senses separated by '/' (a comma inside a sense splits it over
 * further columns, so they are joined again with ',').
 *
 * For a known word of two or more characters the token carries its reading
 * (pinyin with tone marks, syllables joined: diànhuà; or in Zhuyin, or both,
 * as the reader chose, see readingText; Taiwan's pronunciation when the
 * dictionary notes one and the reader reads Chinese as in Taiwan), a gloss (the first few
 * senses, without the "CL:" classifier items), and, when the traditional form
 * differs from the printed one, that form as `lookup`: Wiktionary keeps its
 * Chinese entries on the traditional page, so asking for 電話 directly saves
 * the hop through the "see 電話" pointer on 电话.
 *
 * A single character takes its entry from a separate table instead
 * (hanzi-table.ts, built from all of CC-CEDICT by
 * scripts/build-hanzi-table.mjs), because lindera's dictionary keeps one entry
 * per character and for characters with several readings it is often the
 * wrong one: 了 comes out as liao4 "unofficial variant of 瞭", 给 as ji3, 着 as
 * zhuo2. The table lists every reading, commonest first, so the gloss has one
 * line per reading, pinyin and gloss separated by a tab (了: "le\t(completed
 * action marker)" then "liǎo\tto finish"). The reading is set only when there
 * is just one (我 wǒ), and the lookup form only when the character stands for
 * one traditional character (着 → 著, but not 发, which is 發 or 髮). The
 * same rule picks a single character's traditional saved form, so 发 stays 发;
 * its simplified saved form comes from the character table in simplified.ts.
 * The table is its own chunk, loaded with the analyser; if it fails to load,
 * single characters get nothing, and a character not in it gets nothing.
 *
 * Names are not in the dictionary, so 骆闻舟 comes out as 骆, 闻, 舟, each a
 * known single character.
 *
 * Lindera cuts a run of characters into the fewest dictionary words, rare or not; once the word counts are
 * loaded, each run is split again by how often its words are used (chinese-words.ts).
 */
import type { Analyser, Token } from '../tokenizer';
import { normalizeWord } from '../tokenizer';
import { chineseReading, chineseScript } from '../chinese-script';
import { toSimplified } from '../simplified';
import { analyserBookText, type LoadedAnalyser } from './index';
import { download } from './download';
import { chineseWords, loadChineseWords, resplit, setBookNames } from './chinese-words';
import { bookNames, commonCharacters } from './chinese-names';
import { field, place, readPieces, type LinderaPiece, type LinderaTokenizer, type Placed } from './lindera';
import { glossOfSenses, pinyinWithToneMarks, shownSenses } from './pinyin';
import { numberedOf, zhuyinOf } from './zhuyin';
import wasmUrl from 'lindera-wasm-cc-cedict-web/lindera_wasm_bg.wasm?url';

export { pinyinWithToneMarks };

const MAX_SENSES = 4;
const MAX_GLOSS = 120;

/**
 * The first senses of a CC-CEDICT entry, joined with "; ": classifier items
 * (CL:部[bu4]) dropped, pinyin in square brackets given tone marks, and at
 * most four senses or about 120 characters (the first sense is always kept).
 */
export function glossOf(senseColumns: readonly string[]): string | undefined {
  return glossOfSenses(senseColumns.join(',').split('/'), MAX_SENSES, MAX_GLOSS);
}

/**
 * Every sense of a CC-CEDICT entry, for the word's Definitions (first-page check, 8 Dec 2026): the gloss keeps only
 * the first few, and a word's other uses come later in its entry (被 "quilt", then "by", the passive; 頭 "head", then
 * the classifier for livestock). Undefined when the gloss already holds them all.
 */
export function allSensesOf(senseColumns: readonly string[]): string[] | undefined {
  const senses = shownSenses(senseColumns.join(',').split('/'));
  const gloss = glossOf(senseColumns) ?? '';
  return senses.length > gloss.split('; ').length ? senses : undefined;
}

/** What the single-character table gives one character: the token fields it sets. */
export interface HanziEntry {
  /** One line per reading, `pinyin + '\t' + gloss`, commonest first. */
  gloss: string;
  /** The pinyin, only when the character has a single reading. */
  reading?: string;
  /** The traditional form, when it differs and is unambiguous. */
  lookup?: string;
}

export type HanziTable = ReadonlyMap<string, HanziEntry>;

/**
 * Read the table's text (hanzi-table.ts): one row per character, tab-separated:
 * the character, its traditional form or '', then pinyin and gloss per reading.
 */
export function parseHanziTable(text: string): HanziTable {
  const table = new Map<string, HanziEntry>();
  for (const row of text.split('\n')) {
    const [key, lookup, ...fields] = row.split('\t');
    if (!key || fields.length < 2) continue;
    const lines: string[] = [];
    for (let i = 0; i + 1 < fields.length; i += 2) lines.push(`${fields[i]}\t${fields[i + 1]}`);
    const entry: HanziEntry = { gloss: lines.join('\n') };
    if (lines.length === 1) entry.reading = fields[0]!;
    if (lookup) entry.lookup = lookup;
    table.set(key, entry);
  }
  return table;
}

/** CC-CEDICT pinyin with tone numbers ("dian4 hua4") written as the reader chose: pinyin, Zhuyin, or both. */
export function readingText(numbered: string): string {
  const style = chineseReading();
  if (style === 'pinyin') return pinyinWithToneMarks(numbered);
  const zhuyin = zhuyinOf(numbered);
  return style === 'zhuyin' ? zhuyin : `${zhuyin} ${pinyinWithToneMarks(numbered)}`;
}

/** A table reading, one tone-marked syllable per character ("diàn"), written as the reader chose. */
const characterReading = (marked: string) => (chineseReading() === 'pinyin' ? marked : readingText(numberedOf(marked)));

/** The table's first (commonest) reading of a character, tone-marked. */
const firstReading = (entry: HanziEntry) => entry.gloss.split('\n')[0]?.split('\t')[0] ?? '';

/** The table's entry for a character, its readings written as the reader chose. */
function writtenEntry(entry: HanziEntry): HanziEntry {
  if (chineseReading() === 'pinyin') return entry;
  const gloss = entry.gloss
    .split('\n')
    .map((line) => {
      const [marked, meaning] = line.split('\t');
      return `${characterReading(marked!)}\t${meaning ?? ''}`;
    })
    .join('\n');
  return { ...entry, gloss, ...(entry.reading && { reading: characterReading(entry.reading) }) };
}

/** A single character's saved form in the reader's script: its traditional form when the table gives one, else its simplified form. */
function characterForm(text: string, entry: HanziEntry | undefined): string {
  return chineseScript() === 'traditional' ? (entry?.lookup ?? text) : toSimplified(text);
}

const TAIWAN_READING = /^Taiwan pr\. \[([^\]]+)\]$/;

/** The pinyin a word is read with: Taiwan's, when the dictionary notes one and the reader reads Chinese as in Taiwan. */
function numberedReading(piece: LinderaPiece): string | undefined {
  const standard = field(piece, 4);
  if (chineseScript() !== 'traditional') return standard;
  const senses = piece.details.slice(7).join(',').split('/');
  for (const sense of senses) {
    const taiwan = TAIWAN_READING.exec(sense.trim());
    if (taiwan) return taiwan[1];
  }
  return standard;
}

function wordToken(text: string, piece: LinderaPiece, table: HanziTable | undefined): Token {
  const lemma = (form: string) => normalizeWord(form, 'zh');
  if ([...text].length === 1) {
    const entry = table?.get(text);
    const token: Token = { text, isWord: true, ...(entry && writtenEntry(entry)), lemma: lemma(characterForm(text, entry)) };
    // The table keeps a short gloss per reading; the analyser's entry has all the senses of the reading it chose.
    const senses = !piece.is_unknown && entry && firstReading(entry) === pinyinWithToneMarks(field(piece, 4) ?? '') ? allSensesOf(piece.details.slice(7)) : undefined;
    if (senses) token.senses = senses;
    return token;
  }
  const token: Token = { text, isWord: true, lemma: lemma(text) };
  if (piece.is_unknown) return token;
  const pinyin = numberedReading(piece);
  if (pinyin) token.reading = readingText(pinyin);
  const gloss = glossOf(piece.details.slice(7));
  if (gloss) token.gloss = gloss;
  const senses = allSensesOf(piece.details.slice(7));
  if (senses) token.senses = senses;
  const traditional = field(piece, 5);
  if (traditional && traditional !== text) token.lookup = traditional;
  const saved = chineseScript() === 'traditional' ? traditional : field(piece, 6);
  if (saved) token.lemma = lemma(saved);
  return token;
}

/**
 * Turn lindera's pieces for a text into tokens that cover the text exactly, one
 * per piece; text no piece covers becomes non-word tokens. Single characters
 * take their entry from `table` when given.
 */
export function chineseTokens(text: string, pieces: readonly LinderaPiece[], table?: HanziTable): Token[] {
  return placedTokens(text, place(text, pieces), table);
}

/** Tokens from pieces already placed in the text (see chineseTokens). */
function placedTokens(text: string, placed: readonly Placed[], table?: HanziTable): Token[] {
  const tokens: Token[] = [];
  let position = 0;
  for (const { start, end, piece } of placed) {
    if (start > position) tokens.push({ text: text.slice(position, start), isWord: false });
    const pieceText = text.slice(start, end);
    tokens.push(/\p{L}/u.test(pieceText) ? wordToken(pieceText, piece, table) : { text: pieceText, isWord: false });
    position = end;
  }
  if (position < text.length) tokens.push({ text: text.slice(position), isWord: false });
  return tokens;
}

/** An analyser over a lindera tokenizer. Each call frees lindera's token objects once read. */
export function chineseAnalyser(tokenizer: LinderaTokenizer, table?: HanziTable): Analyser {
  return {
    tokenize(text) {
      // Once the word counts are loaded, runs of characters are split again by them (chinese-words.ts).
      const placed = place(text, readPieces(tokenizer, text));
      const words = chineseWords();
      return placedTokens(text, words ? resplit(text, placed, tokenizer, words) : placed, table);
    },
  };
}

/** The single-character table, from its own chunk; undefined when it fails to load. */
async function loadHanziTable(): Promise<HanziTable | undefined> {
  try {
    return parseHanziTable((await import('./hanzi-table')).default);
  } catch (error) {
    console.warn('Chinese character table did not load; single characters get no entry', error);
    return undefined;
  }
}

/** Download the dictionary (reporting progress), start lindera with it, and return the analyser. */
export async function loadChinese(onProgress: (fraction: number) => void): Promise<LoadedAnalyser> {
  const tablePromise = loadHanziTable();
  // Without the counts (offline before they were ever fetched), lindera's own split is used.
  const wordsPromise = loadChineseWords();
  const bytes = await download(wasmUrl, onProgress);
  const lindera = await import('lindera-wasm-cc-cedict-web');
  await lindera.default({ module_or_path: bytes });
  const builder = new lindera.TokenizerBuilder();
  builder.setDictionary('embedded://cc-cedict');
  builder.setMode('normal');
  // build() consumes the builder, so only the tokenizer needs freeing.
  const tokenizer = builder.build();
  const table = await tablePromise;
  await wordsPromise;
  // The names of the book shown, and of each book shown after it (chinese-names.ts).
  const prepare = async (texts: string[]) => {
    const list = chineseWords();
    setBookNames(list ? bookNames(texts, tokenizer, commonCharacters(list)) : []);
  };
  await prepare(await analyserBookText.blocks().catch(() => []));
  return { analyser: chineseAnalyser(tokenizer, table), release: () => tokenizer.free(), prepare };
}
