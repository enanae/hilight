/**
 * How often a phrase a reader saves finds its own dictionary entry (src/phrases/dictionary.ts), per language.
 *
 *   TOOL=measure-phrases npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/measure-phrases.mjs <titles.tsv> <language> [--misses N]
 *
 * The phrases: every place in the language's starter book where the words of a phrase that Wiktionary has an entry
 * for stand together (a few other words may stand between: "echar mucho de menos"), in any order ("machte sich auf
 * den Weg" for "sich auf den Weg machen"). A word fits the entry's word when it is that word, a form of it in the
 * language's form table, or a reflexive pronoun where the entry has the language's own. The reader is taken to select
 * from the first of those words to the last, as printed. The phrase is found when one of the forms the app looks it
 * up under (phraseCandidates) is the entry's title.
 *
 * <titles.tsv>: the language's entries with a space in their title, one a line: title, part of speech, and 1 when
 * every sense is a form of another entry (those are left out). Made from the Wiktextract export.
 */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { languageParadigms, type ParadigmTable } from '../src/forms/paradigms';
import { phraseCandidates } from '../src/phrases/dictionary';
import { tokenizeBlock } from '../src/text/book-text';
import { wordKey } from '../src/text/tokenizer';
import { bookText } from './book-words';

/** At most this many other words between the phrase's own. */
const MAX_BETWEEN = 2;
/** Languages that put a phrase's verb last in its entry and second in a sentence. */
const VERB_LAST = new Set(['de', 'nl']);
/** Parts of speech that are not a phrase a reader would save to learn. */
const NOT_PHRASES = new Set(['name', 'character', 'symbol', 'abbrev', 'suffix', 'prefix', 'num']);
/** A gap that ends a sentence or clause: a phrase never runs across it. */
const BREAK = /[.!?;:…"“”«»()]/u;

/** Reflexive pronouns, by language: the entry's (first) stands for any of the others in a book. */
const REFLEXIVES: Record<string, readonly string[]> = {
  de: ['sich', 'mich', 'dich', 'uns', 'euch'],
  nl: ['zich', 'me', 'mij', 'je', 'ons', 'jullie'],
  sv: ['sig', 'mig', 'dig', 'oss', 'er'],
  da: ['sig', 'mig', 'dig', 'os', 'jer'],
  nb: ['seg', 'meg', 'deg', 'oss', 'dere'],
  fr: ['se', 'me', 'te', 'nous', 'vous', "s'", "m'", "t'"],
  es: ['se', 'me', 'te', 'nos', 'os'],
  it: ['si', 'mi', 'ti', 'ci', 'vi'],
  pt: ['se', 'me', 'te', 'nos', 'vos'],
  pl: ['się'],
  en: ['oneself', 'myself', 'yourself', 'himself', 'herself', 'itself', 'ourselves', 'yourselves', 'themselves'],
};
/** Possessive stand-ins in English entries ("make up one's mind"). */
const STAND_INS: Record<string, readonly string[]> = {
  en: ["one's", 'my', 'your', 'his', 'her', 'its', 'our', 'their'],
  de: ['jemandem', 'jemanden', 'jemand', 'etwas'],
};

/** A reflexive verb as an entry writes it, as its verb: darse, alzarsi, levantar-se. */
function withoutReflexive(language: string, word: string): string {
  if (language === 'es' && /(?:ar|er|ir)se$/u.test(word)) return word.slice(0, -2);
  if (language === 'it' && /(?:ar|er|ir|r)si$/u.test(word)) return `${word.slice(0, -2)}e`;
  if (language === 'pt' && word.endsWith('-se')) return word.slice(0, -3);
  return word;
}

interface Occurrence {
  title: string;
  printed: string;
  candidates: string[];
}

interface Entry {
  /** As Wiktionary titles it: German nouns keep their capital ("Spaß haben"), which a lookup must match. */
  title: string;
  words: string[];
}

function loadEntries(file: string): Entry[] {
  const out = new Map<string, Entry>();
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const [title, pos, formOf] = line.split('\t');
    if (!title || !pos || formOf === '1' || NOT_PHRASES.has(pos)) continue;
    const lower = title.toLowerCase();
    if (/[0-9]/u.test(lower) || out.has(lower)) continue;
    out.set(lower, { title, words: lower.split(/\s+/u) });
  }
  return [...out.values()];
}

