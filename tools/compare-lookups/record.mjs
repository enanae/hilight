/**
 * Records Wiktionary's real answers for the hard words and for some words of each starter book, into
 * recorded.json.gz, so that the comparison reads real pages in every language. Needed only when words are added.
 *
 *   TOOL=compare-lookups/lookups npx rolldown -c tools/rolldown-tool.config.mjs
 *   node tools/compare-lookups/record.mjs [--book-words 25] [<language> ...]
 *
 * It looks the words up, fetches the pages that were asked for and not recorded yet, and looks them up again, until no
 * page is missing. Pages are fetched one at a time, as Wiktionary shows them (see e2e/lib/recorded-dictionary.mjs).
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { RecordedDictionary } from '../../e2e/lib/recorded-dictionary.mjs';

const HERE = 'tools/compare-lookups';
const RECORDED_BEFORE = 'tools/first-page-check/recorded/wiktionary.json.gz';
const BUNDLE = '/tmp/compare-lookups/lookups.mjs';
/** A page leads to its dictionary form's page, which may lead to another: more rounds than this would be a loop. */
const MAX_ROUNDS = 8;
const SAVE_EVERY = 100;

const { values, positionals } = parseArgs({ allowPositionals: true, options: { 'book-words': { type: 'string', default: '25' } } });
const languages = positionals.length > 0 ? positionals : readdirSync(`${HERE}/words`).map((file) => file.replace('.json', ''));
const work = mkdtempSync(join(tmpdir(), 'record-lookups-'));
const hardWords = JSON.parse(readFileSync(`${HERE}/hard-words.json`, 'utf8'));
const recordedBefore = JSON.parse(gunzipSync(readFileSync(RECORDED_BEFORE)).toString('utf8'));
const dictionary = new RecordedDictionary(`${HERE}/recorded.json.gz`, { fromRenderedPages: true });

/** The addresses the look-ups of these words ask Wiktionary for. */
function addressesAskedFor(language, wordsPath) {
  const path = join(work, `${language}-answers.json`);
  execFileSync('node', ['--import', `./${HERE}/browser-parts.mjs`, BUNDLE, language, wordsPath, path]);
  const outcomes = Object.values(JSON.parse(readFileSync(path, 'utf8'))).flatMap((situations) => Object.values(situations));
  return new Set(outcomes.flatMap(({ requests }) => requests).filter((url) => url.startsWith('https://en.wiktionary.org/')));
}

async function recordLanguage(language) {
  const { words } = JSON.parse(readFileSync(`${HERE}/words/${language}.json`, 'utf8'));
  const count = (hardWords[language]?.length ?? 0) + Number(values['book-words']);
  const wordsPath = join(work, `${language}-words.json`);
  writeFileSync(wordsPath, JSON.stringify({ words: words.slice(0, count), phrases: [] }));
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    const missing = [...addressesAskedFor(language, wordsPath)].filter((url) => !recordedBefore[url] && !dictionary.answers[url]);
    console.log(`${language}, round ${round}: ${missing.length} answers to fetch`);
    if (missing.length === 0) return;
    for (const [i, url] of missing.entries()) {
      await dictionary.answer(url);
      if (i % SAVE_EVERY === SAVE_EVERY - 1) dictionary.save();
    }
    dictionary.save();
  }
}

for (const language of languages) await recordLanguage(language);
if (dictionary.missing.size > 0) console.log(`Not answered: ${[...dictionary.missing].join('\n')}`);
