// @vitest-environment node
/**
 * The README tells a newcomer where to look for each part of the app. By December 2026 it described 7 of the 18 folders
 * in src and named files that had been divided or moved, because nothing noticed. These checks fail when a folder in src
 * is missing from it, and when a file or folder it names is gone. The same goes for the guides that CLAUDE.md sends
 * everyone to: a list of the app's text among them named files that had been gone for weeks (25 Dec 2026).
 */
import { describe, expect, it, vi } from 'vitest';

const { existsSync, readdirSync, readFileSync } = await vi.importActual<{
  existsSync(path: string): boolean;
  readdirSync(path: string, options: { withFileTypes: true }): { name: string; isDirectory(): boolean }[];
  readFileSync(path: string, encoding: 'utf8'): string;
}>('node:fs');

const README = readFileSync('README.md', 'utf8');
const CODE_MAP = README.slice(README.indexOf('## How the code is organised'), README.indexOf('## Limits'));
const INSIDE_APP = CODE_MAP.slice(CODE_MAP.indexOf('### Inside `src/app/`'), CODE_MAP.indexOf('### What happens when a reader marks a word'));

/** Everything a text sets in code marks: file names, folders, commands. */
const inCodeMarks = (text: string): string[] => [...text.matchAll(/`([^`\n]+)`/g)].map(([, inside = '']) => inside);

/** The paths into the repository's own folders that a text names, such as "src/reader/" or "e2e/README.md". */
const pathsIn = (text: string): string[] => inCodeMarks(text).filter((name) => /^(src|tests|e2e|tools|scripts|docs|\.github)\/[\w./-]*$/.test(name));

/** The files named without their folder ("taps.ts"), as the section about src/app names them. */
const bareFilesIn = (text: string): string[] => inCodeMarks(text).filter((name) => /^[\w-]+\.tsx?$/.test(name));

const APP_FOLDERS = ['src/app', 'src/app/components'];

describe('the description of the code in the README', () => {
  it('names every folder in src', () => {
    const folders = readdirSync('src', { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => `src/${name}/`);
    expect(folders.length).toBeGreaterThan(10);
    expect(folders.filter((folder) => !CODE_MAP.includes(`\`${folder}\``)), 'Add these folders to the table in README.md').toEqual([]);
  });

  it('names only files and folders that exist', () => {
    const paths = pathsIn(README);
    expect(paths.length).toBeGreaterThan(20);
    expect(paths.filter((path) => !existsSync(path)), 'README.md names these, but they are gone').toEqual([]);
  });

  it('names only files of src/app that are there', () => {
    const files = bareFilesIn(INSIDE_APP);
    expect(files.length).toBeGreaterThan(20);
    expect(files.filter((file) => !APP_FOLDERS.some((folder) => existsSync(`${folder}/${file}`))), 'README.md names these, but they are gone').toEqual([]);
  });
});

describe('the guides that everyone working on HiLight is sent to', () => {
  const guides = [...readFileSync('CLAUDE.md', 'utf8').matchAll(/\]\((docs\/[\w-]+\.md)\)/g)].map(([, path = '']) => path);

  it('are found in CLAUDE.md', () => {
    expect(guides.length).toBeGreaterThan(5);
  });

  // What the tests write (e2e/.artifacts) is there only after a run.
  it.each(['CLAUDE.md', 'e2e/README.md', ...guides])('%s names only files and folders that exist', (guide) => {
    const gone = pathsIn(readFileSync(guide, 'utf8')).filter((path) => !path.includes('/.artifacts/') && !existsSync(path));
    expect(gone, `${guide} names these, but they are gone`).toEqual([]);
  });
});
