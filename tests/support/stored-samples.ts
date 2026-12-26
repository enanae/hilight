/**
 * What HiLight works out today of the things it keeps on the reader's device, for samples that stay the same. A digest of each is
 * written down with its version number (tests/fixtures/stored-versions.json), so that a change to what is worked out
 * is noticed when the number was forgotten (tests/guards/stored-versions.test.ts).
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { TokenizerBuilder as ChineseBuilder } from 'lindera-wasm-cc-cedict-nodejs';
import { TokenizerBuilder as JapaneseBuilder } from 'lindera-wasm-ipadic-nodejs';
import { chinesePlaces } from '../../src/text/analysers/chinese-places';
import { loadChineseWords } from '../../src/text/analysers/chinese-words';
import { japaneseAnalyser } from '../../src/text/analysers/japanese';
import type { LinderaTokenizer } from '../../src/text/analysers/lindera';
import { kiwiMorphemes } from '../../src/text/analysers/korean-names';
import { sudachiPieces } from '../../src/text/analysers/japanese-sudachi-words';
import { wordKeyOf } from '../../src/text/word-key';

/** What is worked out, in parts that a failing test can name: a language, or the whole. */
export type Digests = Record<string, string>;

const DIGEST_LENGTH = 12;

export const digestOf = (value: unknown): string => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, DIGEST_LENGTH);

const sampleLines = (language: string): string[] => readFileSync(`tests/fixtures/stored-samples/${language}.txt`, 'utf8').trim().split('\n');

interface LinderaBuilder {
  setDictionary(uri: string): void;
  setMode(mode: string): void;
  build(): unknown;
}

function lindera(builder: LinderaBuilder, dictionary: string): LinderaTokenizer {
  builder.setDictionary(`embedded://${dictionary}`);
  builder.setMode('normal');
  return builder.build() as LinderaTokenizer;
}

const fromPublic = async (url: string): Promise<Response> => new Response(readFileSync(`public/${url.replace(/^.*\/(?=words\/)/, '')}`));

export async function chineseSplits(): Promise<Digests> {
  if (!(await loadChineseWords(fromPublic))) throw new Error('the Chinese word counts were not read');
  const tokenizer = lindera(new ChineseBuilder(), 'cc-cedict');
  return { zh: digestOf(sampleLines('zh').map((line) => chinesePlaces(tokenizer, line))) };
}

export function japaneseSplits(): Digests {
  const analyser = japaneseAnalyser(lindera(new JapaneseBuilder(), 'ipadic'));
  return { ja: digestOf(sampleLines('ja').map((line) => analyser.tokenize(line))) };
}

/** Stands in for Sudachi, whose dictionary is too large for a test: a piece for each character, its place counted in bytes as Sudachi does. */
function characterByCharacter(text: string) {
  let begin = 0;
  return Array.from(text, (surface, i) => {
    const end = begin + new TextEncoder().encode(surface).length;
    const piece = { surface, poses: ['名詞', '普通名詞'], dictionary_form: `${surface}る`, reading_form: 'ヨミ', normalized_form: surface, word_id: i, oov: i % 2 === 0, begin, end };
    begin = end;
    return piece;
  });
}

const DASHES_AND_WIDE_CHARACTERS = '「。ーー尤も今日は」𠮟るゴーールabc';

export function sudachiSplits(): Digests {
  return { ja: digestOf([DASHES_AND_WIDE_CHARACTERS, ...sampleLines('ja')].map((line) => sudachiPieces(characterByCharacter, line))) };
}

/** Kiwi's answers as it gives them: nouns it knows and does not know, a verb, a quotation mark, a Latin name. */
const KIWI_ANSWERS = [
  { str: '라힘', tag: 'NNP', morphId: 1 },
  { str: '“라힘', tag: 'NNG', morphId: 2 },
  { str: '에게', tag: 'JKB', morphId: 63 },
  { str: '책', tag: 'NNG', morphId: 64 },
  { str: '먹', tag: 'VV', morphId: 5000 },
  { str: 'Tom', tag: 'SL', morphId: 3 },
  { str: '학교', tag: 'NNG' },
].map((answer, position) => ({ ...answer, position, length: answer.str.length, score: 0 }));

export function koreanSplits(): Digests {
  return { ko: digestOf(kiwiMorphemes({ tokenize: () => KIWI_ANSWERS }, '')) };
}

/** Spellings that some language's rule changes: capitals, accents typed in two parts, apostrophes, marks. */
const SPELLINGS = ['Büffel', 'IĞDIR', 'İstanbul', 'Élan', 'E\u0301lan', 'l’eau', "l'eau", 'أَقْرَأَ', 'رحمٰن', 'كـــتاب', 'за\u0301мок', 'йод', 'п’ять', 'ทํา', 'ทำ', 'हिन्दी', '看見', 'ﬁn', 'Straße', 'STRASSE', 'New York', 'Å', 'A\u030A', 'ｶﾞｷﾞ', 'co-op', 'Đà Nẵng'];

export function wordKeys(languages: readonly string[]): Digests {
  return Object.fromEntries(languages.map((language) => [language, digestOf(SPELLINGS.map((word) => wordKeyOf(word, language)))]));
}
