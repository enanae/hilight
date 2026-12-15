#!/usr/bin/env node
/**
 * Compare the computed styles two runs of the screenshot tool wrote with --styles (screens.mjs).
 *
 *   node e2e/compare-styles.mjs <before-dir> <after-dir>
 *
 * For every .styles.json under <before-dir> with a file of the same name under <after-dir>, lists the elements whose
 * computed style differs, and the properties, before and after (at most 20 per file). Elements in one run only are
 * counted. Exit code: 0 no differences, 1 some differ, 2 bad arguments.
 *
 * Unlike a pixel comparison, this sees a change hidden under another layer, off screen, or too faint to see.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const SHOWN_PER_FILE = 20;

function stylesFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return stylesFiles(path);
    return name.endsWith('.styles.json') ? [path] : [];
  });
}

/** A dump as screens.mjs writes it ({ styles, elements }), as each element's style. */
const unpack = ({ styles, elements }) => Object.fromEntries(Object.entries(elements).map(([key, n]) => [key, styles[n]]));

/** The differences between two unpacked dumps: [element, property, before, after], and the elements in one only. */
export function compareDumps(before, after) {
  const changed = [];
  const onlyOne = [];
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const a = before[key];
    const b = after[key];
    if (!a || !b) {
      onlyOne.push(key);
      continue;
    }
    for (const name of new Set([...Object.keys(a), ...Object.keys(b)])) if (a[name] !== b[name]) changed.push([key, name, a[name], b[name]]);
  }
  return { changed, onlyOne };
}

function main(argv) {
  const [beforeDir, afterDir] = argv;
  if (!beforeDir || !afterDir || !existsSync(beforeDir) || !existsSync(afterDir)) {
    console.error('usage: node e2e/compare-styles.mjs <before-dir> <after-dir>');
    return 2;
  }
  let differing = 0;
  let compared = 0;
  for (const path of stylesFiles(beforeDir)) {
    const name = relative(beforeDir, path);
    const other = join(afterDir, name);
    if (!existsSync(other)) {
      console.log(`only before: ${name}`);
      continue;
    }
    compared++;
    const { changed, onlyOne } = compareDumps(unpack(JSON.parse(readFileSync(path, 'utf8'))), unpack(JSON.parse(readFileSync(other, 'utf8'))));
    if (changed.length === 0 && onlyOne.length === 0) continue;
    differing++;
    console.log(`${name}: ${changed.length} differences${onlyOne.length ? `, ${onlyOne.length} elements in one run only` : ''}`);
    for (const [key, prop, a, b] of changed.slice(0, SHOWN_PER_FILE)) console.log(`  ${key}  ${prop}: ${a} -> ${b}`);
  }
  console.log(`${compared} states compared, ${differing} differ.`);
  return differing === 0 ? 0 : 1;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exit(main(process.argv.slice(2)));
