/**
 * Counts the fixed expressions the app finds in a language's text (src/phrases/expressions.ts): how many words are
 * read inside one, and which expressions, most found first. Text files hold one paragraph a line; a line "Nivå 3" or
 * "Level 3" starts a part counted on its own (the Norwegian starter's stories, by level). A sentence is read as the
 * app reads a clause: words with nothing but spaces between them.
 *
 *   TOOL=measure-expressions npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/measure-expressions.mjs nb <text files...> [--examples 40]
 */
import { tokenize } from '../src/text/tokenizer';
import { withElided } from '../src/phrases/expressions';
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { lookUpForms, modernForm, setFormTable, setOlderSpelling } from '../src/forms/registry';
import { joinTables, parseFormTable } from '../src/forms/table';
import { parseUsualForms, tableInUse } from '../src/forms/usual';
import { expressionAt, parseExpressions } from '../src/phrases/expressions';
import { grammarLists, useGrammarLists } from '../src/text/grammar-lists';
import { parseWordTypes, setWordTypes } from '../src/dictionary/word-types';
import { existsSync } from 'node:fs';
import { loadVietnameseWords } from '../src/text/vietnamese-words';
import { loadThaiWords } from '../src/text/thai-words';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const examples = args.includes('--examples') ? Number(args[args.indexOf('--examples') + 1]) : 30;
  // --dump file: every expression found, a line each: expression, the words as printed, how the first word was read
  // (as printed, or "via <dictionary form>" and whether that is its usual one), the clause. For reading through.
  const dumpTo = args.includes('--dump') ? args[args.indexOf('--dump') + 1] : undefined;
  const dumped: string[] = [];
  const [language, ...files] = args.filter((arg, i) => !arg.startsWith('--') && args[i - 1] !== '--examples' && args[i - 1] !== '--dump');
  if (!language || files.length === 0) throw new Error('usage: measure-expressions <lang> <text files...>');
  // Read from disk: the app's lazy imports of these files do not survive the tool's bundling.
  // Some languages have no counted list (Hindi, Arabic, Vietnamese, Thai): their expressions are read without one.
  const grammarFile = `src/text/grammar/${language}.txt`;
  if (existsSync(grammarFile)) useGrammarLists(language, readFileSync(grammarFile, 'utf8'));
  const typesFile = `src/dictionary/word-types/${language}.txt`;
  if (existsSync(typesFile)) setWordTypes(language, parseWordTypes(readFileSync(typesFile, 'utf8')));
  // Vietnamese words of several syllables are read as one, as on the page: an expression may not end inside one.
  if (language === 'vi') await loadVietnameseWords();
  if (language === 'th') await loadThaiWords(async (url) => new Response(readFileSync(`public/words/${url.split('/').pop()}`)));
  const lists = grammarLists(language);
  const modern = (word: string) => modernForm(language, word);
  const expressions = parseExpressions(readFileSync(`src/phrases/expressions/expressions-${language}.txt`, 'utf8'));
  const index = JSON.parse(readFileSync('public/forms/tables.json', 'utf8')) as { languages: Record<string, { files: { path: string }[] }> };
  const tables = (index.languages[language]?.files ?? []).map((file) => parseFormTable(gunzipSync(readFileSync(`public/forms/${file.path}`)).toString('utf8')));
  let usual: ReadonlyMap<string, string> = new Map();
  try {
    usual = parseUsualForms(readFileSync(`src/forms/usual/${language}.txt`, 'utf8'));
  } catch {
    // No usual words for the language.
  }
  const table = tables.length ? tableInUse(joinTables(tables), language, usual) : null;
  // As the app's forms.candidates: the table's dictionary forms, the word itself when it has none.
  // --older: the text is in an older spelling (Hamsun's "sig", "efter"), read as the app reads such a book.
  if (table) setFormTable(language, table);
  if (args.includes('--older')) setOlderSpelling(language, true);
  const formOf = (word: string) => {
    const found = table && lookUpForms(table, language, word);
    return found && found.candidates.length > 0 ? found.candidates : [word];
  };
  const parts = new Map<string, { words: number; inside: number; prepositions: number; prepositionsInside: number; found: Map<string, number>; seen: string[] }>();
  let part = 'all';
  for (const file of files) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const level = /^(?:Nivå|Level)\s+(\d)/u.exec(line.trim());
      if (level) {
        part = `level ${level[1]}`;
        continue;
      }
      const counts = parts.get(part) ?? { words: 0, inside: 0, prepositions: 0, prepositionsInside: 0, found: new Map(), seen: [] };
      parts.set(part, counts);
      for (const clause of line.split(/[^\p{L}\p{M}'’\s-]+/u)) {
        // As the page splits them: "s'est" is s' and est (French, Italian elision).
        const words: string[] = [];
        let gap = '';
        for (const token of tokenize(clause, language)) {
          if (!token.isWord) gap += token.text;
          else {
            words.push(withElided(gap, token.text, language));
            gap = '';
          }
        }
        let covered = -1;
        words.forEach((_, i) => {
          counts.words++;
          const preposition = lists.has('prepositions', modern(words[i]!.toLocaleLowerCase()));
          if (preposition) counts.prepositions++;
          const found = expressionAt(words, i, language, expressions, formOf);
          if (!found) return;
          counts.inside++;
          if (preposition) counts.prepositionsInside++;
          if (found.first > covered) {
            counts.found.set(found.text, (counts.found.get(found.text) ?? 0) + 1);
            if (counts.seen.length < examples) counts.seen.push(`${words.slice(found.first, found.last + 1).join(' ')}  =  ${found.text}: ${found.definition}`);
            if (dumpTo) {
              const first = words[found.first]!.toLocaleLowerCase(language);
              const head = found.text.split(' ')[0]!;
              const via = first === head ? 'printed' : formOf(first)[0] === head ? `usual ${head}` : `other ${head} (usual ${formOf(first)[0]})`;
              dumped.push([found.text, words.slice(found.first, found.last + 1).join(' '), via, found.definition, clause.trim()].join('\t'));
            }
            covered = found.last;
          }
        });
      }
    }
  }
  if (dumpTo) writeFileSync(dumpTo, `${dumped.join('\n')}\n`);
  for (const [name, counts] of parts) {
    const top = [...counts.found].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([text, n]) => `${text} ${n}`).join(', ');
    console.log(`${name}: ${counts.words} words, ${counts.inside} inside an expression (${((100 * counts.inside) / Math.max(counts.words, 1)).toFixed(1)}%), ${counts.found.size} expressions; prepositions ${counts.prepositionsInside} of ${counts.prepositions} inside one. Most: ${top}`);
    for (const example of counts.seen) console.log(`    ${example}`);
  }
}

void main();
