/**
 * How much of a book the word panel can explain without a network (story N7, harder books): each word the app saves,
 * under the dictionary form it saves it as (the forms store with the real tables, as measure-lemmas.ts), is looked for
 * in word lists of Wiktionary's Norwegian headwords (Bokmål, then Nynorsk), then as a compound whose two parts are
 * there (the recorded split, else the guess). Lists the commonest words found nowhere.
 *
 *   TOOL=measure-book-coverage npx rolldown -c tools/rolldown-tool.config.mjs
 *   BOOK_TEXT=book.txt node /tmp/measure-book-coverage.mjs <bokmål words.txt> <nynorsk words.txt> [N]
 */
import { readFileSync } from 'node:fs';
import { gunzipSync, strFromU8 } from 'fflate';
import { joinTables, parseFormTable } from '../src/forms/table';
import { setFormTable, tableForm, tableHeadForm } from '../src/forms/registry';
import { parseUsualForms, tableInUse } from '../src/forms/usual';
import { createFormStore, registryTables } from '../src/phrases/forms';
import { tableSplit } from '../src/dictionary/compounds';
import { knownSplit, parseCompoundList } from '../src/forms/compound-list';
import { bookWords } from './book-words';
import type { FormsManifest } from '../src/forms/download';

const LANGUAGE = 'nb';
const [bmFile, nnFile, listArg] = process.argv.slice(2);
const read = (path: string) => new Uint8Array(readFileSync(path));
const manifest = JSON.parse(strFromU8(read('public/forms/tables.json'))) as FormsManifest;
const usual = parseUsualForms(readFileSync(`src/forms/usual/${LANGUAGE}.txt`, 'utf8'));
setFormTable(LANGUAGE, tableInUse(joinTables(manifest.languages[LANGUAGE]!.files.map((f) => parseFormTable(strFromU8(gunzipSync(read(`public/forms/${f.path}`)))))), LANGUAGE, usual));
const store = createFormStore({ read: async () => new Map(), write: async () => {}, tables: registryTables, readings: { read: () => new Map(), write: () => {} } as never });
await store.load(LANGUAGE);
const compounds = parseCompoundList(strFromU8(gunzipSync(read(`public/forms/compounds.${LANGUAGE}.txt.gz`))));
const bm = new Set(readFileSync(bmFile!, 'utf8').split('\n').map((w) => w.toLowerCase()));
const nn = new Set(readFileSync(nnFile!, 'utf8').split('\n').map((w) => w.toLowerCase()));

const words = (await bookWords(LANGUAGE)).map((w) => w.word);
const counts = new Map<string, number>();
for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
const tally = { bokmål: 0, nynorsk: 0, parts: 0, none: 0, inTable: 0 };
const missing = new Map<string, number>();
const has = (word: string | null) => word !== null && (bm.has(word) || nn.has(word));
for (const [word, n] of counts) {
  const lemma = store.formOf(LANGUAGE, word);
  if (tableForm(LANGUAGE, word) !== null) tally.inTable += n;
  if (bm.has(lemma) || bm.has(word)) tally.bokmål += n;
  else if (nn.has(lemma) || nn.has(word)) tally.nynorsk += n;
  else {
    const recorded = knownSplit(compounds, lemma) ?? knownSplit(compounds, word);
    const split = recorded ? { first: recorded.plainFirst, head: recorded.plainHead } : tableSplit(LANGUAGE, word, (p) => tableForm(LANGUAGE, p, true), (p) => tableHeadForm(LANGUAGE, p));
    if (split && has(split.first) && (has(split.head) || has(tableForm(LANGUAGE, split.head, true)))) tally.parts += n;
    else {
      tally.none += n;
      missing.set(`${word}${lemma !== word ? ` (${lemma})` : ''}`, n);
    }
  }
}
const pct = (n: number) => `${((100 * n) / words.length).toFixed(1)}%`;
console.log(`${words.length} words: a table knows ${pct(tally.inTable)}; definition in Bokmål ${pct(tally.bokmål)}, Nynorsk ${pct(tally.nynorsk)}, by its parts ${pct(tally.parts)}; nothing ${pct(tally.none)}`);
console.log([...missing].sort((a, b) => b[1] - a[1]).slice(0, Number(listArg ?? 40)).map(([w, n]) => `${w} ${n}`).join(', '));
