// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { BROKEN_INSIDE, COULD_NOT_OPEN, NOT_AN_EPUB, PACKED_ODDLY, whyNotOpened } from '../src/app/open-errors';

describe('why a book did not open (R16 D2)', () => {
  it('names the reason and what to do', () => {
    expect(whyNotOpened(new Error('Not an epub: the file is not a zip archive'))).toBe(NOT_AN_EPUB);
    expect(whyNotOpened(new Error('not a zip archive: an entry lies past the end of the file'))).toBe(NOT_AN_EPUB);
    expect(whyNotOpened(new Error('Not an epub: META-INF/container.xml is missing'))).toBe(BROKEN_INSIDE);
    expect(whyNotOpened(new Error('Not an epub: the spine lists no readable sections'))).toBe(BROKEN_INSIDE);
    expect(whyNotOpened(new Error('OEBPS/a.xhtml uses compression method 12, which is not supported'))).toBe(PACKED_ODDLY);
    expect(whyNotOpened(new TypeError('x is undefined'))).toBe(COULD_NOT_OPEN);
    expect(whyNotOpened('odd')).toBe(COULD_NOT_OPEN);
  });
});
