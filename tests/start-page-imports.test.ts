// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';

/**
 * The start page comes from a light first download (felt speed, 9 Dec; launch checklist 4.7): the reader and its
 * actions load after it, on their own. One static import of src/app/actions.ts from anything the start page needs
 * (14 Dec: tips.ts, through Toasts) put the whole reader back into the first download, 98 kB became 256 kB and the
 * start page showed a second later on a slowed phone. This walks the static imports from src/main.tsx as the build
 * does and fails when it reaches the reader's parts.
 */
const fs = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string; existsSync(path: string): boolean }>('node:fs');

/** Static imports only: `import type`, `export type` and `import()` leave nothing in the first download. */
const STATIC_IMPORT = /^(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?['"](\.{1,2}\/[^'"]+)['"]/gm;

function resolve(from: string, spec: string): string | null {
  const base = from.slice(0, from.lastIndexOf('/') + 1) + spec;
  const parts: string[] = [];
  for (const part of base.split('/')) {
    if (part === '..') parts.pop();
    else if (part !== '.') parts.push(part);
  }
  const path = parts.join('/');
  for (const candidate of [path, `${path}.ts`, `${path}.tsx`, `${path}/index.ts`, `${path}/index.tsx`]) {
    if (/\.(ts|tsx)$/.test(candidate) && fs.existsSync(candidate)) return candidate;
  }
  return null;
}

/** Each module the first download holds, with the module that brought it in. */
function firstDownload(): Map<string, string | null> {
  const seen = new Map<string, string | null>([['src/main.tsx', null]]);
  const queue = ['src/main.tsx'];
  while (queue.length) {
    const file = queue.shift()!;
    for (const [, spec] of fs.readFileSync(file, 'utf8').matchAll(STATIC_IMPORT)) {
      const found = spec ? resolve(file, spec) : null;
      if (found && !seen.has(found)) {
        seen.set(found, file);
        queue.push(found);
      }
    }
  }
  return seen;
}

function chainTo(seen: Map<string, string | null>, file: string): string {
  const chain: string[] = [];
  for (let at: string | null | undefined = file; at; at = seen.get(at)) chain.unshift(at);
  return chain.join(' -> ');
}

describe('the start page’s first download', () => {
  const seen = firstDownload();

  it('is found by walking the imports', () => {
    expect(seen.has('src/app/components/StartScreen.tsx')).toBe(true);
    expect(seen.has('src/app/state.ts')).toBe(true);
  });

  // The word splitter too (20 Dec, 4.7): the reader's corrections, which the start page registers, reached it for two
  // small helpers (normalize-word.ts, skipped-words.ts), and brought 11 kB of splitting into the first download.
  // And the half of each language's description that is asked only once a book is open (26 Dec: 8 kB).
  it.each(['src/app/actions.ts', 'src/app/book-reader.ts', 'src/app/open-book.ts', 'src/reader/reader.ts', 'src/app/chapter-end.tsx', 'src/dictionary/lookup.ts', 'src/text/tokenizer.ts', 'src/languages/reading/all.ts'])('leaves out %s', (file) => {
    expect(seen.has(file), seen.has(file) ? chainTo(seen, file) : '').toBe(false);
  });
});
