// @vitest-environment node
/** Launch checklist 5.5: the release has a version number and a short list of what it contains, and Help shows both (tests/app.test.tsx). */
import { describe, expect, it, vi } from 'vitest';

// Typed by hand: the project has no @types/node.
const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');

// @ts-expect-error: a plain JavaScript tool, with no types of its own.
const { notesFor } = (await import('../tools/release-notes.mjs')) as { notesFor(notes: string, version: string): string | null };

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

  it('say when the newest version came out (docs/releasing.md)', () => {
    expect(notesFor(notes, version)).toMatch(/^Released on \d{1,2} [A-Z][a-z]+ \d{4}, with the changes from /);
  });

  it('give the GitHub release only its own version\'s text', () => {
    const own = notesFor(notes, version)!;
    expect(own).not.toMatch(/^## /m);
    expect(own.match(/^### /gm)?.length).toBe(notes.split(/^## /m)[1]!.match(/^### /gm)?.length);
    expect(notesFor(notes, '0.0.0')).toBeNull();
  });
});
