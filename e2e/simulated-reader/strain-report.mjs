#!/usr/bin/env node
/**
 * What a walk asked of the reader's thumb, fingers and eyes. Printed by itself when a walk ends, and again with:
 *
 *   node e2e/simulated-reader/strain-report.mjs <record>              each task of one walk
 *   node e2e/simulated-reader/strain-report.mjs <record> <record>     the same tasks in two walks, the first as 100
 */
import { pathToFileURL } from 'node:url';
import { printTable } from '../../tools/strain/table.mjs';
import { beside, strainOfRecord } from './strain.mjs';

const KINDS = [
  { kind: 'thumb', name: 'Thumb', unit: 'easy presses' },
  { kind: 'keys', name: 'Fingers on the keys', unit: 'easy presses' },
  { kind: 'eyes', name: 'Eyes', unit: 'seconds' },
];
const HARDEST = 5;

const taskName = ({ version, task, note }) => `${version > 1 ? `version ${version}, ` : ''}${task}${note ? ` ${note}` : ''}`.slice(0, 50);
const amount = (result) => (result ? result.total.toFixed(1) : '-');

function printHardest(tasks, { kind, name, unit }) {
  const all = tasks.flatMap((task) => (task[kind]?.each ?? []).map((one) => ({ ...one, task: task.task })));
  if (all.length === 0) return;
  console.log(`\n${name}, the hardest single ones (${unit})`);
  for (const one of all.sort((a, b) => b.cost - a.cost).slice(0, HARDEST)) console.log(`  ${one.cost.toFixed(1)}  ${one.name || 'a place without a name'} (task ${one.task}${one.isNew ? ', looked for the first time' : ''})`);
}

export function printStrain(record) {
  const tasks = strainOfRecord(record);
  if (tasks.length === 0) return;
  printTable(['Task', 'Presses', ...KINDS.map((k) => k.name), 'Out of reach'], tasks.map((t) => [taskName(t), t.presses, ...KINDS.map((k) => amount(t[k.kind])), t.thumb?.outOfReach.length ?? '-']), 1);
  for (const kind of KINDS) printHardest(tasks, kind);
  console.log('\nThumb and keys count in easy presses, eyes in seconds spent looking for the pressed buttons. "-": not measured on this device. Estimates, never checked against real people.');
}

function printBesideEachOther(one, other) {
  const [first, second] = [one, other].map(strainOfRecord);
  const cell = (a, b) => {
    if (!a || !b) return '-';
    const { size, verdict } = beside(a, b);
    return `${size} ${verdict}`;
  };
  const pairs = first.map((task) => [task, second.find((t) => t.task === task.task)]).filter(([, same]) => same);
  printTable(['Task', 'Presses', ...KINDS.map((k) => k.name)], pairs.map(([a, b]) => [taskName(a), `${a.presses} and ${b.presses}`, ...KINDS.map(({ kind }) => cell(a[kind], b[kind]))]), 1);
  console.log('\nThe second walk, with the first as 100. "easier" and "harder" only when it is so in 95 of 100 tries with every number moved.');
  console.log('Two readers never press the same things, so read what they did before you put a difference down to the design.');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [one, other] = process.argv.slice(2);
  if (!one) throw new Error('name the folder of a record');
  if (other) printBesideEachOther(one, other);
  else printStrain(one);
}