function measure(language: string, titles: string, misses: number): void {
  const table: ParadigmTable = languageParadigms(language, new TextDecoder().decode(gunzipSync(readFileSync(`public/forms/paradigms.${language}.txt.gz`))));
  const formOf = (word: string) => (table.of(word).length > 0 ? word : (table.lemmasOf(word)[0] ?? word));
  const reflexives = REFLEXIVES[language] ?? [];
  const standIns = STAND_INS[language] ?? [];
  /** Whether a book word (its key) fits an entry's word. */
  const fits = (key: string, wanted: string): boolean => {
    if (key === wanted) return true;
    const form = formOf(key);
    if (form === wanted || table.lemmasOf(key).includes(wanted)) return true;
    if (reflexives.includes(wanted) && reflexives.includes(key)) return true;
    if (standIns.includes(wanted) && standIns.includes(key)) return true;
    const verb = withoutReflexive(language, wanted);
    return verb !== wanted && (form === verb || table.lemmasOf(key).includes(verb));
  };
  const entries = loadEntries(titles);
  // Entries by each of their words that is not a little word, to try only the entries a book word could start.
  const byWord = new Map<string, Entry[]>();
  for (const entry of entries) {
    for (const w of new Set(entry.words.map((x) => withoutReflexive(language, x)))) {
      const list = byWord.get(w);
      if (list) list.push(entry);
      else byWord.set(w, [entry]);
    }
  }

  const found: Occurrence[] = [];
  const missed: Occurrence[] = [];
  for (const paragraph of bookText(language).split(/\n+/u)) {
    if (!paragraph.trim()) continue;
    // Runs of words with no sentence break between them.
    const runs: { key: string; text: string; start: number; end: number }[][] = [[]];
    let position = 0;
    for (const token of tokenizeBlock(paragraph, language)) {
      const start = position;
      position += token.text.length;
      if (!token.isWord) {
        if (BREAK.test(token.text)) runs.push([]);
        continue;
      }
      runs.at(-1)!.push({ key: wordKey(token, language), text: token.text, start, end: position });
    }
    for (const run of runs) {
      const seen = new Set<string>();
      for (let i = 0; i < run.length; i++) {
        const tried = new Set<Entry>();
        for (const head of new Set([run[i]!.key, formOf(run[i]!.key), ...table.lemmasOf(run[i]!.key)])) {
          for (const entry of byWord.get(head) ?? []) {
            if (tried.has(entry)) continue;
            tried.add(entry);
            const between = entry.words.length > 2 ? MAX_BETWEEN : 0;
            const window = run.slice(i, i + entry.words.length + between);
            // In the entry's order; in German and Dutch the verb, last in the entry, may come first ("machte sich auf den Weg").
            const orders = [entry.words];
            if (VERB_LAST.has(language) && entry.words.length > 1) orders.push([entry.words.at(-1)!, ...entry.words.slice(0, -1)]);
            let span: typeof window | null = null;
            for (const order of orders) {
              let at = 0;
              let ok = true;
              for (const wanted of order) {
                while (at < window.length && !fits(window[at]!.key, wanted)) at++;
                if (at >= window.length || (at === 0) !== (wanted === order[0])) {
                  ok = false;
                  break;
                }
                at++;
              }
              if (ok && at - order.length <= between) {
                span = window.slice(0, at);
                break;
              }
            }
            if (!span) continue;
            const printed = paragraph.slice(span[0]!.start, span.at(-1)!.end);
            const id = `${entry.title}@${span[0]!.start}`;
            if (seen.has(id)) continue;
            seen.add(id);
            const formsOf = (word: string) => [...new Set([formOf(word), ...table.lemmasOf(word)])];
            const candidates = phraseCandidates(language, printed, span.map((w) => w.key), formOf, formsOf);
            (candidates.includes(entry.title) ? found : missed).push({ title: entry.title, printed, candidates });
          }
        }
      }
    }
  }
  const all = found.length + missed.length;
  const share = (n: number) => `${all ? Math.round((100 * n) / all) : 0}%`;
  console.log(JSON.stringify({ language, entries: entries.length, phrasesInBook: all, found: share(found.length), differentEntries: new Set([...found, ...missed].map((o) => o.title)).size }));
  if (misses > 0) {
    const counts = new Map<string, { n: number; example: Occurrence }>();
    for (const o of missed) {
      const c = counts.get(o.title);
      if (c) c.n++;
      else counts.set(o.title, { n: 1, example: o });
    }
    for (const [title, { n, example }] of [...counts.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, misses)) {
      console.log(`  ${n}× ${title}  ←  "${example.printed}"  tried: ${example.candidates.join(' | ')}`);
    }
  }
}

const [titles, language, flag, count] = process.argv.slice(2);
if (!titles || !language) throw new Error('usage: measure-phrases <titles.tsv> <language> [--misses N]');
measure(language, titles, flag === '--misses' ? Number(count) : 0);
