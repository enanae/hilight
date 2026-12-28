/**
 * What is kept in the folder of a walkthrough, and how it is read again:
 * plan.json, <role>-<n>/answers.jsonl (desk.mjs), <role>-<n>/device-<n>/ (e2e/simulated-reader.mjs) and groups.json.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PRESSES = new Set(['tap', 'click', 'rightclick', 'hold', 'holdslide', 'choosefile']);

const readLines = (file) => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)) : []);
const inOrder = (names) => names.toSorted((one, other) => one.localeCompare(other, 'en', { numeric: true }));
const foldersNamed = (folder, start) => inOrder(readdirSync(folder).filter((name) => name.startsWith(`${start}-`)));

/** Everyone of one role, with what they handed in. */
export function agentsOf(record, role) {
  return foldersNamed(record, role).map((name) => ({ name, entries: readLines(join(record, name, 'answers.jsonl')) }));
}

export const answersOf = ({ entries }) => Object.fromEntries(entries.filter(({ kind }) => kind === 'answer').map((entry) => [entry.card, entry]));

/** What the tool notes on the device. The agent can note its own tasks there too. */
const CARD = /^(briefing|task-\d+|exploring|heuristic-.+|ending)$/;
const TAKEN_BACK = /^withdrawn\b/i;

/** Every finding by its key, "evaluator-2/5": as it was last written, and without those taken back. */
export function findingsOf(evaluators) {
  const written = evaluators.flatMap(({ name, entries }) => entries.filter(({ kind }) => kind === 'finding').map((finding) => [`${name}/${finding.number}`, finding]));
  return new Map([...new Map(written)].filter(([, { saw }]) => !TAKEN_BACK.test(saw)));
}

/** How many presses the evaluator made in the tasks, and at how many steps they wrote down first what they expected. */
export function pressesInTasks(record, { name, entries }) {
  let card = '';
  let presses = 0;
  for (const device of foldersNamed(join(record, name), 'device')) {
    for (const { action, note } of readLines(join(record, name, device, 'actions.jsonl'))) {
      if (action === 'task') card = CARD.test(note) ? note : card;
      else if (PRESSES.has(action) && card.startsWith('task-')) presses++;
    }
  }
  return { presses, steps: entries.filter(({ kind }) => kind === 'before').length };
}

// ─── Groups: findings that are the same thing ─────────────────────────────

const groupsFile = (record) => join(record, 'groups.json');

/** A file to edit by hand, with every finding by itself. An earlier one is kept. */
export function startGroups(record, findings) {
  if (existsSync(groupsFile(record))) return;
  const groups = [...findings].map(([key, { where }]) => ({ title: where, findings: [key], decided: '', leftOut: '' }));
  writeFileSync(groupsFile(record), `${JSON.stringify(groups, null, 1)}\n`);
}

/** Nothing may get lost or be counted twice when findings are put together. */
export function faultsInGroups(groups, findings) {
  const grouped = groups.flatMap((group) => group.findings);
  return [
    ...[...findings.keys()].filter((key) => !grouped.includes(key)).map((key) => `${key} is in no group`),
    ...grouped.filter((key, i) => grouped.indexOf(key) !== i).map((key) => `${key} is in two groups`),
    ...grouped.filter((key) => !findings.has(key)).map((key) => `there is no ${key}`),
  ];
}

/** Each group with the finding that speaks for it (the first one named) and a key to file its answers under. */
export function readGroups(record, findings) {
  const groups = JSON.parse(readFileSync(groupsFile(record), 'utf8'));
  const faults = faultsInGroups(groups, findings);
  if (faults.length) throw new Error(`groups.json: ${faults.join('; ')}`);
  return groups.map((group) => ({ ...group, key: group.findings[0].replace('/', '-'), finding: findings.get(group.findings[0]) }));
}

/** `leftOut` says why a group is not taken further, such as a choice that stands. The report names it all the same. */
export const isTakenFurther = ({ leftOut }) => !leftOut;

/** What the checker saw, and whether it was the same, by the group's key. */
export function checksOf(record) {
  const answers = Object.assign({}, ...agentsOf(record, 'checker').map(answersOf));
  const repeated = Object.entries(answers).filter(([card]) => card.startsWith('repeat-'));
  return Object.fromEntries(repeated.map(([card, { saw, pictures }]) => {
    const key = card.slice('repeat-'.length);
    const { same, why } = answers[`compare-${key}`] ?? {};
    return [key, { saw, pictures, same, why }];
  }));
}

export const wasSeenAgain = (check) => check?.same === 'yes' || check?.same === 'partly';
