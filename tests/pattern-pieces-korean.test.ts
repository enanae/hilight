// @vitest-environment node
// Break test, 18 Dec 2026: Korean patterns read with the Korean language pack (Kiwi), as Practice reads a sentence.
import { afterAll, describe, expect, it, vi } from 'vitest';
import { KiwiBuilder } from 'kiwi-nlp';
import list from '../src/text/analysers/kiwi-files.json';
import { kiwiAnalyser, type KiwiTokenizer } from '../src/text/analysers/korean-kiwi';
import { setAnalyser } from '../src/text/tokenizer';
import { patternPiecesIn } from '../src/phrases/also-seen';
import { loadPatterns, patternNamed, patternWords } from '../src/phrases/grammar-patterns';
import type { SavedPhrase } from '../src/phrases/store';

const { existsSync, readFileSync } = await vi.importActual<{ existsSync(path: string): boolean; readFileSync(path: string): Uint8Array }>('node:fs');
const MODEL = `public/kiwi/${list.version}`;
// Needs the model files (npm run kiwi-model), as the analyser's own tests do.
const haveModel = list.files.every((file) => existsSync(`${MODEL}/${file.name}`));

const row = (name: string): SavedPhrase => {
  const pattern = patternNamed('ko', name)!;
  return { language: 'ko', id: patternWords(pattern).join(' '), text: pattern.shown, words: patternWords(pattern), translation: null, sentence: null, book: null, level: 2, saved: '' };
};
const own = (sentence: string, name: string) => patternPiecesIn(sentence, 'ko', row(name), (word) => word)?.filter((piece) => piece.own).map((piece) => piece.text) ?? null;

describe.skipIf(!haveModel)('Korean patterns that name a noun are not found where the noun is meant (Ende, Momo)', () => {
  afterAll(() => setAnalyser('ko', null));

  it('-는 마당에 "now that" is not the yard (마당) of a sentence, and -다는 것 is not after 커다란', async () => {
    const builder = await KiwiBuilder.create('node_modules/kiwi-nlp/dist/kiwi-wasm.wasm');
    const modelFiles = Object.fromEntries(list.files.map((f) => [f.name, readFileSync(`${MODEL}/${f.name}`)]));
    const kiwi = await builder.build({ modelFiles, modelType: list.modelType as 'knlm', loadMultiDict: false, loadTypoDict: false });
    setAnalyser('ko', kiwiAnalyser(kiwi as unknown as KiwiTokenizer));
    await loadPatterns('ko');
    // Five of the six places in Momo were the round yard of the old theatre.
    expect(own('아이들은 가운데 둥근 마당에서 공놀이를 했다.', '-는 마당에')).toBeNull();
    expect(own('베포는 수레를 받았던 마당이 딸린 건물로 갔다.', '-는 마당에')).toBeNull();
    expect(own('다들 떠나는 마당에 무슨 소리야.', '-는 마당에')).toEqual(['마당에']);
    expect(own('그중에는 축구 경기장만큼 커다란 것도 있다.', '-다는 것')).toBeNull();
    expect(own('모모는 그들이 친절한 사람들이라는 것을 알게 되었다.', '-다는 것')).toEqual(['것을']);
  }, 60_000);
});
