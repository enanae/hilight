// @vitest-environment node
/**
 * Reader text is written once, read by hand and then kept, not left as a draft. Until 17 Dec 2026 about 55 places in
 * src were still marked "Placeholder text, for the writer" from the 1 Dec builds (design check H1), and nothing showed
 * which strings had never had their writing pass. New text goes through the phrase-checking thread before it merges,
 * so no such mark is needed: this fails while any is left.
 */
import { describe, expect, it } from 'vitest';

/**
 * The mark in any of the ways it was written: "Placeholder text, for the writer", "Plain placeholders, for the writer"
 * (src/translate/files.ts kept that one past the first pass), "for the writer's review".
 */
const MARK = /placeholder text|for the writer/i;

/** Every source file of the app and the site pages, by path, as text. */
const SOURCES: Readonly<Record<string, string>> = import.meta.glob<string>(['../../src/**/*.{ts,tsx}', '../../tools/site-pages/**/*.mjs'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

describe('reader text has had its writing pass', () => {
  it('no source file is marked "Placeholder text" or "for the writer"', () => {
    const marked = Object.entries(SOURCES).flatMap(([file, text]) =>
      text.split('\n').flatMap((line, i) => (MARK.test(line) ? [`${file.replace('../../', '')}:${i + 1}`] : [])),
    );
    expect(marked).toEqual([]);
  });
});
