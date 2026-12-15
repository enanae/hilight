// @vitest-environment node
/** Launch checklist 5.5: the release has a version number and a short list of what it contains, and Help shows both (tests/app.test.tsx). */
import { describe, expect, it, vi } from 'vitest';

// Typed by hand: the project has no @types/node.
const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');

const notes = readFileSync('docs/release-notes.md', 'utf8');
const version = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version;

describe('the release notes', () => {
  it('start with the version the app is built as', () => {
    expect(notes.match(/^## HiLight (\S+)$/m)?.[1]).toBe(version);
    expect(__APP_VERSION__).toBe(version);
  });

  it('list what the release holds, under headings', () => {
    const newest = notes.split(/^## /m)[1]!;
    expect(newest.match(/^### /gm)?.length).toBeGreaterThanOrEqual(3);
    expect(newest.match(/^- /gm)?.length).toBeGreaterThanOrEqual(10);
  });
});
