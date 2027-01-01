#!/usr/bin/env node
/**
 * Looks for keys that strain the hands less over the most used sequences in the app, and measures the suggested sets.
 * It changes nothing in the app. The guide is docs/keyboard-simulation.md.
 *
 *   node tools/better-keys.mjs                      what the suggested sets gain (about a minute)
 *   node tools/better-keys.mjs --report=page.html   the same as a page with pictures
 *   node tools/better-keys.mjs --search             search again for the easiest keys (about ten minutes)
 */
import { writeFileSync } from 'node:fs';
import { betterKeysPage } from './keyboard/better-keys-report.mjs';
import { insteadOf, scorer, search, whatIsGained } from './keyboard/better-keys.mjs';
import { SETS } from './keyboard/suggested-sets.mjs';
import { optionsFrom } from './strain/command-line.mjs';
import { randomFrom } from './strain/doubt.mjs';
import { printTable } from './strain/table.mjs';

/** The letters of seldom used actions stay (F, W, S, V, Z, M). K marks a chapter as known and H leaves the book when no word is open. */
const FREE_LETTERS = [...'ABCDEGIJLNOPQRTUXY'];
const ACTIONS = ['forward', 'back', 'learningAndOn', 'knownAndOn', 'translate', 'listen', 'ignore'];
const STARTS = 8;

function searchAgain() {
  const score = scorer(SETS[0]);
  const found = Array.from({ length: STARTS }, (_, seed) => search({ actions: ACTIONS, letters: FREE_LETTERS, build: insteadOf, score, random: randomFrom(seed + 1) }));
  found.sort((a, b) => a.strain - b.strain);
  printTable(['Strain', ...ACTIONS], found.map((f) => [String(Math.round(100 * f.strain)), ...ACTIONS.map((a) => f.letters[a])]));
}

function printGains(rows) {
  printTable(['Reader', ...SETS.map((s) => s.id)], rows.map((r) => [r.name, ...r.cells.map((c, i) => (i ? `${c.strain} (easier in ${c.easier})` : String(c.strain)))]), 1);
}

const { options } = optionsFrom(process.argv.slice(2));
if (options.search) searchAgain();
else {
  const [rows, smallKeyboard] = [whatIsGained(SETS), whatIsGained(SETS, { keyboard: 'small' })];
  printGains(rows);
  console.log('\nOn a small keyboard without arrow keys');
  printGains(smallKeyboard);
  if (options.report) writeFileSync(options.report, betterKeysPage({ sets: SETS, rows, smallKeyboard }));
}
