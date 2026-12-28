// Flags lines worth reading again in any text file a reader sees: release notes, README, site pages.
// It points; the reader decides (RULES.md rules 7 to 10). A line it passes is NOT proven fine: the hints catch
// common shapes only, so every sentence is still read by hand. Usage: node tools/wording/check-text.mjs <file> [...]

import { readFileSync } from 'node:fs';
import { lineHints, mixedSpellings } from './patterns.mjs';

const files = process.argv.slice(2);
if (files.length === 0) throw new Error('Usage: check-text.mjs <file> [...]');
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  text.split('\n').forEach((line, i) => {
    const hints = lineHints(line);
    if (hints.length > 0) console.log(`${file}:${i + 1} [${hints.join('; ')}] ${line.trim()}`);
  });
  for (const pair of mixedSpellings(text)) console.log(`${file} [two spellings in one text (rule 10)] ${pair}`);
}
