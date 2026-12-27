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
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compare } from './thumb/compare.mjs';
import { whatMattersMost } from './thumb/doubt.mjs';
import { EXPERIMENTS, FITTED_TO, secondsUntilTired } from './thumb/laboratory.mjs';
import { reportPage } from './thumb/report.mjs';
import { faultsInDesign, JOBS } from './thumb/session.mjs';
import { USUAL_READER } from './thumb/simulate.mjs';
import { DESIGNS as TODAY } from './thumb/word-panel.mjs';

const USUAL_READER_IN_WORDS = 'right hand of usual size, holding an iPhone 15 alone, with HiLight opened from the Home Screen';

function optionsFrom(words) {
  const options = {};
  const files = [];
  for (const word of words) {
    const [, name, value] = /^--([a-z]+)(?:=(.*))?$/.exec(word) ?? [];
    if (name) options[name] = value ?? true;
    else files.push(word);
  }
  return { options, files };
}

async function designsIn(files) {
  const modules = await Promise.all(files.map((file) => import(pathToFileURL(resolve(file)).href)));
  return modules.flatMap((m) => m.DESIGNS);
}

/** The one the others are compared with stands first. */
function withReferenceFirst(designs, id) {
  const reference = designs.find((d) => d.id === id);
  if (!reference) throw new Error(`No design is called "${id}". There are: ${designs.map((d) => d.id).join(', ')}`);
  return [reference, ...designs.filter((d) => d !== reference)];
}

function stopAtFaults(designs) {
  const faults = designs.flatMap((d) => faultsInDesign(d).map((fault) => `${d.id}: ${fault}`));
  if (faults.length) throw new Error(`The designs are not written down right:\n  ${faults.join('\n  ')}`);
}

function printTable(headings, rows) {
  const widths = headings.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length)));
  const line = (cells) => cells.map((c, i) => (i < 2 ? String(c).padEnd(widths[i]) : String(c).padStart(widths[i]))).join('  ');
  console.log([line(headings), line(widths.map((w) => '-'.repeat(w))), ...rows.map(line)].join('\n'));
}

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
  stopAtFaults(all);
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
