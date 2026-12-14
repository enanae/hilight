/**
 * A starter book's words as the app saves them, for the measuring tools: the app's own tokenizer (src/text/tokenizer.ts)
 * with the language's analyser where it has one (Kiwi for Korean, lindera for Japanese and Chinese, the word list for
 * Thai), keeping the tokens that count as vocabulary (no names, no grammar words) outside blocks in another language
 * (Gutenberg's English licence), each under its word key: the
 * dictionary form an analyser gives (학교에 is 학교, 食べました is 食べる), else the printed word as keys are written
 * (lower case, elided articles apart: l'eau is eau).
 *
 * Needs the Korean model files (npm run kiwi-model). Bundle a tool that uses it with tools/rolldown-tool.config.mjs.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { KiwiBuilder } from 'kiwi-nlp';
import kiwiFiles from '../src/text/analysers/kiwi-files.json';
import { kiwiAnalyser, type KiwiTokenizer } from '../src/text/analysers/korean-kiwi';
import { koreanAnalyser } from '../src/text/analysers/korean';
import { japaneseAnalyser } from '../src/text/analysers/japanese';
import { chineseAnalyser, parseHanziTable } from '../src/text/analysers/chinese';
import { bookNames, commonCharacters } from '../src/text/analysers/chinese-names';
import { chineseWords, loadChineseWords, setBookNames } from '../src/text/analysers/chinese-words';
import hanziTable from '../src/text/analysers/hanzi-table';
import { withoutCjkLineBreaks } from '../src/epub/cjk-line-breaks';
import { tokenizeBlock } from '../src/text/book-text';
import { loadThaiWords } from '../src/text/thai-words';
import { isVocabulary, setAnalyser, wordKey, type Analyser, type Token } from '../src/text/tokenizer';

export interface BookWord {
  word: string;
  /** As the analyser read it in its sentence: 'Verb', 'Adjective', 'Noun'... (Korean, Japanese and Chinese only). */
  wordClass?: string;
}

/** The book's text, a paragraph a line. */
export function bookText(language: string): string {
  // A plain text file in place of the starter book, a paragraph a line (Thai has no starter book).
  if (process.env.BOOK_TEXT) return readFileSync(process.env.BOOK_TEXT, 'utf8');
  const path = `public/starters/${language}.epub`;
  const files = execFileSync('unzip', ['-Z1', path], { encoding: 'utf8' })
    .split('\n')
    .filter((f) => /\.x?html?$/iu.test(f));
  return files
    // As the app does on opening a book: a printed edition's line break inside a word goes (cjk-line-breaks.ts).
    .map((f) => withoutCjkLineBreaks(execFileSync('unzip', ['-p', path, f], { encoding: 'utf8', maxBuffer: 1 << 28 })))
    .join('\n')
    .replace(/<\/(?:p|div|h\d|li)>/giu, '\n')
    .replace(/<[^>]+>/gu, '')
    .replace(/&nbsp;/gu, ' ')
    .replace(/&amp;/gu, '&')
    .replace(/&[a-z]+;/gu, ' ');
}

/** A word list from public/words/, as the app fetches it. */
const localFile = async (url: string) => new Response(readFileSync(`public/words/${url.split('/').pop()}`));

async function lindera(module: 'ipadic' | 'cc-cedict' | 'ko-dic') {
  const lib =
    module === 'ipadic'
      ? await import('lindera-wasm-ipadic-web')
      : module === 'ko-dic'
        ? await import('lindera-wasm-ko-dic-web')
        : await import('lindera-wasm-cc-cedict-web');
  await lib.default({ module_or_path: readFileSync(`node_modules/lindera-wasm-${module}-web/lindera_wasm_bg.wasm`) });
  const builder = new lib.TokenizerBuilder();
  builder.setDictionary(`embedded://${module}`);
  builder.setMode('normal');
  return builder.build();
}

/** The analyser the app would use for the language, set up as the app sets it up for this book. */
async function analyserFor(language: string, paragraphs: readonly string[]): Promise<Analyser | null> {
  // KOREAN_ANALYSER=ko-dic: the smaller of the two Korean analysers, as readers who picked the smaller language pack have it.
  if (language === 'ko' && process.env.KOREAN_ANALYSER === 'ko-dic') return koreanAnalyser(await lindera('ko-dic'));
  if (language === 'ko') {
    const builder = await KiwiBuilder.create('node_modules/kiwi-nlp/dist/kiwi-wasm.wasm');
    const modelFiles = Object.fromEntries(kiwiFiles.files.map((f) => [f.name, readFileSync(`public/kiwi/${kiwiFiles.version}/${f.name}`)]));
    const kiwi = await builder.build({ modelFiles, modelType: kiwiFiles.modelType as 'knlm', loadMultiDict: false, loadTypoDict: false });
    return kiwiAnalyser(kiwi as unknown as KiwiTokenizer);
  }
  if (language === 'ja') return japaneseAnalyser(await lindera('ipadic'));
  if (language === 'zh') {
    await loadChineseWords(localFile);
    const tokenizer = await lindera('cc-cedict');
    const list = chineseWords();
    setBookNames(list ? bookNames(paragraphs, tokenizer, commonCharacters(list)) : []);
    return chineseAnalyser(tokenizer, parseHanziTable(hanziTable));
  }
  if (language === 'th') await loadThaiWords(localFile);
  return null;
}

export async function bookWords(language: string): Promise<BookWord[]> {
  const paragraphs = bookText(language)
    .split(/\n+/u)
    .filter((paragraph) => paragraph.trim());
  setAnalyser(language, await analyserFor(language, paragraphs));
  return paragraphs
    // As the reader does: English credits, web addresses, Roman numerals and the like are not words (book-text.ts).
    .flatMap((paragraph) => tokenizeBlock(paragraph, language))
    .filter((token) => isVocabulary(token) && /\p{L}/u.test(token.text))
    .map((token) => ({ word: wordKey(token, language), wordClass: token.wordClass }));
}

/** A starter book's tokens, a paragraph at a time, as the reader shows them (words and the gaps between). */
export async function bookTokens(language: string): Promise<Token[][]> {
  const paragraphs = bookText(language)
    .split(/\n+/u)
    .filter((paragraph) => paragraph.trim());
  setAnalyser(language, await analyserFor(language, paragraphs));
  return paragraphs.map((paragraph) => tokenizeBlock(paragraph, language));
}
