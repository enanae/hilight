import { describe, expect, it, vi } from 'vitest';

/**
 * The spacing scale (style guide part 4, "Spacing"; Ane, 10 Dec: "shouldn't there be a set of standards?"). Space
 * between things uses the steps of theme-tokens.css: 2, 4, 6, 8, 12, 16, 20 and 24 px (--space-1 to --space-8,
 * --gap-buttons), and 32 or 48 for the space between a long page's parts. A padding, margin or gap written in px off
 * that scale (10, 14, 18, ...) is a seventh spacing nobody chose.
 *
 * Many were written before the scale was: each file may keep the ones it has (OLD below), never add one. A file that
 * now has fewer fails too, so that its number comes down here and stays down.
 */
const { readFileSync, readdirSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string; readdirSync(path: string): string[] }>('node:fs');

/** The steps, in px. 1 is a hairline's width, as when a border is made up for; 0 is none. */
const SPACING_STEPS = new Set([0, 1, 2, 4, 6, 8, 12, 16, 20, 24, 32, 48]);

const SPACING = /(?:^|[;{\s])((?:padding|margin|gap|row-gap|column-gap|inset|padding-[a-z-]+|margin-[a-z-]+|scroll-padding[a-z-]*))\s*:\s*([^;{}]+)/g;

/** The px values off the scale in one file's paddings, margins and gaps, with the line they are on. */
function offScale(css: string): string[] {
  const found: string[] = [];
  const text = css.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '));
  for (const match of text.matchAll(SPACING)) {
    for (const px of match[2]!.matchAll(/(-?\d*\.?\d+)px/g)) {
      if (SPACING_STEPS.has(Math.abs(Number(px[1])))) continue;
      const line = text.slice(0, match.index).split('\n').length;
      found.push(`${line}: ${match[1]}: ${match[2]!.trim()}`);
    }
  }
  return found;
}

/** How many each file had on 10 Dec 2026 (the largest files were split into smaller ones on 23 Dec, their numbers with them). Lower a number when a file loses some; never raise one. */
const OLD: Record<string, number> = {
  'fix-tab.css': 1,
  'footline.css': 2,
  'help-rows.css': 6,
  'known-share.css': 1,
  'message-line.css': 1,
  'phrase-definition.css': 1,
  'practice-band.css': 2,
  'practice-card.css': 3,
  'practice-start-and-end.css': 4,
  'settings-book.css': 11,
  'settings-details.css': 2,
  'settings-rows.css': 8,
  'settings-text.css': 2,
  'settings-words-and-data.css': 8,
  'sort.css': 18,
  'start-screen.css': 14,
  'upload-area.css': 4,
  'vertical-text.css': 4,
  'vocab-bars.css': 2,
  'vocab-layout.css': 8,
  'vocab-list.css': 5,
  'vocab-panel.css': 8,
  'vocab-word-page.css': 16,
  'word-panel-low.css': 5,
  'word-panel.css': 4,
};

describe('the spacing scale', () => {
  const dir = 'src/styles';
  const files = readdirSync(dir).filter((name) => name.endsWith('.css'));

  it('finds a padding off the scale and lets the steps through', () => {
    expect(offScale('.a { padding: 10px 16px; margin: 0 -8px; gap: var(--space-4); }')).toEqual(['1: padding: 10px 16px']);
    expect(offScale('/* padding: 10px */ .a { gap: 8px }')).toEqual([]);
  });

  for (const name of files) {
    it(`adds no spacing off the scale in ${name}`, () => {
      const found = offScale(readFileSync(`${dir}/${name}`, 'utf8'));
      expect({ name, count: found.length, found: found.length > (OLD[name] ?? 0) ? found : [] }).toEqual({ name, count: OLD[name] ?? 0, found: [] });
    });
  }
});
