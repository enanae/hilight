#!/usr/bin/env node
/**
 * Runs the whole language scorecard (story A1) into tools/language-scorecard/runs/<today>/ and draws its page.
 * About 10 minutes from the cloud; needs the Korean model (npm run kiwi-model) and the browser the e2e tests use.
 *
 *   node tools/language-scorecard/run.mjs [--digests <folder>] [--page <out.html>]
 *
 * --digests: where the shrunk Wiktionary exports are kept (default /tmp/scorecard-digests). Missing ones are fetched
 * from kaikki.org and shrunk by kaikki-digest.mjs: about 19 GB streamed, 5 minutes, 200 MB kept.
 */
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const today = new Date().toLocaleDateString('sv-SE');
const runDir = `tools/language-scorecard/runs/${today}`;
const digests = opt('--digests', '/tmp/scorecard-digests');
const page = opt('--page', `${runDir}/index.html`);
const STARTERS = 'ar da de en es fi fr hi it ja ko nb nl pl pt ru sv tr vi zh'.split(' ');
const FORM_TABLES = 'da de en es fi fr hi it ja ko nb nl pl pt ru sv tr'.split(' ');
const FAMILIES = 'ar da de en es fi fr hi it ja ko nb nl pl pt ru sv tr zh'.split(' ');
const KAIKKI = { ar: 'Arabic', da: 'Danish', de: 'German', en: 'English', es: 'Spanish', fi: 'Finnish', fr: 'French', hi: 'Hindi', it: 'Italian', ja: 'Japanese', ko: 'Korean', nb: 'Norwegian Bokmål', nn: 'Norwegian Nynorsk', nl: 'Dutch', pl: 'Polish', pt: 'Portuguese', ru: 'Russian', sv: 'Swedish', th: 'Thai', tr: 'Turkish', vi: 'Vietnamese', zh: 'Chinese' };
const sh = (command, env = {}) => execSync(command, { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, ...env }, maxBuffer: 1 << 28 }).toString();
const step = (text) => console.error(`\n== ${text}`);

mkdirSync(`${runDir}/first-page`, { recursive: true });
mkdirSync(digests, { recursive: true });

step('First pages as the app shows them (spans only, no dictionary)');
sh('node e2e/run.mjs --files=first-page.e2e.mjs', {
  FIRST_PAGE_LANGS: STARTERS.join(','), FIRST_PAGE_SPANS_ONLY: '1', FIRST_PAGE_OUT: `${runDir}/first-page`,
  FIRST_PAGE_CACHE: 'tools/first-page-check/recorded/wiktionary.json.gz',
});

step('Wiktionary exports, shrunk');
for (const [code, name] of Object.entries(KAIKKI)) {
  const file = `${digests}/${code}.digest.gz`;
  if (existsSync(file)) continue;
  const url = `https://kaikki.org/dictionary/${encodeURIComponent(name)}/kaikki.org-dictionary-${name.replace(/ /gu, '')}.jsonl`;
  sh(`curl -s --retry 3 '${url}' | node tools/language-scorecard/kaikki-digest.mjs | gzip > '${file}.part' && mv '${file}.part' '${file}'`);
  console.error(`  ${code}`);
}

step('Measuring');
for (const tool of ['language-scorecard/coverage', 'measure-paradigms', 'measure-families', 'measure-splits']) {
  execFileSync('npx', ['rolldown', '-c', 'tools/rolldown-tool.config.mjs'], { env: { ...process.env, TOOL: tool }, stdio: 'ignore' });
}
writeFileSync(`${runDir}/coverage.json`, sh(`node --max-old-space-size=12000 /tmp/language-scorecard/coverage.mjs ${runDir}/first-page ${digests} ${STARTERS.join(' ')}`));
const jsonLines = (out) => out.split('\n').filter((l) => l.startsWith('{')).join('\n') + '\n';
writeFileSync(`${runDir}/paradigms.txt`, jsonLines(sh(`node /tmp/measure-paradigms.mjs ${FORM_TABLES.join(' ')}`)));
writeFileSync(`${runDir}/families.txt`, jsonLines(sh(`node /tmp/measure-families.mjs ${FAMILIES.join(' ')}`)));
writeFileSync(`${runDir}/splits.txt`, sh('node /tmp/measure-splits.mjs zh ja --examples 8'));

step('Scorecard and page');
sh(`node tools/language-scorecard/build.mjs ${runDir}`);
sh(`node tools/language-scorecard/page.mjs ${runDir} ${page}`);
console.error(`\nDone: ${runDir}/scorecard.json and ${page}. Update facts.json first if a story changed a judged number.`);
