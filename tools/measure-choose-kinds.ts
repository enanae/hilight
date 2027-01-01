/**
 * How often a Choose card offers words of another kind than the answer (Ane, 10 Dec: "diez" beside "andar" and
 * "poder"), before and after the fix, for a reader who saved the starter book's 150 most common words:
 *
 *   TOOL=measure-choose-kinds npx rolldown -c tools/rolldown-tool.config.mjs
 *   POS_FILE=/tmp/pos/es-pos.tsv node /tmp/measure-choose-kinds.mjs es
 *
 * POS_FILE: each dictionary word and its main word class from Wiktionary (kaikki.org, the first part of speech on its
 * page), as the app's dictionary entry would name it. The reader's saved words have their class known, as their
 * entries are kept on the device; the book's other words do not, as the app has not looked them up.
 * Before measuring, copy the earlier rule beside it (not kept in the repository):
 *   git show bdf56eb:src/practice/choose.ts > tools/choose-before.ts
 */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { languageParadigms, type ParadigmTable } from '../src/forms/paradigms';
import { formOptions, infinitivesAreNouns, kindOfClass, nounsHaveGender, unchangingOptions, type FormTables } from '../src/practice/choose';
import { formOptions as formOptionsBefore } from './choose-before';
import { bookWords } from './book-words';
import { classKey } from '../src/practice/word-class';

const SAVED = 150;
const LABELS: Record<string, string> = {
  verb: 'Verb', noun: 'Noun', adj: 'Adjective', adv: 'Adverb', num: 'Numeral', name: 'Proper noun', pron: 'Pronoun', det: 'Determiner',
  prep: 'Preposition', conj: 'Conjunction', intj: 'Interjection', article: 'Article', particle: 'Particle',
};

function classes(file: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const [word, pos] = line.split('\t');
    if (word && pos) map.set(word, LABELS[pos] ?? pos);
  }
  return map;
}

async function measure(language: string) {
  const table: ParadigmTable = languageParadigms(language, new TextDecoder().decode(gunzipSync(readFileSync(`public/forms/paradigms.${language}.txt.gz`))));
  const classOf = classes(process.env.POS_FILE!);
  const words = (await bookWords(language)).map((w) => w.word);
  const counts = new Map<string, number>();
  for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
  const answerOf = new Map<string, string>();
  for (const [word] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
    const lemmas = table.lemmasOf(word);
    if (lemmas.length !== 1 || !classOf.has(lemmas[0]!)) continue;
    if (!answerOf.has(lemmas[0]!)) answerOf.set(lemmas[0]!, word);
    if (answerOf.size === SAVED) break;
  }
  const own = [...answerOf.keys()];
  const book = [...counts.keys()];
  const formOf = (printed: string) => {
    const lemmas = table.lemmasOf(printed);
    return lemmas.length === 1 ? lemmas[0]! : printed;
  };
  const tables: FormTables = { of: (w) => table.of(w), formOf, gendered: nounsHaveGender(language), infinitiveNouns: infinitivesAreNouns(language) };
  const savedClass = (w: string) => (answerOf.has(w) ? (classOf.get(w) ?? null) : null);
  // Whether an option is another kind of word than the answer, by the dictionary's main class of each.
  // An option's class is its dictionary word's, where the option is a form of one word only (era is ser's and a noun).
  const optionClass = (o: string) => {
    const lemmas = table.lemmasOf(o.toLowerCase());
    return lemmas.length > 1 ? undefined : classKey(classOf.get(lemmas[0] ?? o.toLowerCase()) ?? null);
  };
  const mixed = (lemma: string, options: string[]) => options.some((o) => {
    const own = optionClass(o);
    return own !== undefined && own !== classKey(classOf.get(lemma));
  });
  const result = { pairs: [] as string[], cards: answerOf.size, before: { choose: 0, mixed: 0, examples: [] as string[] }, after: { choose: 0, mixed: 0, examples: [] as string[] } };
  for (const [lemma, answer] of answerOf) {
    const label = classOf.get(lemma) ?? null;
    const oldKind = kindOfClass(label);
    const before = formOptionsBefore(answer, lemma, tables, { own, book, definitionOf: () => null }, lemma, oldKind === 'other' || oldKind === null ? undefined : oldKind);
    const sources = { own, book, definitionOf: () => null, classOf: savedClass };
    const chosen =
      oldKind === 'other'
        ? unchangingOptions(answer, language, sources, lemma, (w) => (w === answer ? label : savedClass(w)))
        : formOptions(answer, lemma, tables, sources, lemma, oldKind ?? undefined);
    const after = chosen && chosen.map((option) => option.word);
    if (before && mixed(lemma, before) && result.pairs.length < 8) result.pairs.push(`${answer} (${label}): ${before.join(', ')} → ${after ? after.join(', ') : 'no Choose step'}`);
    for (const [options, tally] of [[before, result.before], [after, result.after]] as const) {
      if (!options) continue;
      tally.choose++;
      if (mixed(lemma, options)) {
        tally.mixed++;
        if (tally.examples.length < 12) tally.examples.push(`${answer} (${label}): ${options.join(', ')}`);
      }
    }
  }
  // Recognise: two wrong definitions from the reader's other saved words (the app draws from up to 80 of them).
  const pool = own.slice(0, 80);
  const recognise = { cards: own.length, before: { recognise: 0, mixed: 0 }, after: { recognise: 0, mixed: 0 } };
  for (const lemma of own) {
    const others = pool.filter((w) => w !== lemma);
    const byHash = (list: string[]) => [...list].sort((a, b) => hashOf(lemma + a) - hashOf(lemma + b)).slice(0, 2);
    const before = byHash(others);
    if (before.length === 2) {
      recognise.before.recognise++;
      if (before.some((w) => classKey(classOf.get(w)) !== classKey(classOf.get(lemma)))) recognise.before.mixed++;
    }
    const after = byHash(others.filter((w) => classKey(classOf.get(w)) === classKey(classOf.get(lemma))));
    if (after.length === 2) recognise.after.recognise++;
  }
  return { choose: result, recognise };
}

function hashOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

for (const language of process.argv.slice(2)) console.log(JSON.stringify(await measure(language), null, 1));
