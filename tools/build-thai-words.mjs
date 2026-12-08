/**
 * Builds public/words/th.txt.gz, the Thai word list the tokenizer joins the browser's word pieces by
 * (src/text/thai-words.ts), from PyThaiNLP's words_th.txt, with the counts of its tnc_freq.txt (how often
 * each word is in the Thai National Corpus); both are CC0 1.0.
 *
 *   curl -LO https://raw.githubusercontent.com/PyThaiNLP/pythainlp/dev/pythainlp/corpus/words_th.txt
 *   curl -LO https://raw.githubusercontent.com/PyThaiNLP/pythainlp/dev/pythainlp/corpus/tnc_freq.txt
 *   node tools/build-thai-words.mjs words_th.txt tnc_freq.txt
 *
 * Keeps entries written only in Thai letters and marks (no spaces, digits or Latin), in NFC, sorted, one per
 * line: the word, then a tab and its count (to two significant figures) when the corpus has it. Words of one
 * letter are kept only with a count. The first line, "#total<TAB>count", gives the corpus's total.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const THAI_ONLY = /^[ก-ฺเ-๎]{2,}$/u;
const THAI_LETTER = /^[ก-ฺเ-๎]$/u;

const [source, frequencies] = process.argv.slice(2);
if (!source || !frequencies) {
  console.error('usage: node tools/build-thai-words.mjs <words_th.txt> <tnc_freq.txt>');
  process.exit(1);
}

/** The corpus's counts by word (NFC), and its total. */
function readCounts(file) {
  const counts = new Map();
  let total = 0;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const [word, count] = line.trim().split('\t');
    if (!word || !count) continue;
    const key = word.normalize('NFC');
    counts.set(key, (counts.get(key) ?? 0) + Number(count));
    total += Number(count);
  }
  return { counts, total };
}

/** The count to two significant figures: enough to weigh splits by, and smaller gzipped. */
function rounded(count) {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(count)) - 1);
  return Math.round(count / step) * step;
}

const { counts, total } = readCounts(frequencies);
const words = new Set(
  fs
    .readFileSync(source, 'utf8')
    .split('\n')
    .map((line) => line.trim().normalize('NFC'))
    .filter((word) => THAI_ONLY.test(word)),
);
for (const word of counts.keys()) if (THAI_LETTER.test(word)) words.add(word);
const lines = [...words].sort().map((word) => (counts.has(word) ? `${word}\t${rounded(counts.get(word))}` : word));
const text = `#total\t${total}\n${lines.join('\n')}\n`;
const out = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'public', 'words', 'th.txt.gz');
fs.writeFileSync(out, zlib.gzipSync(text, { level: 9 }));
console.log(`${words.size} words, ${fs.statSync(out).size} bytes gzipped: ${out}`);
