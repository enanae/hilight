/**
 * Counts the grammar patterns the app finds in a language's text (src/phrases/grammar-patterns.ts), most found first,
 * with examples to read through: a pattern that misfires shows in them. Text files hold one paragraph a line; words
 * are read as spaces and punctuation part them, their dictionary forms from the language's form tables.
 * For a language with an analyser (ja, ko, zh) the unit tests' analysers are needed instead.
 *
 *   TOOL=measure-patterns npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/measure-patterns.mjs es <text files...> [--examples 5] [--dump found.tsv]
 *
 * --dump writes every pattern found, a line each: the pattern, the words as printed, its definition, and the sentence.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { lookUpForms } from '../src/forms/registry';
import { joinTables, parseFormTable } from '../src/forms/table';
import { parseUsualForms, withUsualFirst } from '../src/forms/usual';
import { parsePatterns, patternsIn, type PatternWord } from '../src/phrases/grammar-patterns';

function main(): void {
  const args = process.argv.slice(2);
  const examples = args.includes('--examples') ? Number(args[args.indexOf('--examples') + 1]) : 5;
  const dumpTo = args.includes('--dump') ? args[args.indexOf('--dump') + 1] : undefined;
  const dumped: string[] = [];
  const [language, ...files] = args.filter((arg, i) => !arg.startsWith('--') && args[i - 1] !== '--examples' && args[i - 1] !== '--dump');
  if (!language || files.length === 0) throw new Error('usage: measure-patterns <lang> <text files...>');
  // Read from disk: the app's lazy imports of these files do not survive the tool's bundling.
  const patterns = parsePatterns(readFileSync(`src/phrases/patterns/patterns-${language}.txt`, 'utf8'));
  const index = JSON.parse(readFileSync('public/forms/index.json', 'utf8')) as { languages: Record<string, { files: { path: string }[] }> };
  const tables = (index.languages[language]?.files ?? []).map((file) => parseFormTable(gunzipSync(readFileSync(`public/forms/${file.path}`)).toString('utf8')));
  let usual: ReadonlyMap<string, string> = new Map();
  try {
    usual = parseUsualForms(readFileSync(`src/forms/usual/${language}.txt`, 'utf8'));
  } catch {
    // No usual words for the language.
  }
  const table = tables.length ? withUsualFirst(joinTables(tables), usual) : null;
  const formsOf = (word: string) => [word, ...((table && lookUpForms(table, language, word)?.candidates) ?? [])];
  const found = new Map<string, string[]>();
  let words = 0;
  for (const file of files) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const read: PatternWord[] = [];
      for (const match of line.matchAll(/(\P{L}*)([\p{L}\p{M}'’-]+)/gu)) {
        const printed = match[2]!;
        read.push({ printed, forms: formsOf(printed.toLocaleLowerCase(language)), before: read.length === 0 ? '' : match[1]! });
      }
      words += read.length;
      for (const at of patternsIn(read, patterns)) {
        const list = found.get(at.pattern.shown) ?? [];
        list.push(at.printed);
        found.set(at.pattern.shown, list);
        const sentence = line.split(/(?<=[.!?…])\s+/u).find((part) => part.includes(read[at.first]!.printed)) ?? line;
        if (dumpTo) dumped.push([at.pattern.shown, at.printed, at.pattern.definition, sentence.trim()].join('\t'));
      }
    }
  }
  if (dumpTo) writeFileSync(dumpTo, `${dumped.join('\n')}\n`);
  console.log(`${language}: ${words} words, ${[...found.values()].reduce((sum, list) => sum + list.length, 0)} patterns found`);
  for (const [shown, list] of [...found].sort((a, b) => b[1].length - a[1].length)) {
    console.log(`${String(list.length).padStart(5)}  ${shown}: ${list.slice(0, examples).join(' | ')}`);
  }
}

main();
