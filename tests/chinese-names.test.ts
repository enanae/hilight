// @vitest-environment node
import { TokenizerBuilder } from 'lindera-wasm-cc-cedict-nodejs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { chineseAnalyser } from '../src/text/analysers/chinese';
import { bookNames, commonCharacters } from '../src/text/analysers/chinese-names';
import { chineseWords, loadChineseWords, setBookNames, setChineseWords } from '../src/text/analysers/chinese-words';
import type { LinderaTokenizer } from '../src/text/analysers/lindera';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');

const builder = new TokenizerBuilder();
builder.setDictionary('embedded://cc-cedict');
builder.setMode('normal');
const tokenizer = builder.build() as unknown as LinderaTokenizer;
const analyser = chineseAnalyser(tokenizer);
const split = (text: string) => analyser.tokenize(text).filter((t) => t.isWord).map((t) => t.text);

/** A story where 辛波薇亞 comes back in different places, and 帶著 ("carrying") too. */
const STORY = [
  '辛波薇亞說：「你好。」',
  '我和辛波薇亞去河邊。',
  '辛波薇亞的媽媽來了。',
  '他看見辛波薇亞在樹下。',
  '這是辛波薇亞。',
  '她帶著水。我帶著火。你帶著書。他們帶著飯。媽媽帶著孩子。她幫著我。我幫著你。你幫著他。他幫著媽媽。爸爸幫著她。',
];

describe('names found in the book (Chinese splitting, 8 Dec 2026)', () => {
  beforeAll(async () => {
    const file = readFileSync('public/words/zh.txt.gz');
    await loadChineseWords(async () => new Response(new Blob([file as Uint8Array<ArrayBuffer>])));
  });
  afterAll(() => {
    setBookNames([]);
    setChineseWords(null);
  });

  it('finds a name that comes back next to common words, and not a verb with 著', () => {
    const names = bookNames(STORY, tokenizer, commonCharacters(chineseWords()!));
    expect([...names]).toContain('辛波薇亞');
    expect([...names]).not.toContain('帶著');
    expect([...names]).not.toContain('幫著');
    expect([...names].some((name) => name !== '辛波薇亞' && '辛波薇亞'.includes(name))).toBe(false);
  });

  it('keeps a found name whole, read as its characters are', () => {
    expect(split('辛波薇亞說')).toEqual(['辛', '波', '薇', '亞', '說']);
    setBookNames(['辛波薇亞']);
    expect(split('辛波薇亞說')).toEqual(['辛波薇亞', '說']);
    expect(analyser.tokenize('辛波薇亞說').find((t) => t.text === '辛波薇亞')?.reading).toMatch(/^xīn ?bō ?wēi ?yà$/);
  });

  it('takes the common characters from the counts: 的 is one, 薇 is not', () => {
    const common = commonCharacters(chineseWords()!);
    expect(common.has('的')).toBe(true);
    expect(common.has('薇')).toBe(false);
  });
});
