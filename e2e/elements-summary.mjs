#!/usr/bin/env node
/**
 * Groups the records `elements-audit.mjs` wrote (<dir>/<theme>/<size>/audit.json) for a design review:
 * how many distinct sizes, radii, weights and heading styles are in use and where, which controls are under 44 px on a
 * phone, and which text is under 4.5 to 1 against what is behind it.
 *
 *   node e2e/elements-summary.mjs <dir> [--theme light] [--json]
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const dir = resolve(args[0] ?? 'e2e/.artifacts/elements');
const theme = args.includes('--theme') ? args[args.indexOf('--theme') + 1] : 'light';
const load = (size) => {
  const file = join(dir, theme, size, 'audit.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
};
const phone = load('phone');
const desktop = load('desktop');

const count = (items, key) => {
  const map = new Map();
  for (const item of items) {
    const k = key(item);
    const entry = map.get(k) ?? { n: 0, where: new Map() };
    entry.n++;
    const w = `${item.cls || item.tag}`;
    entry.where.set(w, (entry.where.get(w) ?? 0) + 1);
    map.set(k, entry);
  }
  return [...map.entries()].sort((a, b) => b[1].n - a[1].n);
};
const show = (title, rows, limit = 12) => {
  console.log(`\n## ${title} (${rows.length} distinct)`);
  for (const [k, v] of rows.slice(0, limit)) {
    const where = [...v.where.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c, n]) => `${c}×${n}`).join(', ');
    console.log(`${String(v.n).padStart(4)}  ${k}   [${where}]`);
  }
};

for (const [name, all] of [['phone', phone], ['desktop', desktop]]) {
  if (all.length === 0) continue;
  console.log(`\n\n######## ${name}, ${theme}: ${all.length} records`);
  const controls = all.filter((r) => r.kind === 'control' && r.type !== 'radio' && r.type !== 'checkbox' && r.w > 4);
  const buttons = controls.filter((r) => r.tag === 'button' || r.tag === 'a');
  show('button styles (size / weight / radius / border / fill / height)', count(buttons, (r) => `${r.fs} ${r.fw} r${r.radius} b[${r.border.split(' ')[0]} ${r.border.includes('rgba(0, 0, 0, 0)') ? 'none' : 'line'}] bg[${r.bg === 'rgba(0, 0, 0, 0)' ? 'none' : r.bg}] h${r.h}`), 25);
  show('button heights', count(buttons, (r) => `h${r.h}`), 30);
  show('control corner radii', count(controls, (r) => r.radius));
  show('control font sizes', count(controls, (r) => r.fs));
  show('headings', count(all.filter((r) => r.kind === 'heading'), (r) => `${r.tag} ${r.fs} ${r.fw} ${r.tt || 'as typed'} ls[${r.ls}] ${r.ff}`));
  show('all font sizes (text, headings, controls)', count(all, (r) => r.fs), 20);
  show('font weights', count(all, (r) => r.fw));
  show('font families', count(all, (r) => r.ff));
  show('paddings of buttons', count(buttons, (r) => r.pad), 20);
  show('selects, text fields, other inputs', count(controls.filter((r) => ['select', 'input', 'textarea'].includes(r.tag)), (r) => `${r.tag}[${r.type}] ${r.fs} r${r.radius} h${r.h} ${r.border.split(' ')[0]}`));
  const small = controls.filter((r) => r.h < 44 && r.w > 4);
  console.log(`\n## controls under 44 px high: ${small.length} of ${controls.length}`);
  const seen = new Set();
  for (const r of small.sort((a, b) => a.h - b.h)) {
    const k = `${r.state}|${r.cls || r.tag}|${r.h}`;
    if (seen.has(k)) continue;
    seen.add(k);
    console.log(`  ${String(r.h).padStart(3)} px  ${r.w}w  ${r.state}  ${r.tag}.${r.cls}  "${r.text}"`);
  }
  const low = all.filter((r) => r.kind !== 'control' || r.text).filter((r) => r.contrast < 4.5 && r.text);
  console.log(`\n## text under 4.5:1 here: ${low.length}`);
  const lowSeen = new Set();
  for (const r of low.sort((a, b) => a.contrast - b.contrast)) {
    const k = `${r.cls || r.tag}|${r.contrast}`;
    if (lowSeen.has(k)) continue;
    lowSeen.add(k);
    console.log(`  ${r.contrast}:1  ${r.state}  ${r.tag}.${r.cls}  ${r.color} on  "${r.text}"`);
  }
}
