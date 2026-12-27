#!/usr/bin/env node
/**
 * Takes the measurements of the code health plan and adds them as a row to a table (docs/code-measures.md).
 *
 *   node tools/code-measures/measure.mjs                  print the measurements
 *   node tools/code-measures/measure.mjs --table=<file>   also add them to the table in <file>, which is made if needed
 *
 * The code is measured as it lies here. The test runs are those of the last seven days on dev. release.yml runs this
 * with each version. On GitHub it needs GITHUB_TOKEN; anywhere else it asks through the "gh" command.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { requestOf } from '../dev-gate.mjs';
import { measureCode } from './code.mjs';
import { measureTestRuns } from './test-runs.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const DAYS = 7;
const DAY = 24 * 60 * 60_000;

const COLUMNS = ['Version', 'Date', 'Full browser test runs that passed', 'Longest time a test kept failing', 'Usual time from a merge to the full result', 'Functions over 300 lines', 'Longest function', 'Files lying loose in src/app', 'Files that ask which language it is'];
/** The first rows of the table: where the plan started, and its goals (docs/code-measures.md). */
const PLAN = [
  ['When the plan began', '25 December 2026', '10 of 44', 'At least 10 hours', '72 minutes', '4', '999 lines', '239', '117'],
  ['Goal', '29 January 2027', '9 in 10', '3 hours', '47 minutes', '4', '999 lines', '239', '117'],
  ['Goal', '26 February 2027', '19 in 20', '2 hours', '25 minutes', '3', 'Under 600 lines', '239', '50'],
  ['Goal', '24 March 2027', '19 in 20', '2 hours', '25 minutes', '0', 'Under 300 lines', 'Under 60', '15'],
];

const duration = (minutes) => (minutes < 120 ? `${Math.round(minutes)} minutes` : `${(minutes / 60).toFixed(1)} hours`);
const line = (cells) => `| ${cells.join(' | ')} |`;

/** One row of the table. */
export function rowOf({ version, date, code, tests }) {
  return [
    version,
    date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
    `${tests.passed} of ${tests.finished}`,
    tests.longestFailure ? `${duration(tests.longestFailure.minutes)} (${tests.longestFailure.test})` : 'No test kept failing',
    tests.minutesToResult === null ? 'No full result' : duration(tests.minutesToResult),
    String(code.longFunctions),
    `${code.longestFunction.lines} lines (${code.longestFunction.name})`,
    String(code.looseFiles),
    String(code.languageFiles),
  ];
}

const NEW_TABLE = ['# Measurements of the code, taken with each version', '', 'What each column means: `docs/code-measures.md`.', '', line(COLUMNS), line(COLUMNS.map(() => '---')), ...PLAN.map(line), ''].join('\n');

/** `table` with `row` at the end. A version measured before gets its new numbers instead of a second row. */
export function withRow(table, row) {
  const others = (table || NEW_TABLE).trimEnd().split('\n').filter((text) => !text.startsWith(`| ${row[0]} |`));
  return `${[...others, line(row)].join('\n')}\n`;
}

async function main(args) {
  const now = new Date();
  const since = new Date(now - DAYS * DAY).toISOString().replace(/\.\d+Z$/u, 'Z');
  const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  const row = rowOf({ version, date: now, code: measureCode(ROOT), tests: await measureTestRuns(requestOf(process.env), since, now.toISOString()) });
  for (const [i, column] of COLUMNS.entries()) console.log(`${column}: ${row[i]}`);
  const table = args.find((arg) => arg.startsWith('--table='))?.slice('--table='.length);
  if (table) writeFileSync(table, withRow(existsSync(table) ? readFileSync(table, 'utf8') : '', row));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
