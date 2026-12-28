// @vitest-environment node
import { TokenizerBuilder } from 'lindera-wasm-cc-cedict-nodejs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { placedTokens } from '../src/text/analysers/chinese';
import { chinesePlaces } from '../src/text/analysers/chinese-places';
import { SharedPieces } from '../src/text/analysers/chinese-shared-pieces';
import { loadChineseWords, setChineseWords } from '../src/text/analysers/chinese-words';
import { readPart, writtenPart } from '../src/text/analysers/kept-format';
import type { LinderaTokenizer, Placed } from '../src/text/analysers/lindera';
import type { Token } from '../src/text/tokenizer';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');
const builder = new TokenizerBuilder();
builder.setDictionary('embedded://cc-cedict');
builder.setMode('normal');
const tokenizer = builder.build() as unknown as LinderaTokenizer;

/** Where the words are, as the worker finds them, which has the word counts and the dictionary. */
const inTheWorker = async (text: string): Promise<Placed[]> => {
  await loadChineseWords(async (url: string) => new Response(new Blob([readFileSync(`public/words/${url.split('/').pop()}`) as Uint8Array<ArrayBuffer>])));
  const placed = chinesePlaces(tokenizer, text);
  // The page never loads the counts: asked there, the rule joined nothing from 17 to 28 Dec 2026.
  setChineseWords(null);
  return placed;
};
const onThePage = (text: string, placed: Placed[]): Token[] => placedTokens(text, new SharedPieces().share(placed));
const wordsOf = async (text: string): Promise<string[]> => onThePage(text, await inTheWorker(text)).filter((token) => token.isWord).map((token) => token.text);

/**
 * 28 Dec 2026, read by one reader: in 265,000 words of encyclopedia, film dialogue, news and sentences for reading aloud
 * (UD GSDSimp and HK, NTREX, Common Voice) 28 verbs are joined, all of them right; and 18 in 46,000 words not looked at
 * while the rule was made (UD PUD, CFL and Beginner), all right too.
 */
describe('two-part verbs printed apart are read as one word', () => {
  beforeAll(() => setChineseWords(null));
  afterAll(() => setChineseWords(null));

  it.each([
    ['我们昨天见了面。', '见了面', 'met'],
    ['我們見過面。', '見過面', 'have met'],
    ['我们聊个天吧。', '聊个天', 'let us have a chat'],
    ['他帮了忙。', '帮了忙', 'helped'],
    ['他们结了婚。', '结了婚', 'got married'],
    ['他打了個噴嚏。', '打了個噴嚏', 'sneezed'],
    ['睡了一觉', '睡了一觉', 'had a sleep'],
  ])('%s', async (sentence, joined) => {
    expect(await wordsOf(sentence)).toContain(joined);
  });

  it.each([
    ['开一场演唱会。', '开一场', 'hold a concert'],
    ['上一位客人', '上一位', 'the previous guest'],
    ['他有了人。', '有了人', 'he has someone'],
    ['我见了，面很好吃。', '见了，面', 'a comma between'],
  ])('%s keeps its words', async (sentence, apart) => {
    expect(await wordsOf(sentence)).not.toContain(apart);
  });

  it('are the whole word, with its definition, its reading and what 了 adds', async () => {
    const text = '我们见了面';
    const word = onThePage(text, await inTheWorker(text)).at(-1);
    expect(word).toMatchObject({ text: '见了面', lemma: '見面', lookup: '見面', reading: 'jiànmiàn', endings: ['了/ZH'] });
    expect(word?.gloss).toContain('to meet');
  });

  it('are kept with the book on the device', async () => {
    const text = '我们见了面';
    const placed = await inTheWorker(text);
    const kept = readPart<Placed>(await writtenPart<Placed>({ texts: [text], pieces: [placed] }));
    expect(kept.piecesOf(0)).toEqual(placed);
  });
});
