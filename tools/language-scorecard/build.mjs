#!/usr/bin/env node
/**
 * Puts the language scorecard together (story A1): one row per language, one cell per thing a reader meets, each a
 * measured number or a sentence saying why it can't be measured from the cloud. Writes scorecard.json into the run
 * folder; page.mjs draws the page from it.
 *
 *   node tools/language-scorecard/build.mjs <run folder>
 *
 * The run folder holds what the steps in README.md wrote: coverage.json, paradigms.txt, families.txt.
 * Hand-kept facts and judged numbers come from facts.json beside this file.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const run = process.argv[2];
if (!run) throw new Error('usage: build.mjs <run folder>');
const facts = JSON.parse(readFileSync(new URL('facts.json', import.meta.url), 'utf8')).languages;
const coverage = Object.fromEntries(JSON.parse(readFileSync(`${run}/coverage.json`, 'utf8')).map((r) => [r.language, r]));
const lines = (file) => readFileSync(`${run}/${file}`, 'utf8').split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l));
const paradigms = Object.fromEntries(lines('paradigms.txt').map((r) => [r.language, r]));
const families = Object.fromEntries(lines('families.txt').map((r) => [r.language, r]));
const pairs = (readFileSync('.env.production', 'utf8').match(/VITE_TRANSLATION_PAIRS=(.*)/u)?.[1] ?? '').split(',');

/** Languages whose words take no endings: a form table has nothing to show. */
const NO_ENDINGS = new Set(['zh', 'zh-TW', 'vi', 'th']);
const NEEDS_DIRECTION = new Set(['ar', 'ja', 'zh', 'zh-TW']);
const percent = (s) => (typeof s === 'string' ? Number(s.replace('%', '')) : s);
const NO_FIRST_PAGE = 'No starter book, so no first page to measure.';
const WIKTIONARY_REFUSES = 'Not judged yet: judging needs the definitions the app picks from live Wiktionary, which refuses the cloud. Story A2 records them on the Mac and reviews them (days 4 to 7).';

/** A cell: a value from 0 to 100 that colours it (null for none), the text shown, and a note under it. */
const cell = (value, text, note = '') => ({ value, text, note });
const na = (text) => ({ value: null, text: 'Not needed', note: text });
const unknown = (note) => ({ value: null, text: 'Not measured', note });

