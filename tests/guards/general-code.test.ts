// @vitest-environment node
/**
 * General code does not know the app's screens (code health week, Ane, 23 Dec 2026). The files and folders beside src/app
 * (storage.ts, text, dictionary, reader, vocab...) are used by the app, by its workers and by the tools, so nothing in them imports from
 * src/app: each could otherwise be read, tested or loaded only together with the whole app. A file that shows a message
 * or reads what the app has open belongs in src/app; what a general file needs from there is handed to it. Only
 * the files that start the app may import from it.
 */
import { posix } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const { globSync, readFileSync } = await vi.importActual<{
  globSync(pattern: string, options: { exclude: string[] }): string[];
  readFileSync(path: string, encoding: 'utf8'): string;
}>('node:fs');

const APP = 'src/app';
const STARTS_THE_APP = ['src/main.tsx', 'src/update-copy-start.ts'];

/** What follows "from", "import" or "import(", and the file of a worker's "new URL(". */
const IMPORTED = /(?:\bfrom\s*|\bimport\s*\(?\s*|\bnew URL\(\s*)(['"])(\.[^'"]*)\1/g;

/** The paths under src/app that this file imports, seen from the top of the project. */
function importsFromApp(path: string, code: string): string[] {
  return [...code.matchAll(IMPORTED)].map(([, , imported = '']) => posix.join(posix.dirname(path), imported)).filter((target) => target === APP || target.startsWith(`${APP}/`));
}

describe('general code', () => {
  it('is caught importing from the app in each way a file can', () => {
    const code = `import { a } from '../app/state';\nimport '../app/start';\nconst b = await import('../app/shelf');\nimport type { C } from "../../src/app/types";\nnew Worker(new URL('../app/worker.ts', import.meta.url));`;
    expect(importsFromApp('src/reader/reader.ts', code)).toEqual(['src/app/state', 'src/app/start', 'src/app/shelf', 'src/app/types', 'src/app/worker.ts']);
  });

  it('may import other general code', () => {
    expect(importsFromApp('src/reader/reader.ts', `import { a } from '../text/apple';\nimport { b } from './app-lines';`)).toEqual([]);
  });

  it("imports nothing from the app's own folder", () => {
    const files = globSync('src/**/*.{ts,tsx}', { exclude: [`${APP}/**`, ...STARTS_THE_APP] });
    expect(files.length).toBeGreaterThan(100);
    expect(files.flatMap((path) => importsFromApp(path, readFileSync(path, 'utf8')).map((target) => `${path} imports ${target}`))).toEqual([]);
  });
});
