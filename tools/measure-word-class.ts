/**
 * How well the words before a word tell whether it is a noun or a verb, where its spelling can be either (frykter:
 * fears, or the noun frykt's plural). The word panel picks the sense, and with it the dictionary form a level is set
 * on, by the class classFromWordBefore gives (src/text/degree-words.ts). Every word of a Universal Dependencies
 * treebank whose spelling the treebank has both as a noun and as a verb is given that class from its sentence's text
 * before it, and compared with the treebank's.
 *
 *   TOOL=measure-word-class npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/measure-word-class.mjs <lang> <file.conllu ...> [--misses N]
 *
 * --misses lists the words before that most often come before such a word with no class said, with the class the
 * treebank gives the word after them.
 */
import { readFileSync } from 'node:fs';
import { useGrammarLists } from '../src/text/grammar-lists';
import { AFTER_ARTICLE, BEFORE_INFINITIVE, classFromWordBefore } from '../src/text/degree-words';

const args = process.argv.slice(2);
const missesAt = args.indexOf('--misses');
const listed = missesAt >= 0 ? Number(args[missesAt + 1]) : 0;
const [language, ...files] = args.filter((arg, i) => !arg.startsWith('--') && (missesAt < 0 || i !== missesAt + 1));

interface Token {
  form: string;
  upos: string;
  spaceAfter: boolean;
}

function sentences(text: string): Token[][] {
  const found: Token[][] = [];
  let current: Token[] = [];
  for (const line of text.split('\n')) {
    if (line.trim() === '') {
      if (current.length > 0) found.push(current);
      current = [];
      continue;
    }
    const cells = line.split('\t');
    if (cells.length < 10 || !/^\d+$/u.test(cells[0]!)) continue;
    current.push({ form: cells[1]!, upos: cells[3]!, spaceAfter: !cells[9]!.includes('SpaceAfter=No') });
  }
  if (current.length > 0) found.push(current);
  return found;
}

const all = files.flatMap((file) => sentences(readFileSync(file, 'utf8')));
const classes = new Map<string, Set<string>>();
for (const sentence of all) for (const t of sentence) {
  const key = t.form.toLowerCase();
  if (!classes.has(key)) classes.set(key, new Set());
  classes.get(key)!.add(t.upos === 'AUX' ? 'VERB' : t.upos);
}
const both = (form: string) => {
  const seen = classes.get(form.toLowerCase());
  return seen !== undefined && seen.has('NOUN') && seen.has('VERB');
};

// A dynamic ?raw import does not survive the tool bundle: the list is read from disk.
useGrammarLists(language!, readFileSync(`src/text/grammar/${language}.txt`, 'utf8'));
const tally = { words: 0, said: 0, right: 0 };
const wrong = new Map<string, number>();
const silent = new Map<string, { noun: number; verb: number }>();
for (const sentence of all) {
  let before = '';
  for (const t of sentence) {
    const gold = t.upos === 'NOUN' ? AFTER_ARTICLE : t.upos === 'VERB' || t.upos === 'AUX' ? BEFORE_INFINITIVE : null;
    if (gold && both(t.form)) {
      tally.words++;
      const said = classFromWordBefore(before, language!, false, t.form.toLowerCase());
      if (said === AFTER_ARTICLE || said === BEFORE_INFINITIVE) {
        tally.said++;
        if (said === gold) tally.right++;
        else {
          const key = `${before.trim().split(/\s+/u).slice(-2).join(' ').toLowerCase()} | ${t.form.toLowerCase()} (${gold})`;
          wrong.set(key, (wrong.get(key) ?? 0) + 1);
        }
      } else {
        const last = before.toLowerCase().match(/[\p{L}\p{N}]+[^\p{L}\p{N}]*$/u)?.[0]?.trim() ?? '(start)';
        const counts = silent.get(last) ?? { noun: 0, verb: 0 };
        counts[gold === AFTER_ARTICLE ? 'noun' : 'verb']++;
        silent.set(last, counts);
      }
    }
    before += t.form + (t.spaceAfter ? ' ' : '');
  }
}
const pct = (n: number, of: number) => `${((100 * n) / of).toFixed(1)}%`;
console.log(`${tally.words} words that are nouns or verbs: a class is said for ${pct(tally.said, tally.words)}, right for ${pct(tally.right, tally.said)} of those`);
if (listed > 0) {
  console.log('wrong:', [...wrong].sort((a, b) => b[1] - a[1]).slice(0, listed).map(([k, n]) => `${k} ${n}`).join('; '));
  console.log('no class said, by the word before:', [...silent].sort((a, b) => b[1].noun + b[1].verb - a[1].noun - a[1].verb).slice(0, listed).map(([k, c]) => `${k} n${c.noun}/v${c.verb}`).join(', '));
}
