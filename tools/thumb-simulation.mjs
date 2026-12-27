#!/usr/bin/env node
/**
 * Compares designs by how much they strain the thumb, over fifty words of reading. The guide is docs/thumb-simulation.md.
 *
 *   node tools/thumb-simulation.mjs                             the word panel of today
 *   node tools/thumb-simulation.mjs my-designs.mjs              your designs against it (the file exports DESIGNS)
 *   node tools/thumb-simulation.mjs my-designs.mjs --against=a1 against another design in the file
 *   ... --doubt                                                 how sure the comparison is
 *   ... --report=page.html                                      the same as a page with pictures
 *   ... --json=results.json                                     the same for another program
 *   node tools/thumb-simulation.mjs --check                     the simulation against published experiments
 */
import { writeFileSync } from 'node:fs';
import { designsIn, optionsFrom, stopAtFaults, withReferenceFirst } from './strain/command-line.mjs';
import { printTable } from './strain/table.mjs';
import { compare } from './thumb/compare.mjs';
import { whatMattersMost } from './thumb/doubt.mjs';
import { EXPERIMENTS, FITTED_TO, secondsUntilTired } from './thumb/laboratory.mjs';
import { reportPage } from './thumb/report.mjs';
import { faultsInDesign, JOBS } from './thumb/session.mjs';
import { USUAL_READER } from './thumb/simulate.mjs';
import { DESIGNS as TODAY } from './thumb/word-panel.mjs';

const USUAL_READER_IN_WORDS = 'right hand of usual size, holding an iPhone 15 alone, with HiLight opened from the Home Screen';

function printCheck() {
  const rows = Object.entries(EXPERIMENTS).map(([name, e]) => [e.what, FITTED_TO.includes(name) ? 'fitted to it' : 'not used', Math.round(e.stoppedAfter), Math.round(e.spread), Math.round(secondsUntilTired(name))]);
  printTable(['Seconds until the thumb was tired (Xiong & Muraki 2016)', 'Fit', 'People', 'Spread', 'Simulation'], rows);
}

function printComparison(results, reference) {
  const span = (d) => (d ? `${Math.round(d.from * 100)} to ${Math.round(d.to * 100)}` : '');
  const doubted = results.some((r) => r.doubt);
  const readers = results[0].readers.map((r) => r.short);
  const headings = ['Design', 'Name', 'Strain', ...readers, 'Hardest', 'Effort', 'Touches', ...(doubted ? ['Span', 'Easier'] : [])];
  printTable(headings, results.map((r) => [r.id, r.name.slice(0, 40), r.strain, ...r.readers.map((x) => x.strain), r.hardest.strain, r.effortPerWord.toFixed(1), r.touchesPerWord.toFixed(1), ...(doubted ? [span(r.doubt), r.id === reference.id ? '' : `${r.doubt.easier} of ${r.doubt.tries}`] : [])]));
  console.log(`\nStrain: how tired the most tired muscle gets over fifty words. "${reference.name}" is 100 for a ${USUAL_READER_IN_WORDS}.`);
  console.log('It compares designs. It does not say how much anyone will hurt.');
  for (const r of results) if (r.notDrawn.length) console.log(`${r.id} is judged too kindly, because it does not say how to: ${r.notDrawn.map((j) => JOBS[j].toLowerCase()).join(', ')}.`);
}

function printWhatMatters(designs) {
  console.log('\nThe numbers that change the comparison most, with the largest change for any design:');
  for (const n of whatMattersMost(designs, USUAL_READER).slice(0, 5)) console.log(`  ${n.name} (${n.kind}): ${Math.round(n.change * 100)}`);
}

async function main() {
  const { options, files } = optionsFrom(process.argv.slice(2));
  if (options.check) return printCheck();
  const all = [...TODAY, ...(await designsIn(files))];
  stopAtFaults(all, faultsInDesign);
  const designs = withReferenceFirst(all, options.against ?? TODAY[0].id);
  const results = compare(designs, { doubt: Boolean(options.doubt) });
  printComparison(results, designs[0]);
  if (options.doubt) printWhatMatters(designs);
  if (options.json) writeFileSync(options.json, JSON.stringify(results.map(({ line, ...rest }) => rest), null, 1));
  if (options.report) writeFileSync(options.report, reportPage(designs, results));
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
