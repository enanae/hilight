#!/usr/bin/env node
/**
 * How comfortably a hand reaches each control on each screen, from the reach.json that `e2e/screens.mjs --reach` writes.
 *
 *   node tools/reach-report.mjs <reach.json> [--only <name part,...>] [--json]
 *
 * Phone screens are scored against a simple model of one thumb (tools/thumb-model.mjs) for a right and a left
 * one-handed grip; laptop screens list size only (the pointer's travel depends on where the last press was, which the
 * report on a single picture cannot know).
 */
import { readFileSync } from 'node:fs';
import { MM_PER_PX, reachOf } from './thumb-model.mjs';

function parseArgs(argv) {
  const options = { file: null, only: null, json: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--only') options.only = argv[++i].split(',').map((s) => s.toLowerCase());
    else if (arg === '--json') options.json = true;
    else options.file = arg;
  }
  if (!options.file) throw new Error('usage: reach-report.mjs <reach.json> [--only <name part,...>] [--json]');
  return options;
}

const mm = (px) => Math.round(px * MM_PER_PX * 10) / 10;

function rowsOf(entries, only) {
  const rows = [];
  for (const { size, file, viewport, controls } of entries) {
    for (const c of controls ?? []) {
      if (only && !only.some((part) => c.name.toLowerCase().includes(part))) continue;
      const row = { size, file, name: c.name, widthMm: mm(c.hit.w), heightMm: mm(c.hit.h) };
      if (size === 'phone') {
        row.right = reachOf(c.hit, viewport, 'right');
        row.left = reachOf(c.hit, viewport, 'left');
      }
      rows.push(row);
    }
  }
  return rows;
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const rows = rowsOf(JSON.parse(readFileSync(options.file, 'utf8')), options.only);
  if (options.json) {
    console.log(JSON.stringify(rows, null, 1));
    return;
  }
  console.log('| screen | control | size (mm) | right thumb | left thumb |');
  console.log('|---|---|---|---|---|');
  for (const r of rows) {
    const hand = (h) => (h ? `${h.zone}, ${h.distanceMm} mm` : '');
    console.log(`| ${r.size} ${r.file} | ${r.name} | ${r.widthMm} × ${r.heightMm} | ${hand(r.right)} | ${hand(r.left)} |`);
  }
}

main();
