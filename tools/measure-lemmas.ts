/**
 * How often the app saves a word under the dictionary form a person would (story N7): every word of a Universal
 * Dependencies treebank (hand-checked dictionary forms) is given its dictionary form as the app gives it out of
 * context (the forms store with the real tables in public/forms/ and the usual-forms list, as the reader's levels are
 * kept), and compared with the treebank's. Also the best any out-of-context choice could do: each spelling's most
 * common dictionary form in the file.
 *
 *   TOOL=measure-lemmas npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/measure-lemmas.mjs <lang> <file.conllu ...> [--wrong N]
 *
 * Names, numbers and punctuation are left out. --wrong lists the N spellings that cost the most words, with the
 * treebank's form and the app's.
 */
import { readFileSync } from 'node:fs';
import { gunzipSync, strFromU8 } from 'fflate';
import { joinTables, parseFormTable } from '../src/forms/table';
import { setFormTable } from '../src/forms/registry';
import { useGrammarLists } from '../src/text/grammar-lists';
import { parseUsualForms, tableInUse } from '../src/forms/usual';
import { createFormStore, registryTables } from '../src/phrases/forms';
import type { FormsManifest } from '../src/forms/download';

const args = process.argv.slice(2);
const wrongAt = args.indexOf('--wrong');
const listed = wrongAt >= 0 ? Number(args[wrongAt + 1]) : 0;
const [language, ...files] = args.filter((arg, i) => !arg.startsWith('--') && i !== wrongAt + 1 || wrongAt < 0 && !arg.startsWith('--'));

const read = (path: string) => new Uint8Array(readFileSync(path));
const manifest = JSON.parse(strFromU8(read('public/forms/tables.json'))) as FormsManifest;
let usual = new Map<string, string>();
try {
  usual = new Map(parseUsualForms(readFileSync(`src/forms/usual/${language}.txt`, 'utf8')));
} catch {
  // No usual-forms list for this language.
}
try {
  useGrammarLists(language!, readFileSync(`src/text/grammar/${language}.txt`, 'utf8'));
} catch {
  // No grammar lists for this language.
}
const files0 = manifest.languages[language!]?.files ?? [];
setFormTable(language!, tableInUse(joinTables(files0.map((file) => parseFormTable(strFromU8(gunzipSync(read(`public/forms/${file.path}`)))))), language!, usual));
const store = createFormStore({ read: async () => new Map(), write: async () => {}, tables: registryTables, readings: { read: () => new Map(), write: () => {} } as never });
await store.load(language!);

const policy = args.includes('--policy');
const OWN_CLASSES: Record<string, string[]> = { nb: ['DET', 'PRON', 'ADJ'] };
const SKIP = new Set(['PUNCT', 'NUM', 'SYM', 'PROPN', 'X']);
const pairs = new Map<string, Map<string, number>>();
let words = 0;
for (const file of files) {
  for (const line of readFileSync(file!, 'utf8').split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const cols = line.split('\t');
    if (cols.length < 4 || cols[0]!.includes('-') || cols[0]!.includes('.') || SKIP.has(cols[3]!)) continue;
    const form = cols[1]!.toLocaleLowerCase(language);
    let lemma = cols[2]!.toLocaleLowerCase(language);
    // --policy: the app's own rules count as right (an article or pronoun keeps its own level; in Norwegian an
    // adjective's comparative or adverb too); an accent the old spelling rules wrote (éste, sólo) is the same word.
    if (policy && (OWN_CLASSES[language!] ?? ['DET', 'PRON']).includes(cols[3]!) && store.formOf(language!, form) === form) lemma = form;
    if (policy) lemma = lemma.normalize('NFD').replace(/\u0301/gu, '').normalize('NFC') === form.normalize('NFD').replace(/\u0301/gu, '').normalize('NFC') ? form : lemma;
    if (!/^\p{L}+$/u.test(form)) continue;
    words++;
    let seen = pairs.get(form);
    if (!seen) pairs.set(form, (seen = new Map()));
    seen.set(lemma, (seen.get(lemma) ?? 0) + 1);
  }
}

let right = 0;
let best = 0;
const costs: { form: string; cost: number; app: string; gold: string }[] = [];
for (const [form, lemmas] of pairs) {
  const app = store.formOf(language!, form);
  const total = [...lemmas.values()].reduce((a, b) => a + b, 0);
  const top = [...lemmas.entries()].sort((a, b) => b[1] - a[1])[0]!;
  const got = lemmas.get(app) ?? 0;
  right += got;
  best += top[1];
  if (top[1] > got) costs.push({ form, cost: top[1] - got, app, gold: [...lemmas.entries()].map(([l, n]) => `${l} ${n}`).join(', ') });
  void total;
}
const pct = (n: number) => `${((100 * n) / words).toFixed(1)}%`;
console.log(`${words} words (${pairs.size} spellings): the app's dictionary form is the treebank's for ${pct(right)}; the best out-of-context choice would get ${pct(best)}`);
for (const c of costs.sort((a, b) => b.cost - a.cost).slice(0, listed)) console.log(`${c.cost}\t${c.form}\tapp ${c.app}\ttreebank ${c.gold}`);
