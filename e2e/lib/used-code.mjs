/**
 * Which functions of the app a browser test runs, for choosing the tests that a change can affect (tools/tests-for.mjs).
 * run.mjs --used-code=<folder> writes one file per test there.
 */
import { existsSync, readFileSync } from 'node:fs';
import { SourceMap } from 'node:module';
import { join } from 'node:path';

const NO_ANSWER_MS = 5000;

/** Where the functions of the built scripts in `folder` stand in the source: "src/vocab/levels.ts:12-30", or null for a package's code. */
export function sourceOf(folder) {
  const scripts = new Map();
  const open = (script) => {
    const file = join(folder, script);
    if (!existsSync(`${file}.map`)) return null;
    const code = readFileSync(file, 'utf8');
    const lineStarts = [0];
    for (let at = code.indexOf('\n'); at !== -1; at = code.indexOf('\n', at + 1)) lineStarts.push(at + 1);
    return { lineStarts, map: new SourceMap(JSON.parse(readFileSync(`${file}.map`, 'utf8'))), known: new Map() };
  };
  const entryAt = ({ lineStarts, map }, offset) => {
    const line = lineStarts.findLastIndex((start) => start <= offset);
    return map.findEntry(line, offset - lineStarts[line]);
  };
  const inSource = (script, from, to) => {
    const [first, last] = [entryAt(script, from), entryAt(script, to - 1)];
    const file = first.originalSource?.replace(/^(\.\.\/)+/, '');
    if (!file?.startsWith('src/') || last.originalSource !== first.originalSource) return null;
    return `${file}:${first.originalLine + 1}-${Math.max(first.originalLine, last.originalLine) + 1}`;
  };
  return (name, from, to) => {
    if (!scripts.has(name)) scripts.set(name, open(name));
    const script = scripts.get(name);
    if (!script) return null;
    const key = `${from}-${to}`;
    if (!script.known.has(key)) script.known.set(key, inSource(script, from, to));
    return script.known.get(key);
  };
}

/** Notes the functions that `page` runs in `used`, until it is closed. A page left for another one is asked before it goes. */
export async function noteUsedCode(page, used, placeOf) {
  const { session } = page;
  await session.send('Profiler.enable');
  await session.send('Profiler.startPreciseCoverage', { callCount: false, detailed: false });
  const collect = async () => {
    const answer = session.send('Profiler.takePreciseCoverage').catch(() => null);
    const given = await Promise.race([answer, new Promise((resolve) => setTimeout(resolve, NO_ANSWER_MS, null))]);
    for (const { url, functions } of given?.result ?? []) {
      const script = /\/hilight\/(assets\/.+\.js)$/.exec(url)?.[1];
      if (!script) continue;
      for (const { ranges } of functions) {
        const [{ startOffset, endOffset, count }] = ranges;
        // The whole script counts as a function too, and runs in every test that loads it.
        if (count === 0 || startOffset === 0) continue;
        const place = placeOf(script, startOffset, endOffset);
        if (place) used.add(place);
      }
    }
  };
  for (const leaving of ['goto', 'reload', 'close']) {
    const leave = page[leaving].bind(page);
    page[leaving] = async (...given) => {
      if (!page.closed) await collect();
      return leave(...given);
    };
  }
}
