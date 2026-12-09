/**
 * A Japanese text's words as the reader saves them: the dictionary forms the app's Japanese analyser gives (lindera
 * with IPADIC; 食べました is 食べる), for the measuring tools.
 */
import { readFileSync } from 'node:fs';
import { japaneseAnalyser } from '../src/text/analysers/japanese';

export interface BookWord {
  word: string;
  /** As the analyser read it in its sentence: 'Verb', 'Adjective', 'Noun'... */
  wordClass?: string;
}

export async function japaneseWords(text: string): Promise<string[]> {
  return (await japaneseBookWords(text)).map((w) => w.word);
}

export async function japaneseBookWords(text: string): Promise<BookWord[]> {
  const lindera = await import('lindera-wasm-ipadic-web');
  await lindera.default({ module_or_path: readFileSync('node_modules/lindera-wasm-ipadic-web/lindera_wasm_bg.wasm') });
  const builder = new lindera.TokenizerBuilder();
  builder.setDictionary('embedded://ipadic');
  builder.setMode('normal');
  const analyser = japaneseAnalyser(builder.build());
  return text
    .split(/\n+/u)
    .filter((paragraph) => paragraph.trim())
    .flatMap((paragraph) => analyser.tokenize(paragraph))
    .filter((token) => token.isWord && /\p{L}/u.test(token.text))
    .map((token) => ({ word: token.lemma ?? token.text, wordClass: token.wordClass }));
}
