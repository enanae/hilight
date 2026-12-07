import { describe, expect, it } from 'vitest';
import { chapterStartBox, partEndBox } from '../src/reader/section-view';

const hostRule = (box: { host: HTMLElement }) => box.host.shadowRoot?.querySelector('style')?.textContent?.match(/:host \{[^}]*\}/)?.[0] ?? '';

describe('the boxes HiLight puts in the book', () => {
  it('start their lines at the line start even in a justified book, so Chinese is not spread letter by letter (language check of 7 Dec)', () => {
    expect(hostRule(chapterStartBox(document))).toMatch(/text-align: start !important/);
    expect(hostRule(partEndBox(document))).toMatch(/text-align: start !important/);
  });
});
