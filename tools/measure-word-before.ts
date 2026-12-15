/**
 * Measures the rules that read a word's class off the word before it (src/text/degree-words.ts) on held-out tagged
 * text: for each word of a treebank's test file, the class the rules give and the class the treebank gives. Prints how
 * many words the rules gave a class, and how many of those were right.
 *
 *   TOOL=measure-word-before npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/measure-word-before.mjs <lang> <grammar list file> <test .conllu files...>
 *
 * Give the language's list file (src/text/grammar/<lang>.txt) or an older one, to compare.
 */
import { readFileSync } from 'node:fs';
import { classFromWordBefore } from '../src/text/degree-words';
import { useGrammarLists } from '../src/text/grammar-lists';
import { grammarWords } from '../src/phrases/grammar-words';
import { loadParadigms } from '../src/forms/paradigms';
import { gunzipSync } from 'node:zlib';
import { existsSync } from 'node:fs';

const GOLD: Readonly<Record<string, string>> = { NOUN: 'noun', VERB: 'verb', AUX: 'verb', ADJ: 'adjective or adverb', ADV: 'adjective or adverb' };
const fits = (given: string, upos: string) => GOLD[upos] === given || (given === 'noun' && upos === 'PROPN');

async function main(): Promise<void> {
  const [language, lists, ...files] = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
  if (!language || !lists || files.length === 0) throw new Error('usage: measure-word-before <lang> <lists file> <.conllu...>');
  useGrammarLists(language, readFileSync(lists, 'utf8'));
  // As in the app once the word panel has fetched them: the tables of forms tell an adjective.
  const paradigms = `public/forms/paradigms.${language}.txt.gz`;
  if (existsSync(paradigms)) await loadParadigms(language, async () => new Response(gunzipSync(readFileSync(paradigms)).toString('utf8')));
  const grammar = grammarWords(language);
  const byClass = new Map<string, { given: number; right: number }>();
  const wrong = new Map<string, number>();
  let words = 0;
  for (const file of files) {
    for (const block of readFileSync(file, 'utf8').split('\n\n')) {
      const tokens = block.split('\n').filter((line) => /^\d+\t/u.test(line)).map((line) => line.split('\t'));
      let before = '';
      for (const [, form = '', , upos = ''] of tokens) {
        if (upos !== 'PUNCT') {
          words++;
          const key = form.toLowerCase();
          const given = classFromWordBefore(before, language, grammar(key), key);
          if (given) {
            const counts = byClass.get(given) ?? { given: 0, right: 0 };
            counts.given++;
            if (fits(given, upos)) counts.right++;
            else wrong.set(`${before.split(' ').slice(-3).join(' ')}[${form}] ${upos}`, 1);
            byClass.set(given, counts);
          }
        }
        before += `${form} `;
      }
    }
  }
  const total = [...byClass.values()].reduce((sum, c) => ({ given: sum.given + c.given, right: sum.right + c.right }), { given: 0, right: 0 });
  console.log(JSON.stringify({ language, lists, words, given: total.given, right: total.right, byClass: Object.fromEntries(byClass) }));
  if (process.argv.includes('--wrong')) console.log([...wrong.keys()].slice(0, 40).join('\n'));
}

void main();
