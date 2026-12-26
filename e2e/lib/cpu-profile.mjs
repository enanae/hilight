/** CPU profiles of the built app, told by the functions of its source (the measuring runs use it). */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const BUILD = join(import.meta.dirname, '..', '.artifacts', 'build');
const maps = new Map();
let traceMapping = null;

/** To be called before a profile is printed. */
export async function loadSourceMaps() {
  traceMapping ??= await import('@jridgewell/trace-mapping');
}

/** The source file, line and name behind a place in the built app's code. */
export function placeOf(file, line, column) {
  if (!maps.has(file)) {
    const path = join(BUILD, 'assets', `${file}.map`);
    maps.set(file, existsSync(path) ? new traceMapping.TraceMap(readFileSync(path, 'utf8')) : null);
  }
  const map = maps.get(file);
  if (!map || line < 1 || column < 0) return `${file}:${line}`;
  const found = traceMapping.originalPositionFor(map, { line, column });
  return found?.source ? `${found.source.split('/').pop()}:${found.line} ${found.name ?? ''}`.trim() : `${file}:${line}`;
}

/** Print where the time of a CPU profile went, by source function. */
export function printProfile(profile) {
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const keyOf = (f) => (f.url.includes('/assets/') ? placeOf(f.url.split('/').pop(), f.lineNumber + 1, f.columnNumber) : f.functionName || '(anon)');
  const incl = new Map();
  const self = new Map();
  profile.samples.forEach((id, i) => {
    const ms = (profile.timeDeltas[i] ?? 0) / 1000;
    const top = byId.get(id).callFrame;
    if (top.functionName === '(idle)' || top.functionName === '(program)') return;
    self.set(keyOf(top), (self.get(keyOf(top)) ?? 0) + ms);
    const seen = new Set();
    for (let at = id; at !== undefined; at = parent.get(at)) {
      const key = keyOf(byId.get(at).callFrame);
      if (seen.has(key) || key === '(root)' || /^(preact|hooks|signals)[\w.-]*:/.test(key)) continue;
      seen.add(key);
      incl.set(key, (incl.get(key) ?? 0) + ms);
    }
  });
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `        ${Math.round(v)} ${k}`).join('\n');
  console.log(`      INCLUSIVE (ms, slowed):\n${top(incl, 45)}\n      SELF:\n${top(self, 25)}`);
}
