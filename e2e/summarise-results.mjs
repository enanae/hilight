#!/usr/bin/env node
/**
 * One report from the results of several machines (run.mjs --results), as Markdown.
 *
 *   node e2e/summarise-results.mjs <folder> --machines=N [--rounds=N] [--update-times]
 *
 * <folder>        holds one .json file per machine
 * --machines=N    how many there should be: a machine that stopped before it wrote its results fails the report,
 *                 since its tests did not run
 * --rounds=N      how many times all the tests ran on the same code (1 when left out): tests that passed in one round and
 *                 failed in another are named apart
 * --update-times  also write how long each test file took into e2e/file-times.json, which divides the files evenly
 *
 * Exit codes: 0 every machine reported and no test failed, 1 otherwise.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const FILE_TIMES = new URL('./file-times.json', import.meta.url);
/** The first lines of a failure's message say what went wrong; the rest is in the machine's log. */
const MESSAGE_LINES = 6;
const FAILING = new Set(['FAIL', 'FIXED?']);
export const isFailure = ({ status }) => FAILING.has(status);

const minutes = (ms) => `${(ms / 60_000).toFixed(1)} min`;
const totalMs = (rows) => rows.reduce((sum, row) => sum + row.ms, 0);

const AGAIN = { true: 'Failed again when it was run once more.', false: 'Passed when it was run once more, so it gives different answers on the same code.' };

function failureText({ id, status, message, failedAgain }) {
  const reason = status === 'FIXED?' ? 'Marked as a known defect, but it passed. Remove the mark.' : message;
  const again = failedAgain === undefined ? [] : ['', AGAIN[failedAgain]];
  return [`**${id}**`, '```', ...reason.split('\n').slice(0, MESSAGE_LINES), '```', ...again].join('\n');
}

/** The tests that passed at one time and failed at another, each with how often it failed. */
export function changingTests(rows) {
  const times = new Map();
  for (const { id, status } of rows) {
    const seen = times.get(id) ?? { id, failed: 0, ran: 0 };
    seen.ran++;
    if (isFailure({ status })) seen.failed++;
    times.set(id, seen);
  }
  return [...times.values()].filter(({ failed, ran }) => failed > 0 && failed < ran);
}

/** The report on `machines` (one list of result rows per machine that reported), and whether everything passed. */
export function summarise(machines, expectedMachines) {
  const rows = machines.flat();
  const failures = rows.filter(isFailure);
  const missing = expectedMachines - machines.length;
  const ok = failures.length === 0 && missing === 0;
  const longest = Math.max(0, ...machines.map(totalMs));
  const parts = [
    `## Browser tests: ${ok ? 'all passed' : failures.length > 0 ? `${failures.length} failed` : 'not all ran'}`,
    `${rows.length} tests on ${machines.length} machines, ${minutes(totalMs(rows))} of tests, ${minutes(longest)} on the slowest machine.`,
  ];
  if (missing > 0) parts.push(`${missing} of ${expectedMachines} machines stopped before finishing, so their tests are not counted here.`);
  const changing = changingTests(rows);
  if (changing.length > 0) parts.push(['Different answers on the same code:', ...changing.map(({ id, failed, ran }) => `- ${id}: failed ${failed} of ${ran} times`)].join('\n'));
  return { ok, markdown: [...parts, ...failures.map(failureText)].join('\n\n') };
}

/** Seconds per test file, in the order of their names. */
export function secondsPerFile(rows) {
  const ms = new Map();
  for (const row of rows) ms.set(row.file, (ms.get(row.file) ?? 0) + row.ms);
  return Object.fromEntries([...ms].sort(([a], [b]) => (a < b ? -1 : 1)).map(([file, total]) => [file, Math.round(total / 100) / 10]));
}

/** The results in `folder`: one list of rows per machine that reported. */
export function readMachines(folder) {
  const files = readdirSync(folder, { recursive: true }).filter((name) => name.endsWith('.json'));
  return files.map((name) => JSON.parse(readFileSync(join(folder, name), 'utf8')));
}

function main() {
  const args = process.argv.slice(2);
  const folder = args.find((arg) => !arg.startsWith('--'));
  const count = (name, otherwise) => Number(args.find((arg) => arg.startsWith(`--${name}=`))?.split('=')[1] ?? otherwise);
  const expectedMachines = count('machines', 0) * count('rounds', 1);
  if (!folder || !expectedMachines) throw new Error('usage: summarise-results.mjs <folder> --machines=N [--rounds=N] [--update-times]');
  const machines = readMachines(folder);
  const { ok, markdown } = summarise(machines, expectedMachines);
  console.log(markdown);
  if (args.includes('--update-times')) writeFileSync(FILE_TIMES, `${JSON.stringify(secondsPerFile(machines.flat()), null, 1)}\n`);
  process.exitCode = ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
