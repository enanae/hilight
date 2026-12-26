// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import files from '../src/app/language-files.json';
import { dictionaryBuild } from '../src/dictionary/offline-dictionary';

const fs = await vi.importActual<{ statSync(path: string): { size: number }; readdirSync(path: string): string[]; readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
const size = (path: string) => fs.statSync(`public/${path}`).size;
const onSite = (folder: string, end: string) => [
  ...new Set(
    fs
      .readdirSync(`public/${folder}`)
      .filter((name) => name.endsWith(end))
      .map((name) => name.slice(0, 2)),
  ),
].sort();
/** A language's word files, added up: the Chinese counts and the entries that go with them are one download. */
const wordFiles = (code: string) =>
  fs
    .readdirSync('public/words')
    .filter((name) => name === `${code}.txt.gz` || (name.startsWith(`${code}-`) && name.endsWith('.txt.gz')))
    .reduce((sum, name) => sum + size(`words/${name}`), 0);

/** A language's downloadable dictionary: its parts on the site, added up, as its index lists them. */
function dictionaryParts(code: string): number {
  const index = JSON.parse(fs.readFileSync(`public/dictionaries/${code}/index.json`, 'utf8')) as { parts: { file: string }[]; simple?: { file: string }[] };
  return [...index.parts, ...(index.simple ?? [])].reduce((sum, part) => sum + size(`dictionaries/${code}/${part.file}`), 0);
}

describe('the sizes Settings lists for the smaller language files', () => {
  it('match the files on the site (run node tools/language-files.mjs after rebuilding one)', () => {
    for (const [code, bytes] of Object.entries(files.families)) expect([code, size(`families/${code}.json.gz`)]).toEqual([code, bytes]);
    for (const [code, bytes] of Object.entries(files.words)) expect([code, wordFiles(code)]).toEqual([code, bytes]);
    for (const [code, bytes] of Object.entries(files.dictionaries)) expect([code, dictionaryParts(code)]).toEqual([code, bytes]);
  });

  // The app replaces a dictionary stored before a rebuild by the build named here (offline-dictionaries.ts).
  it('name the build of each dictionary on the site', () => {
    for (const code of Object.keys(files.dictionaries)) {
      const index = JSON.parse(fs.readFileSync(`public/dictionaries/${code}/index.json`, 'utf8')) as { parts: { file: string }[]; simple?: { file: string }[] };
      expect([code, dictionaryBuild(index)]).toEqual([code, (files.dictionaryBuilds as Record<string, string>)[code]]);
    }
  });

  it('name every such file on the site', () => {
    expect(Object.keys(files.families).sort()).toEqual(onSite('families', '.json.gz'));
    expect(Object.keys(files.words).sort()).toEqual(onSite('words', '.txt.gz'));
    expect(Object.keys(files.dictionaries).sort()).toEqual(fs.readdirSync('public/dictionaries').filter((name) => !name.includes('.')).sort());
  });
});
