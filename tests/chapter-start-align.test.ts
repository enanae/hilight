import { describe, expect, it, vi } from 'vitest';
import { APP_LANGUAGE, appText, chapterStartBox, partEndBox } from '../src/reader/section-view';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
const themeCss = readFileSync('src/styles/book-theme.css', 'utf8');

/** The declarations of the rule whose selector list is exactly `selectors`. */
const rule = (selectors: string) => {
  const at = themeCss.indexOf(`${selectors} {`);
  return at < 0 ? '' : themeCss.slice(at, themeCss.indexOf('}', at));
};

describe("HiLight's own lines in a book page (language check of 7 and 8 Dec)", () => {
  it("are marked as the app's, in English and left to right, whatever the book around them", () => {
    for (const box of [chapterStartBox(document), partEndBox(document)]) {
      expect(box.host.classList.contains('hl-app-text')).toBe(true);
      expect(box.host.lang).toBe(APP_LANGUAGE);
      expect(box.host.dir).toBe('ltr');
    }
    expect(appText(document.createElement('div')).lang).toBe('en');
  });

  it("take one shared rule that resets the book's direction, alignment, spacing, hyphenation and typeface", () => {
    const shared = rule('.hl-app-text,\n:host(.hl-app-text)');
    for (const declaration of [
      'direction: ltr !important',
      'text-align-last: auto !important',
      'letter-spacing: normal !important',
      'word-spacing: normal !important',
      'hyphens: manual !important',
      'font-family: var(--font-ui) !important',
    ]) {
      expect(shared).toContain(declaration);
    }
    // Not justified: a justified Chinese book spread "Opened at 我喜歡看書." letter by letter.
    expect(rule('.hl-app-text:not(button),\n:host(.hl-app-text)')).toContain('text-align: start !important');
  });

  it('carry no alignment of their own: the shared rule is the only one', () => {
    for (const box of [chapterStartBox(document), partEndBox(document)]) {
      const css = box.host.shadowRoot?.querySelector('style')?.textContent ?? '';
      expect(css.slice(css.lastIndexOf(':host {'))).not.toMatch(/text-align/);
    }
  });
});
