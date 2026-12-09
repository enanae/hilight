/**
 * A Korean text's words as the reader saves them: the dictionary forms the Kiwi analyser gives (학교에 is 학교,
 * 갔다 is 가다), for the measuring tools. Needs the model files (npm run kiwi-model).
 */
import { readFileSync } from 'node:fs';
import { KiwiBuilder } from 'kiwi-nlp';
import kiwiFiles from '../src/text/analysers/kiwi-files.json';
import { kiwiAnalyser, type KiwiTokenizer } from '../src/text/analysers/korean-kiwi';

export interface BookWord {
  word: string;
  /** As the analyser read it in its sentence: 'Verb', 'Adjective', 'Noun'... */
  wordClass?: string;
}

export async function koreanWords(text: string): Promise<string[]> {
  return (await koreanBookWords(text)).map((w) => w.word);
}

export async function koreanBookWords(text: string): Promise<BookWord[]> {
  const builder = await KiwiBuilder.create('node_modules/kiwi-nlp/dist/kiwi-wasm.wasm');
  const modelFiles = Object.fromEntries(kiwiFiles.files.map((f) => [f.name, readFileSync(`public/kiwi/${kiwiFiles.version}/${f.name}`)]));
  const kiwi = await builder.build({ modelFiles, modelType: 'cong', loadMultiDict: false, loadTypoDict: false });
  const analyser = kiwiAnalyser(kiwi as unknown as KiwiTokenizer);
  return text
    .split(/\n+/u)
    .filter((paragraph) => paragraph.trim())
    .flatMap((paragraph) => analyser.tokenize(paragraph))
    .filter((token) => token.isWord && /\p{L}/u.test(token.text))
    .map((token) => ({ word: token.lemma ?? token.text, wordClass: token.wordClass }));
}
