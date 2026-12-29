/**
 * How often a real book's words are saved under the wrong dictionary form, as far as hand-checked text can tell: each
 * word of the book (the app's tokenizer, as tools/book-words.ts) is given its dictionary form as the app gives it out
 * of context, and compared with the dictionary form Universal Dependencies treebanks give that spelling most often.
 * Only spellings the treebanks know well enough to say count (at least MIN_TOKENS tokens, the top form more than twice
 * the next); the app's own rules count as right (an article or a pronoun keeps its own level; in Norwegian also an
 * adjective's comparative), and an accent the old spelling rules wrote (éste, sólo) is the same word.
 *
 *   TOOL=measure-book-lemmas npx rolldown -c tools/rolldown-tool.config.mjs
 *   BOOK_TEXT=book.txt node /tmp/measure-book-lemmas.mjs <lang> <.conllu files...> [--wrong N]
 *
 * Prints the share of judged words saved under the treebanks' form, and the N spellings that cost the most words.
 */
import { readFileSync } from 'node:fs';
import { gunzipSync, strFromU8 } from 'fflate';
import { joinTables, parseFormTable } from '../src/forms/table';
import { setFormTable } from '../src/forms/registry';
import { parseUsualForms, tableInUse } from '../src/forms/usual';
import { createFormStore, registryTables } from '../src/phrases/forms';
import { bookWords } from './book-words';
import type { FormsManifest } from '../src/forms/download';

const MIN_TOKENS = 3;
const OWN_CLASSES: Readonly<Record<string, readonly string[]>> = { nb: ['DET', 'PRON', 'ADJ'] };
const SKIP = new Set(['PUNCT', 'NUM', 'SYM', 'PROPN', 'X']);

const args = process.argv.slice(2);
const wrongAt = args.indexOf('--wrong');
const listed = wrongAt >= 0 ? Number(args[wrongAt + 1]) : 30;
const [language = '', ...files] = args.filter((arg, i) => !arg.startsWith('--') && (wrongAt < 0 || i !== wrongAt + 1));

const read = (path: string) => new Uint8Array(readFileSync(path));
const manifest = JSON.parse(strFromU8(read('public/forms/tables.json'))) as FormsManifest;
let usual = new Map<string, string>();
try {
  usual = new Map(parseUsualForms(readFileSync(`src/forms/usual/${language}.txt`, 'utf8')));
} catch {
  // No usual-forms list for this language.
}
const tableFiles = manifest.languages[language]?.files ?? [];
setFormTable(language, tableInUse(joinTables(tableFiles.map((file) => parseFormTable(strFromU8(gunzipSync(read(`public/forms/${file.path}`)))))), language, usual));
const store = createFormStore({ read: async () => new Map(), write: async () => {}, tables: registryTables, readings: { read: () => new Map(), write: () => {} } as never });
await store.load(language);

const plain = (word: string) => word.normalize('NFD').replace(/́/gu, '').normalize('NFC');
const ownClasses = new Set(OWN_CLASSES[language] ?? ['DET', 'PRON']);
/** Per spelling, the treebanks' dictionary forms and their counts; an own-class token counts as the spelling. */
const gold = new Map<string, Map<string, number>>();
/** Per spelling, the treebanks' own dictionary forms of its determiner and pronoun tokens (esta: este), right too. */
const alsoRight = new Map<string, Set<string>>();
for (const file of files) {
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const cols = line.split('\t');
    if (cols.length < 4 || cols[0]!.includes('-') || cols[0]!.includes('.') || SKIP.has(cols[3]!)) continue;
    const form = cols[1]!.toLocaleLowerCase(language);
    let lemma = cols[2]!.toLocaleLowerCase(language);
    if (ownClasses.has(cols[3]!)) {
      if (!alsoRight.has(form)) alsoRight.set(form, new Set());
      alsoRight.get(form)!.add(plain(lemma));
    }
    if (ownClasses.has(cols[3]!) || plain(lemma) === plain(form)) lemma = form;
    let seen = gold.get(form);
    if (!seen) gold.set(form, (seen = new Map()));
    seen.set(lemma, (seen.get(lemma) ?? 0) + 1);
  }
}

const counts = new Map<string, number>();
for (const { word } of await bookWords(language)) counts.set(word, (counts.get(word) ?? 0) + 1);
let total = 0;
let judged = 0;
let right = 0;
const costs: { word: string; n: number; app: string; gold: string }[] = [];
for (const [word, n] of counts) {
  total += n;
  const lemmas = gold.get(word);
  if (!lemmas) continue;
  const ranked = [...lemmas].sort((a, b) => b[1] - a[1]);
  const [top, next] = ranked;
  if (!top || top[1] < MIN_TOKENS || (next && top[1] <= 2 * next[1])) continue;
  judged += n;
  const app = store.formOf(language, word);
  // A determiner or pronoun the app saves under its usual dictionary form (esta: este) is right too.
  if (plain(app) === plain(top[0]) || (top[0] === word && alsoRight.get(word)?.has(plain(app)))) right += n;
  else costs.push({ word, n, app, gold: ranked.map(([l, c]) => `${l} ${c}`).join(', ') });
}

const pct = (n: number, of: number) => `${((100 * n) / of).toFixed(1)}%`;
console.log(`${total} words; the treebanks can judge ${pct(judged, total)}; of those the app saves ${pct(right, judged)} under the treebanks' form (${judged - right} words wrong)`);
for (const c of costs.sort((a, b) => b.n - a.n).slice(0, listed)) console.log(`${c.n}\t${c.word}\tapp ${c.app}\ttreebank ${c.gold}`);
