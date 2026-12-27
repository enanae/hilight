#!/usr/bin/env node
/**
 * Compares ways of working with the keyboard by how much they strain the fingers, over fifty words of reading, and
 * shows which keys each country's layout lacks. The guide is docs/keyboard-simulation.md.
 *
 *   node tools/keyboard-simulation.mjs                                the word panel's keys of today
 *   node tools/keyboard-simulation.mjs my-keys.mjs                    your designs against them (the file exports DESIGNS)
 *   node tools/keyboard-simulation.mjs my-keys.mjs --against=a1       against another design in the file
 *   ... --way=two --keyboard=tablet --layout=no --hand=small          for another reader
 *   ... --layouts                                                     what every key takes in every layout
 *   ... --doubt                                                       how sure the comparison is (about 20 seconds)
 *   ... --report=page.html                                            the same as a page with pictures
 *   ... --json=results.json                                           the same for another program
 */
import { writeFileSync } from 'node:fs';
import { compare, forEachReader, pressesByLayout, whatMattersMost } from './keyboard/compare.mjs';
import { KEYBOARDS } from './keyboard/keyboards.mjs';
import { HANDS, USUAL_READER, WAYS } from './keyboard/readers.mjs';
import { reportPage } from './keyboard/report.mjs';
import { faultsInDesign } from './keyboard/simulate.mjs';
import { LAYOUTS } from './keyboard/strokes.mjs';
import { DESIGNS as TODAY } from './keyboard/word-panel.mjs';
import { designsIn, optionsFrom, stopAtFaults, withReferenceFirst } from './strain/command-line.mjs';
import { printTable } from './strain/table.mjs';
import { JOBS } from './thumb/session.mjs';

const CHOICES = { way: WAYS, keyboard: KEYBOARDS, layout: LAYOUTS, hand: HANDS };

/** The reader the options ask for. */
function readerFrom(options) {
  const reader = Object.fromEntries(Object.keys(CHOICES).map((what) => [what, options[what] ?? USUAL_READER[what]]));
  for (const [what, choices] of Object.entries(CHOICES)) if (!(reader[what] in choices)) throw new Error(`--${what} can be: ${Object.keys(choices).join(', ')}`);
  return reader;
}

const inWords = ({ way, keyboard, layout, hand }) => `${WAYS[way].name}, ${hand} hand, ${KEYBOARDS[keyboard].name}, ${LAYOUTS[layout].name} layout`;
const jobNames = (jobs) => jobs.map((job) => JOBS[job].toLowerCase()).join(', ');
const withStar = ({ strain, cannotDo }) => `${strain}${cannotDo.length ? '*' : ''}`;

function printComparison(results, reference, reader) {
  const doubted = results.some((r) => r.doubt);
  const doubtCells = ({ id, doubt }) => (doubted ? [`${Math.round(doubt.from * 100)} to ${Math.round(doubt.to * 100)}`, id === reference.id ? '' : `${doubt.easier} of ${doubt.tries}`] : []);
  printTable(
    ['Design', 'Name', 'Strain', 'Hardest', 'Effort', 'Keys', 'Hand moves', 'Tires first', ...(doubted ? ['Span', 'Easier'] : [])],
    results.map((r) => [r.id, r.name.slice(0, 40), withStar(r), withStar(r.hardest), r.effortPerWord.toFixed(1), r.keysPerWord.toFixed(1), r.handMovesPerWord.toFixed(1), `${r.tiredest.hand} ${r.tiredest.muscle}`, ...doubtCells(r)]),
  );
  console.log('\nStrain for each way of using the hands');
  printTable(['Design', ...results[0].ways.map((w) => w.short)], results.map((r) => [r.id, ...r.ways.map(withStar)]), 1);
  console.log('\nStrain on each keyboard');
  printTable(['Design', ...results[0].keyboards.map((k) => k.keyboard)], results.map((r) => [r.id, ...r.keyboards.map(withStar)]), 1);
  console.log(`\nStrain: how tired the most tired finger or arm gets over fifty words. "${reference.name}" is 100 for: ${inWords(reader)}.`);
  console.log('Effort, keys and hand moves are for each word. It compares designs. It does not say how much anyone will hurt.');
  console.log('* This reader cannot press everything, so the number is too kind.');
  for (const r of results) {
    if (r.cannotDo.length) console.log(`${r.id}: this reader cannot ${jobNames(r.cannotDo)}.`);
    if (r.notDrawn.length) console.log(`${r.id} is judged too kindly, because it does not say how to: ${jobNames(r.notDrawn)}.`);
  }
}

/** Only the presses that are not one key everywhere, since the others say nothing. */
function printLayouts(design, keyboard) {
  const layouts = pressesByLayout(design, keyboard);
  const uneven = design.presses.map((_, i) => i).filter((i) => layouts.some((l) => l.presses[i].keys !== 1 || l.presses[i].taken));
  const cell = ({ keys, taken }) => `${keys || 'none'}${taken ? ' !' : ''}`;
  console.log(`Keys pressed at once, on: ${KEYBOARDS[keyboard].name}`);
  printTable(['Layout', ...uneven.map((i) => design.presses[i].move)], layouts.map((l) => [l.name, ...uneven.map((i) => cell(l.presses[i]))]), 1);
  console.log(`\nnone: no key does it. !: a key with that sign on it does something else. One key everywhere: ${design.presses.filter((_, i) => !uneven.includes(i)).map((p) => p.move).join(', ')}.`);
}

function printForEachReader({ ways, keyboards }) {
  const mark = { easier: ' <', harder: ' >', null: '  ' };
  for (const [what, rows] of [['way of using the hands', ways], ['keyboard', keyboards]]) {
    console.log(`\nEach ${what} by itself, with the first design as 100. <: sure to be easier, >: sure to be harder, in at least 95 of 100 tries`);
    printTable(['Reader', ...rows[0].cells.map((c) => c.id)], rows.map((r) => [r.name, ...r.cells.map((c) => `${c.strain}${c.complete ? '' : '*'}${mark[c.sure]}`)]), 1);
  }
}

function printWhatMatters(designs, reader) {
  console.log('\nThe numbers that change the comparison most, with the largest change for any design:');
  for (const n of whatMattersMost(designs, reader).slice(0, 5)) console.log(`  ${n.name} (${n.kind}): ${Math.round(n.change * 100)}`);
}

async function main() {
  const { options, files } = optionsFrom(process.argv.slice(2));
  const reader = readerFrom(options);
  const all = [...TODAY, ...(await designsIn(files))];
  stopAtFaults(all, faultsInDesign);
  const designs = withReferenceFirst(all, options.against ?? TODAY[0].id);
  if (options.layouts) return printLayouts(designs[0], reader.keyboard);
  const results = compare(designs, reader, { doubt: Boolean(options.doubt) });
  printComparison(results, designs[0], reader);
  const readers = options.doubt || options.report ? forEachReader(designs, reader) : null;
  if (options.doubt) {
    printForEachReader(readers);
    printWhatMatters(designs, reader);
  }
  if (options.json) writeFileSync(options.json, JSON.stringify({ results: results.map(({ line, ...rest }) => rest), readers, layouts: pressesByLayout(designs[0], reader.keyboard) }, null, 1));
  if (options.report) writeFileSync(options.report, reportPage({ designs, results, readers, reader }));
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
