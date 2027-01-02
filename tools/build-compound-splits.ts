/**
 * Builds public/forms/compounds.nb.txt.gz: where Norsk ordbank splits a compound (its leddanalyse.txt: landsvei is
 * land + s + vei) and the app's own guess (tableSplit, with the real tables in public/forms/) splits it elsewhere or
 * not at all (land + svei). Only those words are kept: for every other compound the ordbank knows, the guess already
 * gives its split, so the file stays small. Rebuild it after a change to the guess or the tables.
 *
 *   TOOL=build-compound-splits npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/build-compound-splits.mjs <leddanalyse.txt>
 *
 * The file (see src/forms/compound-list.ts): a header line, then one compound a line, in letter order:
 * "landsvei 4s" (first part 4 letters, then the linking letter s, then the head), "utroskap 1p" (the first part is
 * a prefix, u-), "heldigvis 6x" (the head is a suffix, -vis).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';
import { joinTables, parseFormTable } from '../src/forms/table';
import { setFormTable, tableForm, tableHeadForm } from '../src/forms/registry';
import { tableSplit } from '../src/dictionary/compounds';
import { COMPOUND_LIST_HEADER } from '../src/forms/compound-list';
import type { FormsManifest } from '../src/forms/download';

const LANGUAGE = 'nb';
const OUT = `public/forms/compounds.${LANGUAGE}.txt.gz`;
const [analysisFile] = process.argv.slice(2);

const read = (path: string) => new Uint8Array(readFileSync(path));
const manifest = JSON.parse(strFromU8(read('public/forms/tables.json'))) as FormsManifest;
setFormTable(
  LANGUAGE,
  joinTables(manifest.languages[LANGUAGE]!.files.map((file) => parseFormTable(strFromU8(gunzipSync(read(`public/forms/${file.path}`)))))),
);

interface Analysis {
  first: string;
  linker: string;
  head: string;
  prefix: boolean;
  suffix: boolean;
}

/** The ordbank's first analysis of each compound written as one word of letters, whose parts spell the word. */
const analyses = new Map<string, Analysis>();
for (const line of readFileSync(analysisFile!, 'utf8').split('\n').slice(1)) {
  const [, , word, analysis, first, , linker = '', head] = line.split('\t');
  if (!word || !first || !head || analysis === 'simplex' || analyses.has(word) || !/^\p{Ll}+$/u.test(word)) continue;
  const plainFirst = first.replace(/-/gu, '');
  const plainHead = head.replace(/-/gu, '');
  if (plainFirst + linker + plainHead !== word || plainFirst.length === 0 || plainHead.length === 0) continue;
  analyses.set(word, { first: plainFirst, linker, head: plainHead, prefix: first.endsWith('-'), suffix: head.startsWith('-') });
}

/** Whether the guess is the ordbank's split, the parts compared as dictionary words (barne + hage is barn + e + hage). */
function sameSplit(got: { first: string; head: string }, want: Analysis): boolean {
  const firsts = [want.first, want.first + want.linker].flatMap((part) => [part, tableForm(LANGUAGE, part, true)]);
  const heads = [want.head, tableForm(LANGUAGE, want.head, true), tableHeadForm(LANGUAGE, want.head)];
  return firsts.includes(got.first) && heads.includes(got.head);
}

const lines: string[] = [];
let guessed = 0;
for (const word of [...analyses.keys()].sort()) {
  const want = analyses.get(word)!;
  const got = tableSplit(LANGUAGE, word, (part) => tableForm(LANGUAGE, part, true), (part) => tableHeadForm(LANGUAGE, part));
  if (got && sameSplit(got, want)) {
    guessed++;
    continue;
  }
  lines.push(`${word} ${want.first.length}${want.linker}${want.prefix ? 'p' : ''}${want.suffix ? 'x' : ''}`);
}
const text = [COMPOUND_LIST_HEADER, ...lines].join('\n') + '\n';
const bytes = gzipSync(strToU8(text), { level: 9, mtime: 0 });
writeFileSync(OUT, bytes);
console.log(`${analyses.size} compounds: the guess splits ${guessed} as the ordbank does; ${lines.length} written to ${OUT} (${bytes.length} bytes)`);
