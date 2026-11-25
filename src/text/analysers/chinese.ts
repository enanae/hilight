/**
 * Chinese words from the lindera analyser with the CC-CEDICT dictionary.
 *
 * Each piece lindera cuts is one token. A piece is a word when it has a
 * letter (\p{L}): Han characters, and Latin words, which lindera does not know
 * and gives one piece each (the spaces between them fall in the gaps and
 * become non-word tokens). Punctuation, digits and spaces are not words. A
 * word is saved as printed, simplified or traditional (lemma = the
 * normalised printed form), since Chinese does not inflect.
 *
 * The dictionary's columns per piece are: [4] pinyin with tone numbers
 * ("dian4 hua4"), [5] traditional form, [6] simplified form, [7...] the
 * CC-CEDICT senses separated by '/' (a comma inside a sense splits it over
 * further columns, so they are joined again with ',').
 *
 * For a known word of two or more characters the token carries its reading
 * (pinyin with tone marks, syllables joined: diànhuà), a gloss (the first few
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
 * table is its own chunk, loaded with the analyser; if it fails to load,
 * single characters get nothing, and a character not in it gets nothing.
 *
 * Names are not in the dictionary, so 骆闻舟 comes out as 骆, 闻, 舟, each a
 * known single character.
 */
import type { Analyser, Token } from '../tokenizer';
import { normalizeWord } from '../tokenizer';
import type { LoadedAnalyser } from './index';
import { download } from './download';
import { field, place, readPieces, type LinderaPiece, type LinderaTokenizer } from './lindera';
import wasmUrl from 'lindera-wasm-cc-cedict-web/lindera_wasm_bg.wasm?url';

const MARKS: Record<string, string[]> = {
  a: ['ā', 'á', 'ǎ', 'à'],
  e: ['ē', 'é', 'ě', 'è'],
  i: ['ī', 'í', 'ǐ', 'ì'],
  o: ['ō', 'ó', 'ǒ', 'ò'],
  u: ['ū', 'ú', 'ǔ', 'ù'],
  ü: ['ǖ', 'ǘ', 'ǚ', 'ǜ'],
};

/** Put the tone mark of tone 1 to 4 on the vowel at index i, keeping its case. */
function markVowel(syllable: string, i: number, tone: number): string {
  const vowel = syllable[i]!;
  const lower = vowel.toLowerCase();
  let marked = MARKS[lower]![tone - 1]!;
  if (vowel !== lower) marked = marked.toUpperCase();
  return syllable.slice(0, i) + marked + syllable.slice(i + 1);
}

/**
 * One numbered syllable ("zhuang1", "lu:4", "Zhong1", "men5") with its tone
 * mark: on a or e when there is one, on the o of ou, else on the last vowel.
 * Tone 5 (neutral) gets no mark. Anything that is not a syllable is returned as is.
 */
function markSyllable(numbered: string): string {
  const match = /^([A-Za-züÜ:]+)([1-5])$/.exec(numbered.replace(/u:|v/g, 'ü').replace(/U:|V/g, 'Ü'));
  if (!match) return numbered.replace(/u:/g, 'ü').replace(/U:/g, 'Ü');
  const letters = match[1]!;
  const tone = Number(match[2]);
  if (tone === 5) return letters;
  const lower = letters.toLowerCase();
  let at = lower.search(/[ae]/);
  if (at < 0) at = lower.indexOf('ou');
  if (at < 0) {
    for (let i = lower.length - 1; i >= 0; i--) {
      if ('iouü'.includes(lower[i]!)) {
        at = i;
        break;
      }
    }
  }
  return at < 0 ? letters : markVowel(letters, at, tone);
}

/**
 * CC-CEDICT pinyin ("dian4 hua4") with tone marks and the syllables joined
 * ("diànhuà"). A syllable after the first that starts with a, o or e gets an
 * apostrophe before it (xi1 an1 → xī'ān), as standard pinyin writes it.
 */
export function pinyinWithToneMarks(numbered: string): string {
  let out = '';
  for (const part of numbered.trim().split(/\s+/)) {
    const syllable = markSyllable(part);
    if (out !== '' && /^[aoeāáǎàōóǒòēéěè]/i.test(syllable) && /\p{L}$/u.test(out)) out += "'";
    out += syllable;
  }
  return out;
}

const MAX_SENSES = 4;
const MAX_GLOSS = 120;

/**
 * The first senses of a CC-CEDICT entry, joined with "; ": classifier items
 * (CL:部[bu4]) dropped, pinyin in square brackets given tone marks, and at
 * most four senses or about 120 characters (the first sense is always kept).
 */
export function glossOf(senseColumns: readonly string[]): string | undefined {
  const senses = senseColumns
    .join(',')
    .split('/')
    .map((sense) => sense.trim())
    .filter((sense) => sense !== '' && !sense.startsWith('CL:'))
    .map((sense) => sense.replace(/\[([^\]]+)\]/g, (_, pinyin: string) => `[${pinyinWithToneMarks(pinyin)}]`));
  const kept: string[] = [];
  let length = 0;
  for (const sense of senses) {
    if (kept.length === MAX_SENSES) break;
    const added = (kept.length > 0 ? 2 : 0) + sense.length;
    if (kept.length > 0 && length + added > MAX_GLOSS) break;
    kept.push(sense);
    length += added;
  }
  return kept.length > 0 ? kept.join('; ') : undefined;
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

function wordToken(text: string, piece: LinderaPiece, table: HanziTable | undefined): Token {
  const token: Token = { text, isWord: true, lemma: normalizeWord(text, 'zh') };
  if ([...text].length === 1) {
    const entry = table?.get(text);
    return entry ? { ...token, ...entry } : token;
  }
  if (piece.is_unknown) return token;
  const pinyin = field(piece, 4);
  if (pinyin) token.reading = pinyinWithToneMarks(pinyin);
  const gloss = glossOf(piece.details.slice(7));
  if (gloss) token.gloss = gloss;
  const traditional = field(piece, 5);
  if (traditional && traditional !== text) token.lookup = traditional;
  return token;
}

/**
 * Turn lindera's pieces for a text into tokens that cover the text exactly, one
 * per piece; text no piece covers becomes non-word tokens. Single characters
 * take their entry from `table` when given.
 */
export function chineseTokens(text: string, pieces: readonly LinderaPiece[], table?: HanziTable): Token[] {
  const tokens: Token[] = [];
  let position = 0;
  for (const { start, end, piece } of place(text, pieces)) {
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
      return chineseTokens(text, readPieces(tokenizer, text), table);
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
  const bytes = await download(wasmUrl, onProgress);
  const lindera = await import('lindera-wasm-cc-cedict-web');
  await lindera.default({ module_or_path: bytes });
  const builder = new lindera.TokenizerBuilder();
  builder.setDictionary('embedded://cc-cedict');
  builder.setMode('normal');
  // build() consumes the builder, so only the tokenizer needs freeing.
  const tokenizer = builder.build();
  return { analyser: chineseAnalyser(tokenizer, await tablePromise), release: () => tokenizer.free() };
}
