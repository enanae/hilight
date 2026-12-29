/**
 * Counts the grammar patterns the app finds in a language's text (src/phrases/grammar-patterns.ts), most found first,
 * with examples to read through: a pattern that misfires shows in them. Text files hold one paragraph a line; words
 * are read as spaces and punctuation part them, their dictionary forms from the language's form tables.
 * A language with an analyser (ja, ko, zh) is read by it, as the app reads it (tools/book-words.ts); Korean needs the
 * model files (npm run kiwi-model).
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
import { parseUsualForms, tableInUse } from '../src/forms/usual';
import { parsePatterns, patternsIn, type PatternWord } from '../src/phrases/grammar-patterns';
import { elidedParts, tokenize, wordKey, type Token } from '../src/text/tokenizer';
import { loadThaiWords } from '../src/text/thai-words';
import { loadVietnameseWords } from '../src/text/vietnamese-words';
import { bookTokens } from './book-words';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const examples = args.includes('--examples') ? Number(args[args.indexOf('--examples') + 1]) : 5;
  const dumpTo = args.includes('--dump') ? args[args.indexOf('--dump') + 1] : undefined;
  const dumped: string[] = [];
  const [language, ...files] = args.filter((arg, i) => !arg.startsWith('--') && args[i - 1] !== '--examples' && args[i - 1] !== '--dump');
  if (!language || files.length === 0) throw new Error('usage: measure-patterns <lang> <text files...>');
  // Read from disk: the app's lazy imports of these files do not survive the tool's bundling.
  // Thai is written without spaces between words: it is read as the page reads it, by its word list.
  // Vietnamese words of several syllables are read as one, as on the page.
  if (language === 'vi') await loadVietnameseWords();
  if (language === 'th') await loadThaiWords(async (url) => new Response(readFileSync(`public/words/${url.split('/').pop()}`)));
  const patterns = parsePatterns(readFileSync(`src/phrases/patterns/patterns-${language}.txt`, 'utf8'));
  const index = JSON.parse(readFileSync('public/forms/tables.json', 'utf8')) as { languages: Record<string, { files: { path: string }[] }> };
  const tables = (index.languages[language]?.files ?? []).map((file) => parseFormTable(gunzipSync(readFileSync(`public/forms/${file.path}`)).toString('utf8')));
  let usual: ReadonlyMap<string, string> = new Map();
  try {
    usual = parseUsualForms(readFileSync(`src/forms/usual/${language}.txt`, 'utf8'));
  } catch {
    // No usual words for the language.
  }
  const table = tables.length ? tableInUse(joinTables(tables), language, usual) : null;
  // As the app reads a word (expression-here.ts): its dictionary forms, or the word itself when the tables have none.
  const formsOf = (word: string) => {
    const candidates = (table && lookUpForms(table, language, word)?.candidates) ?? [];
    return candidates.length > 0 ? candidates : [word];
  };
  const found = new Map<string, string[]>();
  let words = 0;
  const analysed = ['ja', 'ko', 'zh'].includes(language);
  for (const file of files) {
    // The analyser's tokens of each line, as the page has them: words with their dictionary form, and the gaps.
    let tokensOf: Token[][] = [];
    if (analysed) {
      process.env.BOOK_TEXT = file;
      tokensOf = await bookTokens(language);
    }
    const lines = readFileSync(file, 'utf8').split('\n');
    const kept = lines.filter((line) => line.trim());
    for (const line of analysed ? kept : lines) {
      const read: PatternWord[] = [];
      const offsets: number[] = [];
      if (analysed) {
        let gap = '';
        let offset = 0;
        for (const token of tokensOf[kept.indexOf(line)] ?? []) {
          if (!token.isWord) gap += token.text;
          else {
            offsets.push(offset);
            read.push({ printed: token.text, forms: [wordKey(token, language), ...formsOf(token.text.toLocaleLowerCase(language))], before: read.length === 0 ? '' : gap });
            gap = '';
          }
          offset += token.text.length;
        }
      } else if (language === 'th' || language === 'vi') {
        let gap = '';
        let offset = 0;
        for (const token of tokenize(line, language)) {
          if (!token.isWord) gap += token.text;
          else {
            offsets.push(offset);
            read.push({ printed: token.text, forms: [token.text], before: read.length === 0 ? '' : gap });
            gap = '';
          }
          offset += token.text.length;
        }
      }
      for (const match of analysed || language === 'th' || language === 'vi' ? [] : line.matchAll(/(\P{L}*)([\p{L}\p{M}'’-]+)/gu)) {
        // As the page splits a word: an elided article or pronoun is a word of its own ("d'arriver": d', arriver).
        elidedParts(match[2]!, language).forEach((printed, k) => {
          offsets.push(match.index! + match[1]!.length);
          read.push({ printed, forms: formsOf(printed.toLocaleLowerCase(language)), before: read.length === 0 ? '' : k === 0 ? match[1]! : '' });
        });
      }
      words += read.length;
      for (const at of patternsIn(read, patterns)) {
        const list = found.get(at.pattern.shown) ?? [];
        list.push(at.printed);
        found.set(at.pattern.shown, list);
        // The sentence the pattern's first word stands in, by where it stands: not the first that holds its letters.
        const starts = [0, ...[...line.matchAll(/(?<=[.!?…])\s+/gu)].map((stop) => stop.index! + stop[0].length)];
        const from = starts.filter((start) => start <= offsets[at.first]!).at(-1) ?? 0;
        const to = starts.find((start) => start > from) ?? line.length;
        const sentence = line.slice(from, to);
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

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
