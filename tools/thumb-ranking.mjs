#!/usr/bin/env node
/**
 * Ranks every page and card of the app by how much the task a reader usually does there strains the thumb. The guide is
 * docs/thumb-simulation.md.
 *
 *   node e2e/screens.mjs --out <folder> --sizes iphone-home --reach      measures where the buttons are, in the built app
 *   node tools/thumb-ranking.mjs <folder>                                the ranking
 *   ... --report=ranking.html                                            the same as a page with pictures
 *   ... --json=ranking.json                                              the same for another program
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOW_OFTEN, PAGES, PRESS_NAMES } from './thumb/app-pages.mjs';
import { pictureNamed, taskOf } from './thumb/app-tasks.mjs';
import { rankPages } from './thumb/rank-pages.mjs';
import { mostInADay, rankingPage } from './thumb/ranking-report.mjs';

const PICTURES_IN = 'iphone-home';

function optionsFrom(words) {
  const folder = words.find((word) => !word.startsWith('--'));
  const valueOf = (name) => words.find((word) => word.startsWith(`--${name}=`))?.slice(name.length + 3);
  return { folder, report: valueOf('report'), json: valueOf('json') };
}

function print(rows) {
  for (const { place, strain, places, page, moves } of rows) {
    const hardest = moves.reduce((a, b) => (b.each > a.each ? b : a));
    const press = `${PRESS_NAMES[hardest.move] ?? hardest.move} ${hardest.each.toFixed(1)}`;
    const columns = [String(place).padStart(2), strain.toFixed(1).padStart(5), `${places.from} to ${places.to}`.padEnd(8), page.name.padEnd(42), HOW_OFTEN[page.often].name.padEnd(18), press];
    console.log(columns.join('  '));
  }
}

const asData = (rows) => rows.map(({ page, ...row }) => ({ id: page.id, name: page.name, task: page.task, often: page.often, ...row }));

function reportOf(rows, places, folder) {
  const tasks = new Map(PAGES.map((page) => [page.id, taskOf(page, places)]));
  const addressOf = (picture) => `data:image/png;base64,${readFileSync(join(folder, PICTURES_IN, pictureNamed(places, picture).file), 'base64')}`;
  const pictures = new Map(mostInADay(rows).map(({ page }) => [page.picture, addressOf(page.picture)]));
  return rankingPage(rows, tasks, pictures);
}

function main() {
  const { folder, report, json } = optionsFrom(process.argv.slice(2));
  const measured = folder && join(folder, 'reach.json');
  if (!measured || !existsSync(measured) || !readdirSync(folder).includes(PICTURES_IN)) {
    console.error('Name the folder that `node e2e/screens.mjs --out <folder> --sizes iphone-home --reach` wrote.');
    process.exit(2);
  }
  const places = JSON.parse(readFileSync(measured, 'utf8'));
  const rows = rankPages(PAGES, places);
  print(rows);
  if (json) writeFileSync(json, JSON.stringify(asData(rows), null, 1));
  if (report) writeFileSync(report, reportOf(rows, places, folder));
}

main();
