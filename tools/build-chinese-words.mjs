/**
 * Builds public/words/zh.txt.gz, the Chinese word counts the analyser re-splits lindera's words by
 * (src/text/analysers/chinese-words.ts), from jieba's dict.txt.big (MIT licence): about 580 000 words, each
 * with how often it was found in jieba's corpus, in Simplified and Traditional spellings.
 *
 *   curl -LO https://raw.githubusercontent.com/fxsjy/jieba/master/extra_dict/dict.txt.big
 *   node --experimental-strip-types tools/build-chinese-words.mjs dict.txt.big
 *
 * Each entry is filed under its Simplified spelling (src/text/simplified.ts), the counts of its spellings
 * added up, since a Traditional spelling is counted far less often than the Simplified one. A word of two or
 * more characters is kept only when lindera's CC-CEDICT dictionary has it, so that every word the split can
 * make has an entry to show; single characters are all kept, for their counts. Counts are rounded to two
 * significant figures. The first line, "#total<TAB>count", gives the corpus's total (best-split.ts).
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { TokenizerBuilder } from 'lindera-wasm-cc-cedict-nodejs';
import pairs from '../src/text/simplified-table.ts';

/** The word in Simplified characters, as src/text/simplified.ts writes it (that module's import has no extension). */
const simplified = new Map();
const characters = Array.from(pairs);
for (let i = 0; i + 1 < characters.length; i += 2) simplified.set(characters[i], characters[i + 1]);
const once = (text) => Array.from(text, (c) => simplified.get(c) ?? c).join('');
/** Taken twice, as keyOf in chinese-words.ts: 麼 maps to 麽, which maps on to 么. */
const toSimplified = (text) => once(once(text));

const HAN_ONLY = /^\p{Script=Han}+$/u;
const MAX_CHARACTERS = 6;
const OUT = 'public/words/zh.txt.gz';

const [source] = process.argv.slice(2);
if (!source) {
  console.error('usage: node --experimental-strip-types tools/build-chinese-words.mjs <dict.txt.big>');
  process.exit(1);
}

const builder = new TokenizerBuilder();
builder.setDictionary('embedded://cc-cedict');
builder.setMode('normal');
const tokenizer = builder.build();

/** Whether lindera reads the whole text as one word of its dictionary. */
function inDictionary(text) {
  const pieces = tokenizer.tokenize(text);
  const known = pieces.length === 1 && pieces[0].surface === text && !pieces[0].is_unknown;
  return known;
}

const counts = new Map();
let total = 0;
for (const line of fs.readFileSync(source, 'utf8').split('\n')) {
  const [word, count] = line.trim().split(/\s+/);
  if (!word || !count || !HAN_ONLY.test(word)) continue;
  total += Number(count);
  const length = [...word].length;
  if (length > MAX_CHARACTERS || (length > 1 && !inDictionary(word))) continue;
  const key = toSimplified(word);
  counts.set(key, (counts.get(key) ?? 0) + Number(count));
}

const rounded = (n) => Number(n.toPrecision(2));
const lines = [`#total\t${total}`, ...[...counts].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([word, count]) => `${word}\t${rounded(count)}`)];
fs.writeFileSync(OUT, zlib.gzipSync(`${lines.join('\n')}\n`, { level: 9 }));
console.log(`${OUT}: ${counts.size} words, ${fs.statSync(OUT).size} bytes`);