function rowFor(code) {
  const f = facts[code];
  const base = f.sameAs ?? code;
  const c = coverage[base];
  const p = paradigms[base];
  const fam = families[base];
  const first = (key, note) => (c ? cell(c[key], `${c[key]}%`, note) : unknown(NO_FIRST_PAGE));
  const slips = f.splitSlips ?? facts[base]?.splitSlips;
  const split = c && slips
    ? cell(Math.round((1000 * (c.words - slips.length)) / c.words) / 10, `${Math.round((1000 * (c.words - slips.length)) / c.words) / 10}%`,
        [slips.length ? `Slips: ${slips.join(', ')}.` : 'No slips among the words the dictionary lacks.', f.splitNote ?? facts[base]?.splitNote ?? ''].join(' ').trim())
    : unknown(f.splitNote ?? NO_FIRST_PAGE);
  const fitting = facts[base].fitting;
  const definition = c
    ? cell(c.defined, `${c.defined}% found`, fitting?.share
        ? `Fitting: ${fitting.share}% (${fitting.of}). ${fitting.note}`
        : `${fitting?.note ? `${fitting.note} ` : ''}${WIKTIONARY_REFUSES}`)
    : unknown(NO_FIRST_PAGE);
  if (c && fitting?.share) definition.value = fitting.share;
  const phrases = c
    ? cell(c.phrasesFound, `${c.phrasesFound}%`, `${Math.round((c.phrasesFound * c.phrases) / 100)} of ${c.phrases} first-page phrases have a dictionary entry. The rest can only show a translation (story A3).`)
    : unknown(NO_FIRST_PAGE);
  const forms = NO_ENDINGS.has(code) ? na('Words in this language take no endings.')
    : p ? cell(percent(p.cardsWithChoose), `${p.cardsWithChoose} Choose`, `Practice gets its Choose step on ${p.cardsWithChoose} of cards from the book's 150 most common words; ${p.wordsInTable} of the book's words are in the table (the rest are mostly small words with no endings).`)
    : base === 'ar' ? cell(0, 'No table', 'Arabic has no form table yet; the app only uses a list of forms to find the dictionary word.')
    : unknown(NO_FIRST_PAGE);
  const family = fam ? cell(percent(fam.tokens), fam.tokens, 'Of the starter book\'s words, open a word family.')
    : code === 'vi' || code === 'th' ? cell(0, 'None', 'No family file for this language yet.')
    : unknown(NO_FIRST_PAGE);
  const history = first('history', 'Of the first page\'s words, have a word history (their own or their dictionary form\'s).');
  const lang = base === 'zh-TW' ? 'zh' : base;
  const translation = lang === 'en'
    ? cell(100, 'Model hosted', 'English into Norwegian, for Norwegian readers learning English. Not checkable from the cloud (see the other rows).')
    : pairs.includes(`${lang}en`)
    ? cell(100, 'Model hosted', 'How good its sentences are cannot be checked from the cloud: the model files are on GitHub Pages, which the cloud cannot reach. tools/mac-morning/translation-check.sh does it on the Mac.')
    : cell(0, 'None', 'No model into English.');
  const starter = cell(f.starter.score, f.starter.score >= 100 ? 'Good' : f.starter.score === 0 ? 'None' : 'Weak', f.starter.text);
  const font = cell(100, f.font, '');
  const listen = unknown('Depends on the voices on the reader\'s device; the cloud browser has none. Checked in Ane\'s iPhone session in week 2.');
  const direction = NEEDS_DIRECTION.has(code) ? cell(100, 'Works', f.direction ?? facts[base].direction) : na('Written left to right in rows.');
  return { code, name: f.name, cells: { split, definition, phrases, forms, family, history, translation, starter, font, listen, direction } };
}

/** The columns a story can raise, the story it goes to, and the target it is measured against (the plan's measure where
 * it has one: 90% fitting definitions, every phrase with a translation or definition). */
const STORIES = {
  definition: { story: 'A2', target: 90 },
  phrases: { story: 'A3', target: 100 },
  split: { story: 'A4', target: 99 },
  starter: { story: 'A5', target: 100 },
  forms: { story: 'later', target: 85 },
  family: { story: 'later', target: 60 },
  history: { story: 'later', target: 85 },
};
const gap = (key, value) => (STORIES[key].target - value) / STORIES[key].target;

const rows = Object.keys(facts).map(rowFor);
for (const row of rows) {
  // The columns furthest below their target first. Where fewer than three are below it: a definition share that is
  // only "found", not judged for fit (story A2 judges it), then the lowest of forms, family and history by share.
  const judged = facts[row.code].fitting?.share || facts[facts[row.code].sameAs ?? '']?.fitting?.share;
  const measured = Object.entries(row.cells).filter(([key, c]) => key in STORIES && c.value !== null && (key !== 'definition' || judged));
  const below = measured.filter(([key, c]) => gap(key, c.value) > 0).sort((a, b) => gap(b[0], b[1].value) - gap(a[0], a[1].value));
  const unjudged = row.cells.definition.value !== null && !judged ? [['definition', { unjudged: true }]] : [];
  const lowest = measured.filter(([key, c]) => ['forms', 'family', 'history'].includes(key) && gap(key, c.value) <= 0).sort((a, b) => a[1].value - b[1].value);
  row.weakest = [...below, ...unjudged, ...lowest].slice(0, 3).map(([key, c]) => ({
    column: key,
    story: STORIES[key].story,
    why: c.unjudged ? 'not judged yet' : gap(key, c.value) > 0 ? 'below target' : 'lowest share left',
  }));
}
writeFileSync(`${run}/scorecard.json`, JSON.stringify({ built: new Date().toISOString().slice(0, 10), targets: STORIES, rows }, null, 1));
for (const r of rows) console.log(r.code.padEnd(6), Object.values(r.cells).map((c) => String(c.text).slice(0, 12).padEnd(13)).join(''), '| weakest:', r.weakest.map((w) => `${w.column} (${w.why})`).join(', '));
