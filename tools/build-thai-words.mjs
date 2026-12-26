/**
 * Builds public/words/th.txt.gz, the Thai word list the tokenizer joins the browser's word pieces by
 * (src/text/thai-words.ts), from PyThaiNLP's words_th.txt, with the counts of its tnc_freq.txt (how often
 * each word is in the Thai National Corpus); both are CC0 1.0.
 *
 *   curl -LO https://raw.githubusercontent.com/PyThaiNLP/pythainlp/dev/pythainlp/corpus/words_th.txt
 *   curl -LO https://raw.githubusercontent.com/PyThaiNLP/pythainlp/dev/pythainlp/corpus/tnc_freq.txt
 *   node tools/build-thai-words.mjs words_th.txt tnc_freq.txt wikipedia_titles_th.txt dict.tsv
 *
 * Keeps entries written only in Thai letters and marks (no spaces, digits or Latin), in NFC, sorted, one per
 * line: the word, then a tab and its count (to two significant figures) when the corpus has it. Words of one
 * letter are kept only with a count. The first line, "#total<TAB>count", gives the corpus's total.
 *
 * Names and words borrowed from other languages come from two more lists, so that โอบามา (Obama) is one word and not
 * โอ + บา + มา ("to come"): the titles of Thai Wikipedia (CC BY-SA, PyThaiNLP's wikipedia_titles_th.txt) and the
 * Thai-English transliteration dictionary (Wannaphong Phatthiyaphaibun, CC BY 4.0). See thai-names.mjs for which of
 * them are kept.
 *
 *   curl -LO https://raw.githubusercontent.com/PyThaiNLP/pythainlp/dev/pythainlp/corpus/wikipedia_titles_th.txt
 *   curl -LO https://raw.githubusercontent.com/wannaphong/thai-english-transliteration-dictionary/main/dict.tsv
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { namesToAdd } from './thai-names.mjs';

const THAI_ONLY = /^[ก-ฺเ-๎]{2,}$/u;
const THAI_LETTER = /^[ก-ฺเ-๎]$/u;

const [source, frequencies, titles, borrowed] = process.argv.slice(2);
if (!borrowed) {
  console.error('usage: node tools/build-thai-words.mjs <words_th.txt> <tnc_freq.txt> <wikipedia_titles_th.txt> <dict.tsv>');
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

/** The first column of a list, in NFC: the entries written only in Thai letters. */
const thaiEntries = (file) =>
  fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .map((line) => line.split('\t')[0].trim().normalize('NFC'))
    .filter((word) => THAI_ONLY.test(word));

/** Listed, but two words side by side: รายได้ที่ "income that" was cut into ราย + ได้ที่. */
const TWO_WORDS = new Set(['ได้ที่', 'คนใน', 'ว่าการ']);

const words = new Set(thaiEntries(source).filter((word) => !TWO_WORDS.has(word)));
for (const word of counts.keys()) if (THAI_LETTER.test(word)) words.add(word);
for (const [name, count] of namesToAdd({ words, counts, total, titles: thaiEntries(titles), borrowed: thaiEntries(borrowed) })) {
  words.add(name);
  counts.set(name, count);
}
const lines = [...words].sort().map((word) => (counts.has(word) ? `${word}\t${rounded(counts.get(word))}` : word));
const text = `#total\t${total}\n${lines.join('\n')}\n`;
const out = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'public', 'words', 'th.txt.gz');
fs.writeFileSync(out, zlib.gzipSync(text, { level: 9 }));
console.log(`${words.size} words, ${fs.statSync(out).size} bytes gzipped: ${out}`);
