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
import { readableGloss } from '../cedict-wording';
import { chinesePlaces } from './chinese-places';
import { field, type LinderaPiece, type LinderaTokenizer, type Placed } from './lindera';
import { glossOfSenses, pinyinWithToneMarks, shownSenses } from './pinyin';
import { numberedOf } from './zhuyin';
import { readingText } from '../chinese-reading-style';
import { readingsOf, type HanziEntry, type HanziTable } from './hanzi-entries';
import { aroundEndings, aspectAt, chineseEndings, doubledWord, SAID_TWICE } from './chinese-endings';
import { chineseWords, isBesideDot, isKeptName, keyOf } from './chinese-words';
import { doubledEnding } from '../doubled-words';
import { nameGloss } from './chinese-names';
import { noteVariantMet } from './chinese-variants';
import { characterReadingHere } from './chinese-character-readings';

export { parseHanziTable, type HanziEntry, type HanziTable } from './hanzi-entries';


export { pinyinWithToneMarks };

const MAX_SENSES = 4;
const MAX_GLOSS = 120;

/**
 * The first senses of a CC-CEDICT entry, joined with "; ": classifier items
 * (CL:部[bu4]) dropped, pinyin in square brackets given tone marks, and at
 * most four senses or about 120 characters (the first sense is always kept).
 */
export function glossOf(senseColumns: readonly string[]): string | undefined {
  const gloss = glossOfSenses(senseColumns.join(',').split('/'), MAX_SENSES, MAX_GLOSS);
  return gloss && readableGloss(gloss);
}

/**
 * Every sense of a CC-CEDICT entry, for the word's Definitions (first-page check, 8 Dec 2026): the gloss keeps only
 * the first few, and a word's other uses come later in its entry (被 "quilt", then "by", the passive; 頭 "head", then
 * the classifier for livestock). Undefined when the gloss already holds them all.
 */
export function allSensesOf(senseColumns: readonly string[]): string[] | undefined {
  const senses = shownSenses(senseColumns.join(',').split('/')).map(readableGloss);
  const gloss = glossOf(senseColumns) ?? '';
  return senses.length > gloss.split('; ').length ? senses : undefined;
}

/** A table reading, one tone-marked syllable per character ("diàn"), written as the reader chose. */
const characterReading = (marked: string) => (chineseReading() === 'pinyin' ? marked : readingText(numberedOf(marked)));

/** The table's first (commonest) reading of a character, tone-marked. */
const firstReading = (entry: HanziEntry) => readingsOf(entry)[0] ?? '';

/** The table's entries worded for a reader, each made once: a page has the same characters many times. */
const readableEntries = new WeakMap<HanziEntry, HanziEntry>();

function readableEntry(entry: HanziEntry): HanziEntry {
  let made = readableEntries.get(entry);
  if (!made) {
    made = { ...entry, gloss: readableGloss(entry.gloss) };
    readableEntries.set(entry, made);
  }
  return made;
}

