#!/usr/bin/env node
/**
 * Mac task 1 (9 Dec 2026): save Wiktionary pages as word-history test pages for the languages that have none yet
 * (French, Arabic, Chinese, Russian, Finnish). The cloud can't: Wiktionary's api.php answers it 429.
 *
 *   node tools/mac-morning/save-history-pages.mjs
 *
 * Writes tests/fixtures/word-history/<lang>-<word>.json in the shape the tests read (tests/word-history.test.ts):
 * the MediaWiki "parse" answer for the word's language section, with <style> elements taken out. One request every
 * 1.5 s, waiting longer after a 429. About 2 minutes. Prints one line per page; exits non-zero if any page failed.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const WORDS = [
  ['fr', 'French', 'maison'], // Latin mansio: one clear line of steps
  ['fr', 'French', 'aller'], // several sources, "suppletive"
  ['ar', 'Arabic', 'كتاب'], // root box and pattern
  ['zh', 'Chinese', '電話'], // a borrowing from Japanese
  ['zh', 'Chinese', '学校'], // simplified spelling: a "see" page
  ['ru', 'Russian', 'дедушка'], // diminutive of a native word
  ['ru', 'Russian', 'говорить'],
  ['fi', 'Finnish', 'metsä'], // a Finnic word with cognates
  ['fi', 'Finnish', 'kirja'], // a borrowing (from Russian)
];
const API = 'https://en.wiktionary.org/w/api.php';
const HEADERS = { 'User-Agent': 'hilight-tests/1.0 (word-history fixtures)' };
const OUT = join(process.cwd(), 'tests/fixtures/word-history');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(params) {
  const url = `${API}?${new URLSearchParams({ ...params, format: 'json', origin: '*' })}`;
  for (let attempt = 0; attempt < 6; attempt++) {
    await sleep(1500 + attempt * attempt * 5000);
    const res = await fetch(url, { headers: HEADERS });
    if (res.status === 429) continue;
    if (!res.ok) throw new Error(`${res.status} for ${url}`);
    return res.json();
  }
  throw new Error(`still 429 after 6 tries: ${url}`);
}

mkdirSync(OUT, { recursive: true });
let failed = 0;
for (const [lang, language, word] of WORDS) {
  try {
    const { parse } = await getJson({ action: 'parse', page: word, prop: 'sections', redirects: '1' });
    const section = parse.sections.find((s) => s.line === language && s.toclevel === 1);
    if (!section) throw new Error(`no ${language} section`);
    const answer = await getJson({ action: 'parse', page: word, section: section.index, prop: 'text', redirects: '1' });
    answer.parse.text['*'] = answer.parse.text['*'].replace(/<style[^>]*>[\s\S]*?<\/style>/gu, '');
    const file = join(OUT, `${lang}-${word}.json`);
    writeFileSync(file, JSON.stringify(answer));
    console.log(`saved ${file} (${Math.round(JSON.stringify(answer).length / 1024)} KB)`);
  } catch (error) {
    failed++;
    console.log(`FAILED ${lang} ${word}: ${error.message}`);
  }
}
process.exit(failed > 0 ? 1 : 0);
