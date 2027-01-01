import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript module of the browser tests, without types
import { affectedTests, changedPlaces, lineInNewer, mostTelling, namesIn, packRecord } from '../e2e/lib/affected-tests.mjs';

const DIFF = `diff --git a/src/a.ts b/src/a.ts
--- a/src/a.ts
+++ b/src/a.ts
@@ -12,2 +12 @@ function levels() {
-old one
-old two
+new one
@@ -30,0 +30,3 @@
+more
+and more
+still more
diff --git a/src/new.ts b/src/new.ts
new file mode 100644
--- /dev/null
+++ b/src/new.ts
@@ -0,0 +1 @@
+first
`;

const place = (file: string, from: number, text: string[] = []) => ({ file, from, count: 1, newFrom: from, newCount: 1, text });

describe('changedPlaces', () => {
  it('gives the older lines of each change, with the text on both sides', () => {
    const [changed, added, newFile] = changedPlaces(DIFF);
    expect(changed).toEqual({ file: 'src/a.ts', from: 12, count: 2, newFrom: 12, newCount: 1, text: ['old one', 'old two', 'new one'] });
    expect(added).toMatchObject({ file: 'src/a.ts', from: 30, count: 0, newFrom: 30, newCount: 3 });
    expect(newFile).toMatchObject({ file: 'src/new.ts', count: 0 });
  });
});

describe('lineInNewer', () => {
  it('follows a line past what was added and taken away above it', () => {
    const places = changedPlaces(DIFF).filter(({ file }: { file: string }) => file === 'src/a.ts');
    expect(lineInNewer(5, places)).toBe(5);
    expect(lineInNewer(20, places)).toBe(19);
    expect(lineInNewer(31, places)).toBe(33);
  });

  it('takes a line that was itself changed to the start of the change', () => {
    expect(lineInNewer(13, changedPlaces(DIFF).slice(0, 1))).toBe(12);
  });
});

describe('affectedTests', () => {
  const record = packRecord('abc', {
    'fit:one': { seconds: 5, functions: ['src/a.ts:1-90', 'src/a.ts:10-20'] },
    'fit:two': { seconds: 5, functions: ['src/a.ts:1-90'] },
    'sort:three': { seconds: 5, functions: ['src/a.ts:1-90', 'src/b.ts:4-9'] },
  });
  const noCode = new Map<string, string>();
  const idsFor = (places: ReturnType<typeof place>[], codeOf = noCode) => affectedTests(places, record, codeOf).map(({ id }: { id: string }) => id);

  it('takes the tests that run the innermost function around the change', () => {
    expect(idsFor([place('src/a.ts', 12)])).toEqual(['fit:one']);
    expect(idsFor([place('src/a.ts', 40)])).toEqual(['fit:one', 'fit:two', 'sort:three']);
  });

  it('puts a test that few others share a function with before those that run what every test runs', () => {
    expect(idsFor([place('src/a.ts', 40), place('src/b.ts', 5)])[0]).toBe('sort:three');
  });

  it('takes every test of a file when the change is outside its functions', () => {
    expect(idsFor([place('src/b.ts', 1)])).toEqual(['sort:three']);
  });

  it('takes the tests that mention a word whose definition is changed, as a whole word', () => {
    const codeOf = new Map([['fit:one', "look('gerne')"], ['fit:two', "look('ungerne')"]]);
    expect(idsFor([place('src/dictionary/usual-senses/de.txt', 7, ['gerne\tAdverb\tgladly'])], codeOf)).toEqual(['fit:one']);
  });

  it('gives nothing for a file no test runs', () => {
    expect(idsFor([place('src/c.ts', 1)])).toEqual([]);
  });
});

describe('namesIn', () => {
  it('takes the class names of a style', () => {
    expect(namesIn(place('src/styles/a.css', 1, ['.word-panel.open > #sheet { top: 1.5rem; }']))).toEqual(['word-panel', 'open', 'sheet']);
  });
});

describe('mostTelling', () => {
  const secondsOf = (id: string) => (id === 'reading:long' ? 100 : 4);
  const test = (id: string, votes: number) => ({ id, votes });

  it('takes a short test before a long one with as many votes', () => {
    expect(mostTelling([test('reading:long', 1), test('fit:short', 1)], secondsOf, 200)).toEqual(['fit:short', 'reading:long']);
  });

  it('goes on to another file before a second test of the same one', () => {
    expect(mostTelling([test('fit:a', 5), test('fit:b', 5), test('sort:c', 3)], secondsOf, 200)).toEqual(['fit:a', 'sort:c', 'fit:b']);
  });

  it('passes over a test that is too long for the time left', () => {
    expect(mostTelling([test('fit:a', 9), test('reading:long', 90), test('sort:c', 1)], secondsOf, 101)).toEqual(['reading:long']);
    expect(mostTelling([test('fit:a', 90), test('reading:long', 9), test('sort:c', 1)], secondsOf, 60)).toEqual(['fit:a', 'sort:c']);
  });

  it('always takes the first', () => {
    expect(mostTelling([test('reading:long', 1)], secondsOf, 1)).toEqual(['reading:long']);
  });
});
