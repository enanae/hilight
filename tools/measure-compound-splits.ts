/**
 * How often the app splits a Norwegian compound where Norsk ordbank does (its leddanalyse: landsvei = land + s + vei).
 * Each ranked compound the ordbank analyses is split as the word panel splits it (tableSplit, with the real tables in
 * public/forms/), and the two parts are compared with the ordbank's first part and head.
 *
 *   TOOL=measure-compound-splits npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/measure-compound-splits.mjs <leddanalyse.txt> <ranks.txt> [how many ranked words, default 100000] [--wrong]
 *
 * ranks.txt: one word a line, most common first (tools/wordfreq-ranks.py). --wrong lists the wrong splits, commonest
 * first.
 */
import { readFileSync } from 'node:fs';
import { gunzipSync, strFromU8 } from 'fflate';
import { joinTables, parseFormTable } from '../src/forms/table';
import { setFormTable, tableForm, tableHeadForm } from '../src/forms/registry';
import { tableSplit } from '../src/dictionary/compounds';
import type { FormsManifest } from '../src/forms/download';

const LANGUAGE = 'nb';
const [analysisFile, ranksFile, limitArg] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const listWrong = process.argv.includes('--wrong');
const limit = Number(limitArg ?? 100000);

const read = (path: string) => new Uint8Array(readFileSync(path));
const manifest = JSON.parse(strFromU8(read('public/forms/tables.json'))) as FormsManifest;
setFormTable(
  LANGUAGE,
  joinTables(manifest.languages[LANGUAGE]!.files.map((file) => parseFormTable(strFromU8(gunzipSync(read(`public/forms/${file.path}`)))))),
);

const rank = new Map<string, number>();
for (const [place, word] of readFileSync(ranksFile!, 'utf8').split('\n').slice(0, limit).entries()) if (!rank.has(word)) rank.set(word, place);

/** Each ranked compound once: its first part and head as the ordbank analyses it. */
const compounds = new Map<string, { first: string; linker: string; head: string }>();
for (const line of readFileSync(analysisFile!, 'utf8').split('\n').slice(1)) {
  const [, , word, analysis, first, , linker, head] = line.split('\t');
  if (!word || !first || !head || analysis === 'simplex' || word.includes('-') || !rank.has(word)) continue;
  if (!compounds.has(word)) compounds.set(word, { first: first.replace(/-/gu, ''), linker: linker ?? '', head: head.replace(/-/gu, '') });
}

/**
 * Whether the app's split is the ordbank's, the parts as dictionary words: the first part as the ordbank writes it,
 * with its linking letter (barne + hage) or as the table reads it; the head as written or as the table reads it
 * (selv + si for selvsagt).
 */
function sameSplit(got: { first: string; head: string }, want: { first: string; linker: string; head: string }): boolean {
  const firsts = [want.first, want.first + want.linker, tableForm(LANGUAGE, want.first), tableForm(LANGUAGE, want.first + want.linker)];
  const heads = [want.head, tableForm(LANGUAGE, want.head), tableHeadForm(LANGUAGE, want.head)];
  return firsts.includes(got.first) && heads.includes(got.head);
}

let right = 0;
let none = 0;
const wrong: { word: string; got: string; want: string }[] = [];
for (const [word, want] of compounds) {
  const got = tableSplit(LANGUAGE, word, (part) => tableForm(LANGUAGE, part, true), (part) => tableHeadForm(LANGUAGE, part));
  if (!got) none++;
  else if (sameSplit(got, want)) right++;
  else wrong.push({ word, got: `${got.first}+${got.head}`, want: `${want.first}+${want.head}` });
}
const share = (n: number) => `${((100 * n) / compounds.size).toFixed(1)}%`;
console.log(`${compounds.size} ranked compounds: right ${share(right)}, wrong ${share(wrong.length)}, not split ${share(none)}`);
if (listWrong) for (const w of wrong.sort((a, b) => rank.get(a.word)! - rank.get(b.word)!)) console.log(`${w.word}\t${w.got}\t(ordbank ${w.want})`);
