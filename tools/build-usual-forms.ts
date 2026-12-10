/**
 * Writes src/forms/usual/<lang>.txt: for spellings the language's table of forms lists as a dictionary form of their
 * own and also as a form of another word, the other word, where real text uses the spelling as that word more often
 * (Spanish "van" is the noun van in the table, and a form of ir; in text it is almost always ir). The app puts that
 * word first among the spelling's dictionary forms (src/forms/registry.ts), so its level and the word panel follow it.
 *
 *   TOOL=build-usual-forms npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/build-usual-forms.mjs es public/forms/forms.es.txt.gz <treebank .conllu files...>
 *
 * Counts come from Universal Dependencies treebanks (https://universaldependencies.org), each token's form and lemma:
 * for Spanish, UD_Spanish-AnCora and UD_Spanish-GSD (credited in public/forms/NOTICE.txt). A token of a name is not
 * counted. A token that is an article or a pronoun counts for the spelling itself (the article "la" keeps its own
 * level, though the treebank's lemma for it is "el"). Another word wins only when it is at least MIN_COUNT tokens and
 * more than the spelling's own; otherwise the spelling stays out of the file and the table decides as before.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parseFormTable, tableKey, type FormTable } from '../src/forms/table';

const MIN_COUNT = 5;
/**
 * Spellings left as their own word, though the treebanks give them to another: "gracias" is tagged as the plural of
 * gracia ("gracias a"), but a reader meets it as "thank you", the meaning its own entry gives.
 */
const KEEP_OWN = new Set(['gracias']);
/** Word classes whose tokens count for the spelling itself, whatever their lemma. */
const OWN_CLASSES = new Set(['DET', 'PRON']);

type Counts = Map<string, Map<string, number>>;

/** Per spelling (as the table keys it), how many tokens each lemma had, for the classes that count. */
function countTokens(language: string, files: readonly string[]): { own: Map<string, number>; other: Counts } {
  const own = new Map<string, number>();
  const other: Counts = new Map();
  for (const file of files) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (line === '' || line.startsWith('#')) continue;
      const [id = '', form = '', lemma = '', wordClass = ''] = line.split('\t');
      if (id.includes('-') || id.includes('.') || wordClass === 'PROPN') continue;
      const spelling = tableKey(language, form.toLowerCase());
      const lemmaKey = tableKey(language, lemma.toLowerCase());
      if (lemmaKey === spelling || OWN_CLASSES.has(wordClass)) {
        own.set(spelling, (own.get(spelling) ?? 0) + 1);
        continue;
      }
      let lemmas = other.get(spelling);
      if (!lemmas) other.set(spelling, (lemmas = new Map()));
      lemmas.set(lemmaKey, (lemmas.get(lemmaKey) ?? 0) + 1);
    }
  }
  return { own, other };
}

/** The spellings whose usual word is another of their table's dictionary forms, with that word, sorted. */
function usualForms(table: FormTable, counts: ReturnType<typeof countTokens>): [string, string][] {
  const found: [string, string][] = [];
  for (const [spelling, lemmas] of counts.other) {
    const candidates = table.candidates(spelling);
    if (!candidates || candidates[0] !== spelling || KEEP_OWN.has(spelling)) continue;
    const ranked = [...lemmas].filter(([lemma]) => candidates.includes(lemma)).sort((a, b) => b[1] - a[1]);
    const best = ranked[0];
    if (best && best[1] >= MIN_COUNT && best[1] > (counts.own.get(spelling) ?? 0)) found.push([spelling, best[0]]);
  }
  return found.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

function main(): void {
  const [language, tablePath, ...treebanks] = process.argv.slice(2);
  if (!language || !tablePath || treebanks.length === 0) throw new Error('usage: build-usual-forms <lang> <forms table .txt.gz> <.conllu files...>');
  const table = parseFormTable(gunzipSync(readFileSync(tablePath)).toString('utf8'));
  const pairs = usualForms(table, countTokens(language, treebanks));
  const out = `src/forms/usual/${language}.txt`;
  writeFileSync(out, pairs.map(([spelling, lemma]) => `${spelling} ${lemma}\n`).join(''));
  console.log(`${out}: ${pairs.length} spellings`);
}

main();
