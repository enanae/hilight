/** How many times each piece of the app's code has run, as Chrome counts it: a function, or a loop or branch in one. */
import { existsSync, readFileSync } from 'node:fs';
import { SourceMap } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BUILD = fileURLToPath(new URL('../.artifacts/build/', import.meta.url));

/** Where a place in a built script comes from: "src/vocab/levels.ts:12", or the script itself where it has no map. */
const placeIn = (() => {
  const scripts = new Map();
  const open = (script) => {
    const file = join(BUILD, script);
    if (!existsSync(`${file}.map`)) return null;
    const lineStarts = [0];
    const code = readFileSync(file, 'utf8');
    for (let at = code.indexOf('\n'); at !== -1; at = code.indexOf('\n', at + 1)) lineStarts.push(at + 1);
    return { lineStarts, map: new SourceMap(JSON.parse(readFileSync(`${file}.map`, 'utf8'))) };
  };
  return (script, offset) => {
    if (!scripts.has(script)) scripts.set(script, open(script));
    const known = scripts.get(script);
    if (!known) return `${script}:${offset}`;
    const line = known.lineStarts.findLastIndex((start) => start <= offset);
    const entry = known.map.findEntry(line, offset - known.lineStarts[line]);
    return entry.originalSource ? `${entry.originalSource.replace(/^(\.\.\/)+/, '')}:${entry.originalLine + 1}` : `${script}:${offset}`;
  };
})();

/** Start counting on this page. */
export async function startCounting(page) {
  await page.session.send('Profiler.enable');
  await page.session.send('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
}

/** Each piece with how many times it ran since the last call, the most where several begin on one line. */
export async function runsOfEachPiece(page) {
  const { result } = await page.session.send('Profiler.takePreciseCoverage');
  const runs = new Map();
  for (const { url, functions } of result) {
    const script = /\/hilight\/(assets\/.+\.js)$/.exec(url)?.[1];
    if (!script) continue;
    for (const { startOffset, count } of functions.flatMap((f) => f.ranges)) {
      // Only what ran often is looked up in the source map: the rest is never named.
      if (count < 1000) continue;
      const place = placeIn(script, startOffset);
      runs.set(place, Math.max(runs.get(place) ?? 0, count));
    }
  }
  return runs;
}
