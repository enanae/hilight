#!/usr/bin/env node
/**
 * The report of content that does not fit its space, from one or more runs of `npm run screens -- --fit`.
 *
 *   node tools/fit-report.mjs <screens dir> [<screens dir> ...] [--out report.md]
 *
 * Each dir's fit.json lists every place found on every picture (e2e/lib/fit.mjs). The report groups them by kind and by
 * the part of the page they are in, so one cause shows once with every screen and size it reaches, not once per picture.
 * Cuts made on purpose (a definition kept to two lines) are listed apart, at the end.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { FIT_KINDS } from '../e2e/lib/fit.mjs';

const args = process.argv.slice(2);
const outAt = args.indexOf('--out');
const out = outAt >= 0 ? resolve(args.splice(outAt, 2)[1]) : null;
const dirs = args.map((d) => resolve(d));
if (!dirs.length) {
  console.error('Usage: node tools/fit-report.mjs <screens dir> [...] [--out report.md]');
  process.exit(2);
}

const rows = [];
for (const dir of dirs) {
  const file = join(dir, 'fit.json');
  if (!existsSync(file)) {
    console.error(`No fit.json in ${dir}: run npm run screens -- --fit --out ${dir}`);
    continue;
  }
  const run = basename(dir);
  for (const row of JSON.parse(readFileSync(file, 'utf8'))) rows.push({ run, ...row });
}

const groups = new Map();
for (const row of rows) {
  const key = `${row.kind}|${row.onPurpose ? 'p' : ''}|${row.where}`;
  if (!groups.has(key)) groups.set(key, { kind: row.kind, where: row.where, onPurpose: Boolean(row.onPurpose), how: row.how, rows: [] });
  groups.get(key).rows.push(row);
}

const lines = ['# Content that does not fit its space', '', `${rows.length} findings on ${new Set(rows.map((r) => `${r.run}/${r.size}/${r.file}`)).size} pictures, in ${groups.size} places.`, ''];
const section = (title, list) => {
  if (!list.length) return;
  lines.push(`## ${title}`, '');
  for (const g of list.sort((a, b) => b.rows.length - a.rows.length)) {
    const screens = [...new Set(g.rows.map((r) => `${r.run}/${r.size}/${r.file}`))];
    const texts = [...new Set(g.rows.map((r) => r.text).filter(Boolean))].slice(0, 3);
    lines.push(`- \`${g.where}\`${g.how ? ` (${g.how})` : ''}: ${screens.length} picture${screens.length === 1 ? '' : 's'}`);
    lines.push(`  - ${g.rows[0].detail}`);
    if (texts.length) lines.push(`  - text: ${texts.map((t) => `"${t}"`).join(', ')}`);
    lines.push(`  - on: ${screens.slice(0, 6).join(', ')}${screens.length > 6 ? `, and ${screens.length - 6} more` : ''}`);
  }
  lines.push('');
};
for (const [kind, title] of Object.entries(FIT_KINDS)) section(title, [...groups.values()].filter((g) => g.kind === kind && !g.onPurpose));
section('Cut on purpose (ellipsis or a set number of lines): check the reader can get the rest', [...groups.values()].filter((g) => g.onPurpose));

const text = lines.join('\n');
if (out) writeFileSync(out, text);
else console.log(text);
