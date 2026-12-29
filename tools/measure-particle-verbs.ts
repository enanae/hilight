/**
 * How often the app joins a verb with its particle at the end of the clause as a person would (German "fängt … an" is
 * anfangen): every sentence of a Universal Dependencies treebank is split as the page splits it, with the language's
 * real table of word forms (public/forms/) and no verbs learned from the dictionary, and each joined verb the app
 * gives is compared with the treebank's particles (relation compound:prt) and their verbs' hand-checked dictionary
 * forms.
 *
 *   TOOL=measure-particle-verbs npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/measure-particle-verbs.mjs <lang> <file.conllu ...> [--examples N]
 *
 * Counts: the treebank's separated particles, those the app joined to the right verb, joins the treebank does not
 * have (wrong), and the right verb joined under another dictionary form. --examples lists N wrong and N missed.
 */
import { readFileSync } from 'node:fs';
import { gunzipSync, strFromU8 } from 'fflate';
import { joinTables, parseFormTable } from '../src/forms/table';
import { setFormTable } from '../src/forms/registry';
import { tokenize } from '../src/text/tokenizer';
import { parseUsualForms, tableInUse } from '../src/forms/usual';
import { useGrammarLists } from '../src/text/grammar-lists';
import type { FormsManifest } from '../src/forms/download';

const args = process.argv.slice(2);
const examplesAt = args.indexOf('--examples');
const examples = examplesAt >= 0 ? Number(args[examplesAt + 1]) : 0;
const [language, ...files] = args.filter((arg, i) => !arg.startsWith('--') && (examplesAt < 0 || i !== examplesAt + 1));
if (!language || files.length === 0) throw new Error('usage: measure-particle-verbs <lang> <file.conllu ...>');

const read = (path: string) => new Uint8Array(readFileSync(path));
const manifest = JSON.parse(strFromU8(read('public/forms/tables.json'))) as FormsManifest;
const tableFiles = manifest.languages[language]?.files ?? [];
let usual = new Map<string, string>();
try {
  usual = new Map(parseUsualForms(readFileSync(`src/forms/usual/${language}.txt`, 'utf8')));
} catch {
  // No usual-forms list for this language.
}
const parts = tableFiles.map((file) => parseFormTable(strFromU8(gunzipSync(read(`public/forms/${file.path}`)))));
setFormTable(language, parts.length ? tableInUse(joinTables(parts), language, usual) : null);

try {
  useGrammarLists(language, readFileSync(`src/text/grammar/${language}.txt`, 'utf8'));
} catch {
  // No grammar lists for this language.
}

interface Word {
  id: number;
  form: string;
  lemma: string;
  head: number;
  deprel: string;
}

let gold = 0;
let right = 0;
let otherForm = 0;
let wrong = 0;
const wrongSeen: string[] = [];
const missedSeen: string[] = [];

for (const file of files) {
  for (const block of readFileSync(file, 'utf8').split(/\n\s*\n/)) {
    const text = /^# text = (.*)$/m.exec(block)?.[1];
    if (!text) continue;
    const words: Word[] = block
      .split('\n')
      .filter((line) => /^\d+\t/.test(line))
      .map((line) => {
        const [id, form, lemma, , , , head, deprel] = line.split('\t');
        return { id: Number(id), form: form!, lemma: lemma!, head: Number(head), deprel: deprel! };
      });
    // The treebank's pairs: "verb as printed\nparticle as printed" -> joined dictionary form.
    const expected = new Map<string, string>();
    for (const particle of words.filter((word) => word.deprel === 'compound:prt')) {
      const verb = words.find((word) => word.id === particle.head);
      if (!verb || verb.id > particle.id) continue;
      // Dutch treebanks write the joined verb already, with a line between its parts ("op_lossen").
      const joined = verb.lemma.includes('_') ? verb.lemma.replace('_', '') : particle.form + verb.lemma;
      expected.set(`${verb.form}\n${particle.form}`, joined.toLowerCase());
    }
    gold += expected.size;
    const found = new Set<string>();
    const tokens = tokenize(text, language);
    tokens.forEach((token) => {
      if (!token.isWord || !token.joined || token.lemma === undefined) return;
      const [verb, ...rest] = token.joined.split(/ … |\s+/u);
      // Each pair once, from its verb (the first piece).
      if (token.text !== verb) return;
      const key = `${verb}\n${rest.at(-1) ?? ''}`;
      const wanted = expected.get(key);
      if (wanted === undefined) {
        wrong++;
        if (wrongSeen.length < examples) wrongSeen.push(`${token.joined} -> ${token.lemma} | ${text}`);
      } else if (wanted === token.lemma.toLowerCase()) right++;
      else otherForm++;
      found.add(key);
    });
    for (const [key, joined] of expected) {
      if (!found.has(key) && missedSeen.length < examples) missedSeen.push(`${key.replace('\n', ' … ')} (${joined}) | ${text}`);
    }
  }
}

const share = (n: number) => `${((100 * n) / Math.max(1, gold)).toFixed(1)}%`;
console.log(`${language}: ${gold} separated particles; joined right ${right} (${share(right)}), right verb other form ${otherForm}, wrong joins ${wrong}`);
if (examples) {
  console.log('\nWrong joins:\n' + wrongSeen.join('\n'));
  console.log('\nMissed:\n' + missedSeen.join('\n'));
}
