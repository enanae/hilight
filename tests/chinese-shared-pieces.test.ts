// @vitest-environment node
import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { TokenizerBuilder } from 'lindera-wasm-cc-cedict-nodejs';
import { describe, expect, it } from 'vitest';
import { setChineseReading, setChineseScript } from '../src/text/chinese-script';
import { parseHanziTable, placedTokens } from '../src/text/analysers/chinese';
import { chinesePlaces } from '../src/text/analysers/chinese-places';
import { SharedPieces } from '../src/text/analysers/chinese-shared-pieces';
import hanziTableText from '../src/text/analysers/hanzi-table';
import type { LinderaTokenizer } from '../src/text/analysers/lindera';

const builder = new TokenizerBuilder();
builder.setDictionary('embedded://cc-cedict');
builder.setMode('normal');
const tokenizer = builder.build() as unknown as LinderaTokenizer;
const table = parseHanziTable(hanziTableText);

/** The Chinese starter book's paragraphs. */
function starterParagraphs(): string[] {
  const files = unzipSync(new Uint8Array(readFileSync(new URL('../public/starters/zh.epub', import.meta.url))));
  return Object.entries(files)
    .filter(([name]) => /x?html?$/u.test(name))
    .flatMap(([, page]) => [...strFromU8(page).matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gu)].map((match) => match[1]!.replace(/<[^>]+>/gu, '').trim()))
    .filter((text) => /\p{Script=Han}/u.test(text));
}

describe('one kept copy of each Chinese dictionary entry (23 Dec 2026)', () => {
  const paragraphs = starterParagraphs();
  // As the worker gives them: each answer a copy of its own, as a structured clone is.
  const answers = paragraphs.map((text) => structuredClone(chinesePlaces(tokenizer, text)));

  it('gives every paragraph of the starter book the same words, in each script and way of writing readings', () => {
    const shared = new SharedPieces();
    const sharedAnswers = answers.map((placed) => shared.share(structuredClone(placed)));
    for (const script of ['traditional', 'simplified'] as const) {
      for (const reading of ['pinyin', 'zhuyin', 'both'] as const) {
        setChineseScript(script);
        setChineseReading(reading);
        paragraphs.forEach((text, i) => expect(placedTokens(text, sharedAnswers[i]!, table)).toEqual(placedTokens(text, answers[i]!, table)));
      }
    }
    setChineseScript('traditional');
    setChineseReading('pinyin');
  });

  it('keeps one piece for each entry, however many times its word is met', () => {
    const shared = new SharedPieces();
    const pieces = answers.flatMap((placed) => shared.share(placed).map(({ piece }) => piece));
    const kept = new Set(pieces);
    expect(paragraphs.length).toBeGreaterThan(50);
    expect(kept.size).toBeLessThan(pieces.length / 3);
    const de = pieces.filter((piece) => piece.surface === '的');
    expect(de.length).toBeGreaterThan(10);
    expect(new Set(de).size).toBe(1);
  });

  it('keeps entries apart that share their printed word but not their dictionary details', () => {
    const shared = new SharedPieces();
    const piece = (pinyin: string) => ({ surface: '行', details: ['*', '*', '*', '*', pinyin, '行', '行', `/${pinyin}/`], byte_start: 0, byte_end: 3, is_unknown: false });
    const [walk, row] = [shared.share([{ start: 0, end: 1, piece: piece('xing2') }])[0]!, shared.share([{ start: 4, end: 5, piece: piece('hang2') }])[0]!];
    expect(walk.piece).not.toBe(row.piece);
    expect([walk.piece.details[4], row.piece.details[4]]).toEqual(['xing2', 'hang2']);
    expect([row.start, row.end]).toEqual([4, 5]);
  });
});
