/**
 * Builds public/words/th.txt.gz, the Thai word list the tokenizer joins the browser's word pieces by
 * (src/text/thai-words.ts), from PyThaiNLP's words_th.txt (CC0 1.0).
 *
 *   curl -LO https://raw.githubusercontent.com/PyThaiNLP/pythainlp/dev/pythainlp/corpus/words_th.txt
 *   node tools/build-thai-words.mjs words_th.txt
 *
 * Keeps entries written only in Thai letters and marks (no spaces, digits or Latin), in NFC, one per line, sorted.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const THAI_ONLY = /^[ก-ฺเ-๎]{2,}$/u;

const source = process.argv[2];
if (!source) {
  console.error('usage: node tools/build-thai-words.mjs <words_th.txt>');
  process.exit(1);
}
const words = new Set(
  fs
    .readFileSync(source, 'utf8')
    .split('\n')
    .map((line) => line.trim().normalize('NFC'))
    .filter((word) => THAI_ONLY.test(word)),
);
const text = [...words].sort().join('\n') + '\n';
const out = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'public', 'words', 'th.txt.gz');
fs.writeFileSync(out, zlib.gzipSync(text, { level: 9 }));
console.log(`${words.size} words, ${fs.statSync(out).size} bytes gzipped: ${out}`);
