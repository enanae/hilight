#!/usr/bin/env node
/**
 * Compares designs by how much they ask of the eyes, for one marked word. The guide is docs/eye-simulation.md.
 *
 *   node tools/eye-simulation.mjs                             the word panel of today
 *   node tools/eye-simulation.mjs my-designs.mjs              your designs against it (the file exports DESIGNS)
 *   node tools/eye-simulation.mjs my-designs.mjs --against=a1 against another design in the file
 *   ... --doubt                                               how sure the comparison is
 *   ... --json=results.json                                   the same for another program
 */
import { writeFileSync } from 'node:fs';
import { compare, whatMattersMost } from './eye/compare.mjs';
import { faultsInDesign } from './eye/session.mjs';
import { DESIGNS as TODAY } from './eye/word-panel.mjs';
import { designsIn, optionsFrom, stopAtFaults, withReferenceFirst } from './strain/command-line.mjs';
import { printTable } from './strain/table.mjs';

const LONGEST_NAME = 40;

function printComparison(results, reference) {
  const doubted = results.some((r) => r.doubt);
  const easier = ({ id }, doubt) => (id === reference.id ? '' : `${doubt.easier} of ${doubt.tries}`);
  const doubtOf = (r) => [`${Math.round(r.doubt.from * 100)} to ${Math.round(r.doubt.to * 100)}`, easier(r, r.doubt), easier(r, r.newReaderDoubt)];
  const headings = ['Design', 'Name', 'Cost', 'Moves', 'Lookalikes', 'Place', 'Split', 'New reader', 'mm', ...(doubted ? ['Span', 'Easier', 'Easier, new'] : [])];
  printTable(headings, results.map((r) => [r.id, r.name.slice(0, LONGEST_NAME), r.cost, r.parts.travel, r.parts.clutter, r.parts.place, r.parts.split, r.newReader, r.mm, ...(doubted ? doubtOf(r) : [])]));
  console.log(`\nCost: what one marked word asks of the eyes. "${reference.name}" is 100, and the four columns after it add up to it.`);
  console.log('It compares designs. No real eyes were measured, and it does not say whether a reader likes a design.');
}

function printWhatMatters(designs) {
  console.log('\nThe numbers that change the comparison most, with the largest change for any design:');
  for (const n of whatMattersMost(designs).slice(0, 5)) console.log(`  ${n.name} (${n.kind}): ${Math.round(n.change * 100)}`);
}

async function main() {
  const { options, files } = optionsFrom(process.argv.slice(2));
  const all = [...TODAY, ...(await designsIn(files))];
  stopAtFaults(all, faultsInDesign);
  const designs = withReferenceFirst(all, options.against ?? TODAY[0].id);
  const results = compare(designs, { doubt: Boolean(options.doubt) });
  printComparison(results, designs[0]);
  if (options.doubt) printWhatMatters(designs);
  if (options.json) writeFileSync(options.json, JSON.stringify(results, null, 1));
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
