/**
 * Thai writes no spaces between words, so English Wiktionary's Thai expressions ("สุขสันต์วันเกิด", happy birthday)
 * are one string, which tools/build-expressions.mjs would take for one word. This reads kaikki's Thai entries from
 * stdin and writes them back with the words of each expression's headword parted by spaces, as the app's Thai word
 * list parts a page (src/text/thai-words.ts), so that the list matches the words the page shows.
 *
 *   TOOL=thai-expression-words npx rolldown -c tools/rolldown-tool.config.mjs
 *   curl -s https://kaikki.org/dictionary/Thai/kaikki.org-dictionary-Thai.jsonl | node /tmp/thai-expression-words.mjs \
 *     | node tools/build-expressions.mjs th
 */
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { loadThaiWords } from '../src/text/thai-words';
import { tokenize } from '../src/text/tokenizer';

/** The word classes build-expressions.mjs keeps without a grammar word in them (its PHRASE_CLASSES). */
const PHRASE_CLASSES = new Set(['adv', 'prep', 'prep_phrase', 'conj', 'intj', 'phrase', 'particle', 'pron', 'det']);

async function main(): Promise<void> {
  await loadThaiWords(async (url) => new Response(readFileSync(`public/words/${url.split('/').pop()}`)));
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of lines) {
    let entry: { word?: string; pos?: string; lang_code?: string };
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    if (entry.lang_code !== 'th' || !entry.word || !PHRASE_CLASSES.has(entry.pos ?? '') || /\s/u.test(entry.word)) continue;
    const words = tokenize(entry.word, 'th').filter((token) => token.isWord).map((token) => token.text);
    if (words.length < 2 || words.join('') !== entry.word) continue;
    process.stdout.write(`${JSON.stringify({ ...entry, word: words.join(' ') })}\n`);
  }
}

void main();
