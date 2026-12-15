#!/usr/bin/env node
/**
 * How often an expression's words, where they stand together in real text, are meant as the expression: "más que" is
 * "more than" far more often than "except", "var i" "was in" rather than "lasted". The app finds an expression whose
 * words are mostly meant one by one only where it stands alone between punctuation (ALONE in
 * src/phrases/expressions.ts).
 *
 * 1. Find the expressions in text, with the clause each stands in (a dump of tools/measure-expressions.ts):
 *      node /tmp/measure-expressions.mjs es book.txt --dump found.tsv
 *    Text used on 12 Dec 2026: the sentences of the language's Universal Dependencies treebanks (tools/ud-treebanks.json)
 *    and the test books of the shared folder (test-books/README.md).
 * 2. Sample the uses to read:   node tools/expression-usage.mjs sample <found.tsv ...> [--min 3] [--per 6] > uses.json
 * 3. Read each use and write, per expression, how many of the sampled uses mean it, and where its first definition is
 *    not the meaning those uses have, a better one (tools/expression-usage-<lang>.json, { "más que": { "uses": 6,
 *    "meant": 1 } }). On 12 Dec 2026 this was done by reading, as the Norwegian definitions were (story N3).
 * 4. Mark the file:              node tools/expression-usage.mjs apply <lang> tools/expression-usage-<lang>.json
 *    An expression meant in fewer than half its uses gets ALONE ("^ ") before its definition; a better definition
 *    replaces the first one. tools/build-expressions.mjs applies the same file with --usage.
 */
import { readFileSync, writeFileSync } from 'node:fs';

export const ALONE = '^ ';
const MACHINE = '~ ';

/** Whether an expression's words are meant as the expression in fewer than half its uses read. */
export function mostlyWordByWord(usage) {
  return usage !== undefined && usage.uses >= 3 && usage.meant * 2 < usage.uses;
}

/** The definition as written in the file, with ALONE before it where its words are mostly meant one by one, and the better definition where usage gives one. */
export function withUsage(written, usage) {
  // Nothing read: keep the line as the build wrote it (interjections and lone grammar words are ALONE already).
  if (usage === undefined) return written;
  const bare = written.startsWith(ALONE) ? written.slice(ALONE.length) : written;
  const definition = usage?.definition ? usage.definition : bare;
  return mostlyWordByWord(usage) ? `${ALONE}${definition}` : definition;
}

function sample(files, min, per) {
  const byExpression = new Map();
  for (const file of files) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const [expression, printed, , definition, clause] = line.split('\t');
      if (!expression || !clause) continue;
      if (!byExpression.has(expression)) byExpression.set(expression, { definition, uses: [] });
      byExpression.get(expression).uses.push(`${clause}  [${printed}]`);
    }
  }
  const out = {};
  for (const [expression, { definition, uses }] of [...byExpression].sort((a, b) => b[1].uses.length - a[1].uses.length)) {
    if (uses.length < min) continue;
    const distinct = [...new Set(uses)];
    // Evenly spread over the text, not the first few.
    const step = Math.max(1, distinct.length / per);
    const picked = Array.from({ length: Math.min(per, distinct.length) }, (_, i) => distinct[Math.floor(i * step)]);
    out[expression] = { found: uses.length, definition: definition.replace(MACHINE, ''), uses: picked };
  }
  return out;
}

/** An expression as the app shows it (src/phrases/expressions.ts): no "*" or "#" at its end, "…" for "*" inside. */
export function shownExpression(text) {
  return text.replace(/ [*#]$/u, '').replaceAll(' * ', ' … ');
}

function apply(language, usageFile) {
  const path = `src/phrases/expressions/expressions-${language}.txt`;
  const usage = JSON.parse(readFileSync(usageFile, 'utf8'));
  let marked = 0;
  let redefined = 0;
  const lines = readFileSync(path, 'utf8').split('\n').map((line) => {
    const tab = line.indexOf('\t');
    if (tab < 0) return line;
    const expression = line.slice(0, tab);
    const written = line.slice(tab + 1);
    // Usage is kept by the expression as the app shows it ("vare i" for "vare i #" and "vare i *", "be … om").
    const used = usage[shownExpression(expression)];
    const after = withUsage(written, used);
    if (after.startsWith(ALONE)) marked++;
    if (used?.definition) redefined++;
    return `${expression}\t${after}`;
  });
  writeFileSync(path, lines.join('\n'));
  console.log(`${path}: ${marked} found only standing alone, ${redefined} with a better first definition`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [command, ...rest] = process.argv.slice(2);
  const option = (name, fallback) => (rest.includes(name) ? Number(rest[rest.indexOf(name) + 1]) : fallback);
  const positional = rest.filter((arg, i) => !arg.startsWith('--') && !rest[i - 1]?.startsWith('--'));
  if (command === 'sample') process.stdout.write(`${JSON.stringify(sample(positional, option('--min', 3), option('--per', 6)), null, 1)}\n`);
  else if (command === 'apply') apply(positional[0], positional[1]);
  else throw new Error('usage: expression-usage.mjs sample <found.tsv ...> | apply <lang> <usage.json>');
}
