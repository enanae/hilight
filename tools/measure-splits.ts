/**
 * How well a starter book written without spaces is split into words (Japanese, Chinese, Thai), measured against the
 * word list the app ships for the language (public/words/zh.txt.gz, th.txt.gz) or, for Japanese, the analyser's own
 * dictionary (IPADIC, asked through lindera: a word the app joined from a verb and its endings counts as known when
 * every piece is; "missed joins" are then only two words that IPADIC has as one piece).
 *
 *   TOOL=measure-splits npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/measure-splits.mjs zh ja th [--examples N]
 *
 * Two signs of a wrong split, counted over the book's words:
 *  - a word the dictionary does not have (a piece cut out of a longer word, or two words run together);
 *  - two or three words in a row that the dictionary has as one word, where one of them is a single character or
 *    not a word ("missed join").
 * Neither is proof: a dictionary word written in two can be two words in its sentence. The examples show which.
 */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { bookTokens } from './book-words';
import { keyOf } from '../src/text/analysers/chinese-words';
import { wordKeyOf } from '../src/text/word-key';

const HAS_SCRIPT: Record<string, RegExp> = {
  zh: /\p{Script=Han}/u,
  ja: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u,
  th: /\p{Script=Thai}/u,
};

function wordList(language: string): Map<string, number> {
  const list = new Map<string, number>();
  for (const line of gunzipSync(readFileSync(`public/words/${language}.txt.gz`)).toString('utf8').split('\n')) {
    const [word, count] = line.split('\t');
    if (word && !word.startsWith('#')) list.set(language === 'zh' ? keyOf(word) : word, Number(count) || 1);
  }
  return list;
}

/** Japanese: whether IPADIC has the text as one word. */
async function ipadicHas(): Promise<{ known: (text: string) => boolean; one: (text: string) => boolean }> {
  const lib = await import('lindera-wasm-ipadic-web');
  await lib.default({ module_or_path: readFileSync('node_modules/lindera-wasm-ipadic-web/lindera_wasm_bg.wasm') });
  const builder = new lib.TokenizerBuilder();
  builder.setDictionary('embedded://ipadic');
  builder.setMode('normal');
  const tokenizer = builder.build();
  const memo = new Map<string, { known: boolean; one: boolean }>();
  const read = (text: string) => {
    let found = memo.get(text);
    if (!found) {
      const pieces = tokenizer.tokenize(text);
      // A word the app made of a verb and its endings (待っていた) is known when each piece is.
      found = { known: pieces.length > 0 && pieces.every((p) => !p.is_unknown), one: pieces.length === 1 && !pieces[0]!.is_unknown };
      for (const p of pieces) p.free();
      memo.set(text, found);
    }
    return found;
  };
  return { known: (text) => read(text).known, one: (text) => read(text).one };
}

function top(counts: Map<string, { n: number; example: string }>, n: number): string[] {
  return [...counts.entries()]
    .sort((a, b) => b[1].n - a[1].n)
    .slice(0, n)
    .map(([key, { n: times, example }]) => `${times}× ${key}  ←  ${example}`);
}

function add(counts: Map<string, { n: number; example: string }>, key: string, example: string): void {
  const c = counts.get(key);
  if (c) c.n++;
  else counts.set(key, { n: 1, example });
}

async function measure(language: string, examples: number): Promise<void> {
  const script = HAS_SCRIPT[language]!;
  const list = language === 'ja' ? null : wordList(language);
  const ipadic = language === 'ja' ? await ipadicHas() : null;
  const key = (text: string) => (language === 'zh' ? keyOf(text) : wordKeyOf(text, language));
  const has = (text: string) => (list ? list.has(key(text)) : ipadic!.known(text));
  const hasOne = (text: string) => (list ? list.has(key(text)) : ipadic!.one(text));
  const paragraphs = await bookTokens(language);
  let words = 0;
  let unknown = 0;
  let joins = 0;
  const unknowns = new Map<string, { n: number; example: string }>();
  const missed = new Map<string, { n: number; example: string }>();
  for (const tokens of paragraphs) {
    // Runs of words with nothing between them: only those can be one word split in two.
    const runs: string[][] = [[]];
    for (const token of tokens) {
      if (!token.isWord) {
        if (token.text.length > 0) runs.push([]);
        continue;
      }
      runs.at(-1)!.push(token.text);
    }
    for (const run of runs) {
      for (let i = 0; i < run.length; i++) {
        const word = run[i]!;
        if (!script.test(word)) continue;
        words++;
        const context = `${run.slice(Math.max(0, i - 2), i).join('|')}|[${word}]|${run.slice(i + 1, i + 4).join('|')}`;
        if (!has(word)) {
          unknown++;
          add(unknowns, word, context);
        }
        for (const size of [2, 3]) {
          const parts = run.slice(i, i + size);
          if (parts.length < size || !parts.every((p) => script.test(p))) continue;
          const joined = parts.join('');
          const weak = parts.some((p) => [...p].length === 1 || !has(p));
          if (weak && hasOne(joined) && [...joined].length >= 2) {
            joins++;
            add(missed, parts.join('|'), `${run.slice(Math.max(0, i - 2), i).join('')}[${joined}]${run.slice(i + size, i + size + 2).join('')}`);
            break;
          }
        }
      }
    }
  }
  const share = (n: number) => `${words ? ((100 * n) / words).toFixed(1) : 0}%`;
  console.log(JSON.stringify({ language, words, notInDictionary: share(unknown), missedJoins: share(joins) }));
  if (examples > 0) {
    console.log('  not in the dictionary:');
    for (const line of top(unknowns, examples)) console.log(`    ${line}`);
    console.log('  written as one word in the dictionary:');
    for (const line of top(missed, examples)) console.log(`    ${line}`);
  }
}

const args = process.argv.slice(2);
const at = args.indexOf('--examples');
const examples = at >= 0 ? Number(args[at + 1]) : 0;
const languages = args.filter((a, i) => !a.startsWith('--') && (at < 0 || i !== at + 1));
for (const language of languages) await measure(language, examples);
