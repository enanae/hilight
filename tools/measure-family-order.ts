/**
 * How many of the words shown first on the Family tab are words the reader has read, before and after the words were
 * put in the order of src/families/family-places.ts (29 Dec 2026).
 *
 *   TOOL=measure-family-order npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/measure-family-order.mjs sv da ...
 *
 * The reader is halfway through the starter book and has marked nothing. For each different word of the first half that
 * has a family with another word of that half in it, the first five words shown are counted (the circles, but for
 * "N more"). `before`: every word of the whole book first, then the file's order. `lost`: words whose five now hold fewer words read
 * than before, which should be none.
 */
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { bookText, bookWords } from './book-words';
import { familyOf, lettersFamily, parseFamilies, type Family, type FamilyData } from '../src/families/families';
import { firstPlaces, familyGroups, withBookWords } from '../src/families/family-places';
import { fallbackForms } from '../src/dictionary/fallback-forms';
import { languageParadigms } from '../src/forms/paradigms';
import { wordKeyOf } from '../src/text/word-key';
import { BookRead } from '../src/vocab/book-read';

const SHOWN = 5;
const EXAMPLES = 3;
const args = process.argv.slice(2);

function familyIn(data: FamilyData, word: string, language: string): Family | null {
  return data.kind === 'letters' ? lettersFamily(data, word, null, fallbackForms(language, word)) : familyOf(data, word);
}

function readInHalves(language: string): BookRead {
  const paragraphs = bookText(language).split('\n').filter((line) => line.trim() !== '');
  const read = new BookRead(language);
  const middle = Math.ceil(paragraphs.length / 2);
  for (const half of [paragraphs.slice(0, middle), paragraphs.slice(middle)]) {
    const section = read.startSection();
    half.forEach((paragraph) => section.add(paragraph));
    section.end();
  }
  return read;
}

for (const language of args) {
  const data = parseFamilies(gunzipSync(readFileSync(`public/families/${language}.json.gz`)).toString('utf8'));
  const table = `public/forms/paradigms.${language}.txt.gz`;
  const paradigms = existsSync(table) ? languageParadigms(language, new TextDecoder().decode(gunzipSync(readFileSync(table)))) : null;
  // Sets the language's analyser up as the app does.
  await bookWords(language);
  const read = readInHalves(language);
  const formsOfLemma = new Map<string, string[]>();
  for (const word of read.words.keys()) {
    const lemmas = paradigms?.lemmasOf(word) ?? [];
    if (lemmas.length === 1) formsOfLemma.set(lemmas[0]!, [...(formsOfLemma.get(lemmas[0]!) ?? []), word]);
  }
  const keyOf = (word: string) => wordKeyOf(word, language);
  const formsOf = (key: string) => [key, ...(formsOfLemma.get(key) ?? [])];
  const totals = { words: 0, before: 0, after: 0, most: 0, lost: 0, added: 0 };
  const examples: string[] = [];
  const seen = new Set<string>();
  read.sections[0]!.eachCounted((printed) => seen.add(printed));
  const started = performance.now();
  for (const printed of seen) {
    const lemmas = paradigms?.lemmasOf(printed) ?? [];
    const found = familyIn(data, printed, language) ?? (lemmas.length === 1 ? familyIn(data, lemmas[0]!, language) : null);
    if (!found) continue;
    const family = withBookWords(found, data, read.words.keys());
    const places = firstPlaces(read, family.relatives.map((r) => keyOf(r.word)), formsOf, (section) => section === 0);
    const placeOf = (word: string) => places.get(keyOf(word));
    const isRead = (word: string) => placeOf(word)?.isRead === true;
    const all = family.relatives.filter((r) => isRead(r.word)).length;
    if (all === 0) continue;
    const inBook = found.relatives.filter((r) => placeOf(r.word));
    const before = [...inBook, ...found.relatives.filter((r) => !placeOf(r.word))].slice(0, SHOWN).map((r) => r.word);
    const groups = familyGroups(family, placeOf, () => false);
    const after = [...groups.read, ...groups.later, ...groups.elsewhere].slice(0, SHOWN).map((r) => r.word);
    const [was, now] = [before.filter(isRead).length, after.filter(isRead).length];
    totals.words++;
    totals.before += was;
    totals.after += now;
    totals.most += Math.min(SHOWN, all);
    totals.lost += Number(now < was);
    totals.added += family.relatives.length - found.relatives.length;
    if (now > was && examples.length < EXAMPLES) examples.push(`${printed}: ${before.join(' ')} -> ${after.join(' ')}`);
  }
  const each = ((performance.now() - started) / Math.max(1, seen.size)).toFixed(1);
  console.log(`${language}: ${totals.words} words with a family word read; read words among the first five ${totals.before} -> ${totals.after} of ${totals.most}; fewer than before in ${totals.lost}; book words added ${totals.added}; ${each} ms a word`);
  for (const example of examples) console.log(`   ${example}`);
}