/** The table's entry for a character, worded for a reader, its readings written as the reader chose. */
function writtenEntry(listed: HanziEntry): HanziEntry {
  const entry = readableEntry(listed);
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

/**
 * A piece's gloss and senses, made once for each piece: the page keeps one piece for each dictionary entry
 * (chinese-shared-pieces.ts), so the words met many times in a book share them too, rather than each place holding
 * its own copy (23 Dec 2026).
 */
const sensesByPiece = new WeakMap<LinderaPiece, { gloss: string | undefined; senses: string[] | undefined }>();

function sensesOf(piece: LinderaPiece): { gloss: string | undefined; senses: string[] | undefined } {
  let made = sensesByPiece.get(piece);
  if (!made) {
    const columns = piece.details.slice(7);
    made = { gloss: glossOf(columns), senses: allSensesOf(columns) };
    sensesByPiece.set(piece, made);
  }
  return made;
}

function wordToken(text: string, piece: LinderaPiece, table: HanziTable | undefined): Token {
  const lemma = (form: string) => normalizeWord(form, 'zh');
  if ([...text].length === 1) {
    const entry = table?.get(text);
    const token: Token = { text, isWord: true, ...(entry && writtenEntry(entry)), lemma: lemma(characterForm(text, entry)) };
    // A character of several readings shows the one it is most often read with, the table's first: with none, 水, 和
    // and 了 showed no pinyin at all (Ane, 18 Dec 2026). Not the analyser's, which reads 好 alone as hào. A name's
    // capital reading (Shuǐ) only when the character has no other.
    if (entry && !token.reading) {
      const readings = readingsOf(entry);
      const reading = readings.find((one) => one === one.toLowerCase()) ?? readings[0];
      if (reading) token.reading = characterReading(reading);
    }
    // The table keeps a short gloss per reading; the analyser's entry has all the senses of the reading it chose.
    const senses = !piece.is_unknown && entry && firstReading(entry) === pinyinWithToneMarks(field(piece, 4) ?? '') ? sensesOf(piece).senses : undefined;
    if (senses) token.senses = senses;
    return token;
  }
  const token: Token = { text, isWord: true, lemma: lemma(text) };
  if (piece.is_unknown) return token;
  const pinyin = numberedReading(piece);
  if (pinyin) token.reading = readingText(pinyin);
  const { gloss: given, senses } = sensesOf(piece);
  const gloss = given ?? (isKeptName(piece) ? nameGloss(text, isBesideDot(piece)) : undefined);
  if (gloss) token.gloss = gloss;
  // What a verb's result or direction adds (看不懂: -不懂 "can't understand"), for the word panel's row.
  const doubled = doubledWord(text, gloss, isListed);
  const endings = doubled ? [doubled] : chineseEndings(text, gloss, table);
  if (endings.length > 0) token.endings = endings;
  if (senses) token.senses = senses;
  const traditional = field(piece, 5);
  if (traditional && traditional !== text) token.lookup = traditional;
  const saved = chineseScript() === 'traditional' ? traditional : field(piece, 6);
  if (saved) token.lemma = lemma(saved);
  // Saved under the dictionary's spelling before 17 Dec 2026: its level moves here (chinese-variants.ts).
  if (piece.filedAs && saved === traditional && token.lemma) noteVariantMet(token.lemma, lemma(piece.filedAs));
  return token;
}

/** Tokens from pieces already placed in the text (see chineseTokens). */
export function placedTokens(text: string, placed: readonly Placed[], table?: HanziTable): Token[] {
  const tokens: Token[] = [];
  let position = 0;
  for (const { start, end, piece } of placed) {
    if (start > position) tokens.push({ text: text.slice(position, start), isWord: false });
    const pieceText = text.slice(start, end);
    tokens.push(/\p{L}/u.test(pieceText) ? wordToken(pieceText, piece, table) : { text: pieceText, isWord: false });
    position = end;
  }
  if (position < text.length) tokens.push({ text: text.slice(position), isWord: false });
  const joined = withoutThrice(withFourCharacterDoubles(tokens));
  splitEndings(joined, table);
  readCharactersHere(joined, table);
  return withSplitWordsWhole(joined, placed, table);
}

/**
 * The words with the two halves of each verb printed apart, and what stands between them, made one word, read as the
 * whole word: 见了面 is 见面 "to meet" (chinese-split-words.ts). 了, 着 or 过 between them stays in its row of endings.
 */
function withSplitWordsWhole(tokens: Token[], placed: readonly Placed[], table: HanziTable | undefined): Token[] {
  const wholes = new Map(placed.flatMap(({ start, whole, wholeEnd }) => (whole && wholeEnd ? [[start, { whole, end: wholeEnd }] as const] : [])));
  if (wholes.size === 0) return tokens;
  const out: Token[] = [];
  let position = 0;
  for (let i = 0; i < tokens.length; i++) {
    const found = wholes.get(position);
    if (!found) {
      out.push(tokens[i]!);
      position += tokens[i]!.text.length;
      continue;
    }
    let text = '';
    let last = i;
    for (; position + text.length < found.end; last++) text += tokens[last]!.text;
    const { endings: _, ...whole } = wordToken(found.whole.surface, found.whole, table);
    const aspect = aspectAt([tokens[i + 1]!.text], 0);
    out.push({ lookup: found.whole.surface, ...whole, text, ...(aspect && { endings: [`${tokens[i + 1]!.text}/ZH`] }) });
    position += text.length;
    i = last - 1;
  }
  return out;
}

/**
 * A two-character word said twice the AABB way, which the dictionary does not list and the analyser cuts as A | AB | B
 * (干 | 干净 | 净 for 干干净净 "spotlessly clean"): one word, saved and looked up as AB, which has the definitions, and
 * marked for the word panel's row (doubled-words.ts).
 */
/** Whether the word list has a word; every word counts while the list is not loaded. */
const isListed = (word: string): boolean => chineseWords()?.counts.has(keyOf(word)) ?? true;

/**
 * A word said three times (好好好 "OK, OK, OK", cut as 好好 | 好) is not one said twice: its doubled mark goes, so the
 * row says nothing.
 */
function withoutThrice(tokens: Token[]): Token[] {
  const textAt = (i: number) => (tokens[i]?.isWord ? tokens[i]!.text : null);
  tokens.forEach((token, i) => {
    const base = token.endings?.find((ending) => ending.includes('/TW'))?.split('/')[0];
    if (!base || [...base].length !== 1) return;
    if (textAt(i + 1)?.startsWith(base) || textAt(i - 1)?.endsWith(base)) token.endings = token.endings!.filter((ending) => !ending.includes('/TW'));
    if (token.endings?.length === 0) delete token.endings;
  });
  return tokens;
}

function withFourCharacterDoubles(tokens: Token[]): Token[] {
  const out: Token[] = [];
  const single = (token: Token | undefined) => token?.isWord === true && [...token.text].length === 1;
  for (let i = 0; i < tokens.length; i++) {
    const [a, ab, b, d] = [tokens[i]!, tokens[i + 1], tokens[i + 2], tokens[i + 3]];
    const pair = ab?.isWord ? [...ab.text] : [];
    if (single(a) && single(b) && pair.length === 2 && a.text === pair[0] && b!.text === pair[1] && pair[0] !== pair[1]) {
      out.push({ ...ab!, text: a.text + ab!.text + b!.text, endings: [doubledWord(a.text + ab!.text + b!.text, ab!.gloss)!] });
      i += 2;
      continue;
    }
    // 说 | 说 | 笑 | 笑: cut into its characters, where AB (说笑) is a listed word or both are verbs often said twice. Its
    // type is known once it is looked up.
    if (single(a) && single(ab) && single(b) && single(d) && a.text === ab!.text && b!.text === d!.text && a.text !== b!.text && (chineseWords()?.counts.has(keyOf(a.text + b!.text)) || (SAID_TWICE.has(a.text) && SAID_TWICE.has(b!.text)))) {
      const base = a.text + b!.text;
      out.push({ text: a.text + ab!.text + b!.text + d!.text, isWord: true, lemma: normalizeWord(base, 'zh'), endings: [doubledEnding(base, 'Q')] });
      i += 3;
      continue;
    }
    out.push(a);
  }
  return out;
}

/** A lone character of several readings read as the word after it says (chinese-character-readings.ts). */
function readCharactersHere(tokens: Token[], table: HanziTable | undefined): void {
  if (!table) return;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (!token.isWord || [...token.text].length !== 1) continue;
    const entry = table.get(token.text);
    if (!entry?.gloss.includes('\n')) continue;
    const next = tokens[i + 1]?.isWord ? tokens[i + 1]!.text : null;
    // Said twice with 了 or 一 between (數了數, 看一看): the second as the first.
    const first = tokens[i - 2];
    const twice = first?.text === token.text && (tokens[i - 1]?.text === '了' || tokens[i - 1]?.text === '一') ? first.reading : undefined;
    // A number in digits is no word of its own: 3只.
    const before = tokens[i - 1]?.text ?? null;
    const reading = characterReadingHere(token.text, before, next, readingsOf(entry));
    if (twice) token.reading = twice;
    else if (reading) token.reading = characterReading(reading);
  }
}

