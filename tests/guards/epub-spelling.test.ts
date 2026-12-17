// @vitest-environment node
/**
 * The book format is written EPUB everywhere a reader sees it, since 17 Dec 2026 (docs/interface-text.md, #1052): the
 * reference pane's drop line and the start page's "Where HiLight comes from" still said "epub" after that pass. This
 * looks at the components' text, not comments, console messages or file names (".epub").
 */
import { describe, expect, it } from 'vitest';

const COMPONENTS: Readonly<Record<string, string>> = import.meta.glob<string>('../../src/app/components/**/*.tsx', { query: '?raw', import: 'default', eager: true });

const COMMENT = /^\s*(\/\/|\*|\/\*|\{\/\*)/;
const LOWER = /[ (]epub\b/;

describe('the book format in reader text', () => {
  it('is written EPUB in the components', () => {
    const lower = Object.entries(COMPONENTS).flatMap(([file, text]) =>
      text.split('\n').flatMap((line, i) => (!COMMENT.test(line) && !line.includes('console.') && LOWER.test(line) ? [`${file.replace('../../', '')}:${i + 1}`] : [])),
    );
    expect(Object.keys(COMPONENTS).length).toBeGreaterThan(50);
    expect(lower).toEqual([]);
  });
});
