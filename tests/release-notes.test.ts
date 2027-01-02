// @vitest-environment node
/** Launch checklist 5.5: the release has a version number and a short list of what it contains, and Help shows both (tests/app.test.tsx). */
import { describe, expect, it, vi } from 'vitest';

// Typed by hand: the project has no @types/node.
const { existsSync, readFileSync } = await vi.importActual<{ existsSync(path: string): boolean; readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');

// @ts-expect-error: a plain JavaScript tool, with no types of its own.
const { notesFor, withPictureAddresses } = (await import('../tools/release-notes.mjs')) as {
  notesFor(notes: string, version: string): string | null;
  withPictureAddresses(notes: string, version: string): string;
};

const notes = readFileSync('docs/release-notes.md', 'utf8');
const version = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version;

describe('the release notes', () => {
  it('start with the version the app is built as', () => {
    expect(notes.match(/^## HiLight (\S+)$/m)?.[1]).toBe(version);
    expect(__APP_VERSION__).toBe(version);
  });

  // An urgent fix raises only the last number (docs/releasing.md), and its notes may hold that fix alone.
  it('list what the release holds, under headings', () => {
    const newest = notes.split(/^## /m)[1]!;
    const [headings, lines] = version.endsWith('.0') ? [3, 10] : [1, 1];
    expect(newest.match(/^### /gm)?.length).toBeGreaterThanOrEqual(headings);
    expect(newest.match(/^- /gm)?.length).toBeGreaterThanOrEqual(lines);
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

  it('show only pictures that are in the repository', () => {
    const pictures = [...notes.matchAll(/!\[[^\]]+\]\(([^)]+)\)/g)].map((m) => m[1]!);
    expect(pictures.filter((path) => !existsSync(`docs/${path}`))).toEqual([]);
  });

  it('give the GitHub release the whole address of a picture, at the tag of the version', () => {
    expect(withPictureAddresses('![Stairs](release-pictures/2.6.0/stairs.gif)', '2.6.0')).toBe(
      '![Stairs](https://raw.githubusercontent.com/enanae/hilight/v2.6.0/docs/release-pictures/2.6.0/stairs.gif)',
    );
  });
});
