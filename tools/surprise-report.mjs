#!/usr/bin/env node
/**
 * The surprise probe's report (six-week plan, Lane C): reads phone.json and laptop.json, as
 * e2e/surprise-probe.e2e.mjs writes them, and writes report.md beside them: one table per size with each task's
 * counts against their targets, then what lies behind every count that missed its target.
 *
 *   node tools/surprise-report.mjs [folder]     default e2e/.artifacts/surprise
 *
 * Also used by the nightly run (tools/nightly.mjs), which keeps the folder with its own report.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TARGETS } from '../e2e/lib/surprise.mjs';

/** The columns: a count, its name for people, and its target. */
const COLUMNS = [
  ['movedPx', 'Moved under the finger (px)', TARGETS.movedPx],
  ['placeLost', 'Place lost (lines)', TARGETS.placeLost],
  ['pauseMs', 'Pause (ms)', TARGETS.pauseMs],
  ['jump', 'Jumps', TARGETS.jump],
  ['unasked', "Changes you didn't make", TARGETS.unasked],
  ['covering', 'Messages covering the next press', TARGETS.covering],
  ['deadEnd', 'Dead ends', TARGETS.deadEnd],
];

/** Whether a count misses its target (the pause target is "under 100 ms"). */
const misses = (key, value, target) => (key === 'pauseMs' ? value >= target : value > target);

export function surpriseReport(folder) {
  const sizes = ['phone', 'laptop'].filter((size) => existsSync(join(folder, `${size}.json`)));
  const lines = ['# Surprise probe', '', 'Targets: moved at most 1 px, place lost 0 lines, pause under 100 ms (phone slowed 4×), 0 jumps, 0 changes you did not make, 0 messages covering the next press, 0 dead ends.', ''];
  const summary = {};
  for (const size of sizes) {
    const tasks = JSON.parse(readFileSync(join(folder, `${size}.json`), 'utf8'));
    summary[size] = Object.fromEntries(COLUMNS.map(([key]) => [key, tasks.filter((t) => misses(key, t.counts[key], TARGETS[key])).length]));
    summary[size].tasks = tasks.length;
    summary[size].broken = tasks.filter((t) => t.error).length;
    lines.push(`## ${size === 'phone' ? 'Phone (375 × 812, processor slowed 4×, motion on)' : 'Laptop (1440 × 900, motion on)'}`, '');
    lines.push(`| Task | ${COLUMNS.map(([, name]) => name).join(' | ')} | Messages |`, `|---|${COLUMNS.map(() => '---:').join('|')}|---:|`);
    for (const t of tasks) {
      const cells = COLUMNS.map(([key, , target]) => (misses(key, t.counts[key], target) ? `**${t.counts[key]}**` : String(t.counts[key])));
      lines.push(`| ${t.name}${t.error ? ' (could not finish)' : ''} | ${cells.join(' | ')} | ${t.counts.messages} |`);
    }
    lines.push('', `Tasks missing a target: ${COLUMNS.map(([key, name]) => `${name.toLowerCase()} ${summary[size][key]}`).join(', ')}. Tasks that could not finish: ${summary[size].broken} of ${tasks.length}.`, '');
    lines.push('### Behind the counts', '');
    for (const t of tasks) {
      const found = [
        ...t.moved.map((m) => `moved: ${m.label} ${m.dx}, ${m.dy} px ${m.when}${m.stillUnder ? ' (the finger is still on it)' : ''}`),
        ...t.placeLost.map((p) => `place lost: ${p.event}, ${p.lines === null ? p.note : `${p.lines} lines (${p.px} px)`}`),
        ...t.pause.filter((p) => p.ms >= TARGETS.pauseMs).map((p) => `pause: ${p.label} ${p.ms} ms`),
        ...t.jump.map((j) => `jump: ${j.label} ${j.px !== undefined ? `${j.px} px` : `layout shift ${j.layoutShift}`}`),
        ...t.unasked.map((u) => `change you didn't make: ${u}`),
        ...t.covering.map((c) => `covering: ${c}`),
        ...t.deadEnd.map((d) => `dead end: ${d.where}${d.wait ? `, ${d.wait}` : ''}`),
        ...t.messages.map((m) => `message: "${m}"`),
        ...t.notes.map((n) => `note: ${n}`),
        ...(t.error ? [`could not finish: ${t.error}`] : []),
      ];
      if (found.length > 0) lines.push(`- **${t.name}**`, ...found.map((f) => `  - ${f}`));
    }
    lines.push('');
  }
  writeFileSync(join(folder, 'report.md'), `${lines.join('\n')}\n`);
  writeFileSync(join(folder, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
  return summary;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const folder = resolve(process.argv[2] ?? join(fileURLToPath(new URL('..', import.meta.url)), 'e2e', '.artifacts', 'surprise'));
  console.log(JSON.stringify(surpriseReport(folder), null, 2));
  console.log(`Report: ${join(folder, 'report.md')}`);
}
