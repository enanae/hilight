// @vitest-environment node
// A definition the reader picked is kept as its text. Changing one of HiLight's own texts without saying what it was
// before loses the picks made for it (src/dictionary/reworded-definitions.ts).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { spellingKeyOf } from '../src/text/word-key';
// @ts-expect-error: a plain JavaScript tool, without types
import * as tool from '../tools/reworded-definitions.mjs';

/** What tools/reworded-definitions.mjs gives. */
interface Tool {
  fingerprint(word: string, text: string): string;
  lastVersion(): { version: string; fingerprints: Map<string, string[]> };
  ownDefinitions(): Map<string, Map<string, Set<string>>>;
  rewordedLines(): Map<string, { word: string; before: string; now: string }[]>;
}
const { fingerprint, lastVersion, ownDefinitions, rewordedLines } = tool as Tool;

const today = ownDefinitions();
const lines = rewordedLines();

describe('own definitions whose text has changed', () => {
  it('each text changed or removed since the last version has a line: `node tools/reworded-definitions.mjs` prints those without', () => {
    const without: Record<string, number> = {};
    for (const [language, before] of lastVersion().fingerprints) {
      const known = new Set<string>();
      for (const [word, texts] of today.get(language) ?? []) for (const text of texts) known.add(fingerprint(word, text));
      for (const line of lines.get(language) ?? []) known.add(fingerprint(line.word, line.before));
      const missing = before.filter((text) => !known.has(text)).length;
      if (missing > 0) without[language] = missing;
    }
    expect(without).toEqual({});
  });

  it('each line leads from a text the word no longer has to one it has', () => {
    const wrong: string[] = [];
    for (const [language, ofLanguage] of lines) {
      const seen = new Set<string>();
      for (const { word, before, now } of ofLanguage) {
        const texts = today.get(language)?.get(word) ?? new Set();
        const key = `${language} ${word}: ${before}`;
        if (!before || texts.has(before) || (now !== '' && !texts.has(now)) || seen.has(key)) wrong.push(`${key} -> ${now}`);
        seen.add(key);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('no text is both before and now for the same word: a pick would go back and forth', () => {
    const both: string[] = [];
    for (const [language, ofLanguage] of lines) {
      const before = new Set(ofLanguage.map((line) => `${spellingKeyOf(line.word, language)}\t${line.before}`));
      for (const { word, now } of ofLanguage) if (before.has(`${spellingKeyOf(word, language)}\t${now}`)) both.push(`${language} ${word}: ${now}`);
    }
    expect(both).toEqual([]);
  });

  it('are compared with the version before this one, or this one (docs/releasing.md, step 6)', () => {
    const [current, before] = [...readFileSync('docs/release-notes.md', 'utf8').matchAll(/^## HiLight (\S+)$/gmu)].map(([, version]) => version);
    expect([current, before]).toContain(lastVersion().version);
  });
});
