// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { hashOfContents, reachedFrom, workersBeside, type ModuleLinks } from '../splitting-code-plugin';

const modules: Record<string, ModuleLinks> = {
  read: { code: 'read', importedIds: ['words'], dynamicallyImportedIds: ['pack'] },
  words: { code: 'words', importedIds: ['read'], dynamicallyImportedIds: [] },
  pack: { code: 'pack', importedIds: [], dynamicallyImportedIds: ['list'] },
  list: { code: 'a list', importedIds: [], dynamicallyImportedIds: [] },
  screen: { code: 'screen', importedIds: ['read'], dynamicallyImportedIds: [] },
};
const linksOf = (id: string) => modules[id] ?? null;

describe('the code that splits text into words, as a kept read of a book goes by it (23 Dec 2026)', () => {
  it('is all that reading a book imports, packs and lists loaded later too, and nothing else', () => {
    expect([...reachedFrom(['read'], linksOf).keys()].sort()).toEqual(['list', 'pack', 'read', 'words']);
  });

  it('fails the build for a file that is not there, instead of leaving it out', () => {
    expect(() => reachedFrom(['gone'], linksOf)).toThrow('gone is not in the build');
  });

  it('takes in the workers beside those files, and fails the build for one that was not built', () => {
    const filesIn = (folder: string) => (folder === '/app/src/packs' ? ['pack.ts', 'pack.worker.ts'] : []);
    const read = ['/app/src/packs/pack.ts', '/app/src/read.ts'];
    expect(workersBeside(read, filesIn, ['assets/pack-1.js', 'assets/pack.worker-2.js'])).toEqual(['assets/pack.worker-2.js']);
    expect(() => workersBeside(read, filesIn, ['assets/pack-1.js'])).toThrow('pack.worker.ts is not in the build');
  });

  it('has another hash when any of it changes, and the same in any order', () => {
    expect(hashOfContents(['a', 'b'])).toBe(hashOfContents(['b', 'a']));
    expect(hashOfContents(['a', 'b'])).not.toBe(hashOfContents(['a', 'c']));
  });
});
