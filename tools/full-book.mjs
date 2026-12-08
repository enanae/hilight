#!/usr/bin/env node
/**
 * Write the full-size test book and its well-used reader (e2e/fixtures/full-book.mjs) into a folder, for the
 * simulated-reader rig or a look by hand:
 *
 *   node tools/full-book.mjs --out <folder>
 *
 * It writes la-casa-de-los-relojes.epub (17 chapters, about 82,000 words) and "HiLight words, full reader.json", a
 * backup dated today with 4,000 saved words, phrases, notes, two months of reading and the book itself. Open the
 * backup with Restore from backup on the start screen, or seed the rig with it:
 *
 *   node e2e/seed-reader-state.mjs --app <url> --backup "<folder>/HiLight words, full reader.json"
 *     --book <folder>/la-casa-de-los-relojes.epub --setup laptop-chrome --out <state.json>
 */
import { resolve } from 'node:path';
import { writeFullBook } from '../e2e/fixtures/full-book.mjs';

const out = process.argv.find((a) => a.startsWith('--out='))?.slice(6) ?? process.argv[process.argv.indexOf('--out') + 1];
if (!out || out.startsWith('--')) {
  console.error('Usage: node tools/full-book.mjs --out <folder>');
  process.exit(2);
}
const paths = writeFullBook(resolve(out));
console.log(`Book: ${paths.fullBook}\nReader's backup: ${paths.fullProfile}`);
