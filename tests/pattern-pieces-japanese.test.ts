// @vitest-environment node
// Break test, 18 Dec 2026: Japanese patterns read with the Sudachi language pack, as Practice reads a sentence.
import { afterAll, describe, expect, it, vi } from 'vitest';
import list from '../src/text/analysers/sudachi-files.json';
import { stringIndices, sudachiAnalyser } from '../src/text/analysers/japanese-sudachi-words';
import { setAnalyser } from '../src/text/tokenizer';
import { patternPiecesIn } from '../src/phrases/also-seen';
import { loadPatterns, patternNamed, patternWords } from '../src/phrases/grammar-patterns';
import type { SavedPhrase } from '../src/phrases/store';

const { existsSync, readFileSync } = await vi.importActual<{ existsSync(path: string): boolean; readFileSync(path: string): Uint8Array }>('node:fs');
const { gunzipSync } = await vi.importActual<{ gunzipSync(bytes: Uint8Array): Uint8Array }>('node:zlib');
const DICTIONARY = `public/sudachi/${list.version}/system-dic-gzip.bin`;
// Needs the dictionary (npm run sudachi-files), as the analyser's own tests do.
const hasDictionary = existsSync(DICTIONARY);

const row = (name: string): SavedPhrase => {
  const pattern = patternNamed('ja', name)!;
  return { language: 'ja', id: patternWords(pattern).join(' '), text: pattern.shown, words: patternWords(pattern), translation: null, sentence: null, book: null, level: 2, saved: '' };
};
const own = (sentence: string, name: string) => patternPiecesIn(sentence, 'ja', row(name), (word) => word)?.filter((piece) => piece.own).map((piece) => piece.text) ?? null;

describe.skipIf(!hasDictionary)('Japanese patterns are not found in a frame of another meaning (Akutagawa, Rashōmon)', async () => {
  afterAll(() => setAnalyser('ja', null));

  it('〜ので "because" is not the ので of のである, and 〜ことに "…ly" is not ことにする or ことになる', async () => {
    const { SudachiStateless, TokenizeMode } = await import('sudachi-wasm333');
    const tokenizer = new SudachiStateless();
    tokenizer.initialize_from_bytes(gunzipSync(readFileSync(DICTIONARY)));
    setAnalyser(
      'ja',
      sudachiAnalyser({
        pieces(text) {
          const indexOf = stringIndices(text);
          return tokenizer.tokenize_raw(text, TokenizeMode.B).map((m) => ({ surface: m.surface, pos: m.poses, base: m.dictionary_form, reading: m.reading_form, isUnknown: m.oov, start: indexOf(m.begin), end: indexOf(m.end) }));
        },
      }),
    );
    await loadPatterns('ja');
    // 13 of the 34 places of 〜ので were のである: Practice asked for "because" where nothing is a reason.
    expect(own('下人は雨のふるのを眺めているのである。', '〜ので')).toBeNull();
    expect(own('雨が降っていたので、家にいた。', '〜ので')).toEqual(['ので']);
    expect(own('この門の近所へは足ぶみをしない事になってしまった。', '〜ことに (how one feels)')).toBeNull();
    expect(own('家に帰ると、シンベグィレがいないことに気づきました。', '〜ことに (how one feels)')).toBeNull();
    expect(own('悲しいことに、彼は来なかった。', '〜ことに (how one feels)')).toEqual(['ことに']);
  }, 60_000);
});
