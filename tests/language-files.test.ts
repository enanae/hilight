// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import files from '../src/app/language-files.json';

const fs = await vi.importActual<{ statSync(path: string): { size: number }; readdirSync(path: string): string[] }>('node:fs');
const size = (path: string) => fs.statSync(`public/${path}`).size;
const onSite = (folder: string, end: string) =>
  fs
    .readdirSync(`public/${folder}`)
    .filter((name) => name.endsWith(end))
    .map((name) => name.slice(0, 2))
    .sort();

describe('the sizes Settings lists for the smaller language files', () => {
  it('match the files on the site (run node tools/language-files.mjs after rebuilding one)', () => {
    for (const [code, bytes] of Object.entries(files.families)) expect([code, size(`families/${code}.json.gz`)]).toEqual([code, bytes]);
    for (const [code, bytes] of Object.entries(files.words)) expect([code, size(`words/${code}.txt.gz`)]).toEqual([code, bytes]);
  });

  it('name every such file on the site', () => {
    expect(Object.keys(files.families).sort()).toEqual(onSite('families', '.json.gz'));
    expect(Object.keys(files.words).sort()).toEqual(onSite('words', '.txt.gz'));
  });
});