/**
 * What the words printed around a verb add to it, shown in its row of endings (see aroundEndings): its result or
 * direction (吃 下, 看 不 到), then 了, 着 or 过; 一 before a quick move (一 摆手); the verb said twice (问 问).
 */
function splitEndings(tokens: Token[], table: HanziTable | undefined): void {
  const wordAt = (i: number) => (tokens[i]?.isWord ? tokens[i]!.text : null);
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (!token.isWord) continue;
    const next = [wordAt(i + 1), wordAt(i + 2), wordAt(i + 3), wordAt(i + 4)];
    if (token.endings) {
      // A word with its ending inside it (看见) takes only what comes after it: 看见 了.
      if (aspectAt(next, 0)) {
        token.endings = [...token.endings, `${next[0]}/ZH`];
        i += 1;
      }
      continue;
    }
    const { endings, covered } = aroundEndings(token, wordAt(i - 1), next, table);
    if (endings.length === 0) continue;
    token.endings = endings;
    // The words an ending stands for are not verbs with endings of their own: 吃 完 了 is one verb's row.
    i += covered;
  }
}

/** An analyser over a lindera tokenizer. Each call frees lindera's token objects once read. */
export function chineseAnalyser(tokenizer: LinderaTokenizer, table?: HanziTable): Analyser {
  return {
    tokenize(text) {
      // Once the word counts are loaded, runs of characters are split again by them (chinese-words.ts).
      return placedTokens(text, chinesePlaces(tokenizer, text), table);
    },
  };
}
