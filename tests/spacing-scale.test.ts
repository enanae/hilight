import { describe, expect, it, vi } from 'vitest';

/**
 * The spacing rules (style guide part 4, "Spacing"; Ane, 10 Dec: "shouldn't there be a set of standards?", and 25 Dec:
 * "ensure we don't have a million different cases").
 *
 * Between two things (a margin or a gap) there are four steps, one per job: 4 px for parts of one thing, 8 for rows of
 * a group and for buttons, 16 between groups, 24 between a page's sections (--gap-parts, --gap-rows, --gap-groups,
 * --gap-sections), and 32 or 48 for the parts of a long page. Inside one thing (a padding) the in-between steps 2, 6, 12
 * and 20 are allowed too. Until 25 Dec this test let the in-between steps through everywhere, and half the space between
 * things used them.
 *
 * Many were written before the rules: each file may keep the ones it has (OLD below), never add one. A file that
 * now has fewer fails too, so that its number comes down here and stays down.
 */
const { readFileSync, readdirSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string; readdirSync(path: string): string[] }>('node:fs');

/** The steps, in px. 1 is a hairline's width, as when a border is made up for; 0 is none. */
const BETWEEN_THINGS = new Set([0, 1, 4, 8, 16, 24, 32, 48]);
const INSIDE_A_THING = new Set([...BETWEEN_THINGS, 2, 6, 12, 20]);
const PX_PER_REM = 16;

const SPACING = /(?:^|[;{\s])((?:padding|margin|gap|row-gap|column-gap|inset|padding-[a-z-]+|margin-[a-z-]+|scroll-padding[a-z-]*))\s*:\s*([^;{}]+)/g;

/** What each spacing token of theme-tokens.css is, in px. */
const TOKENS = new Map([...readFileSync('src/styles/theme-tokens.css', 'utf8').matchAll(/^ {2}(--(?:space|gap)-[a-z0-9-]+): ([\d.]+)(px|rem);/gm)].map((match) => [match[1]!, inPx(match[2]!, match[3]!)]));

function inPx(amount: string, unit: string): number {
  return Math.abs(Number(amount)) * (unit === 'rem' ? PX_PER_REM : 1);
}

/** The spacing off the rules in one file's paddings, margins and gaps, with the line it is on. */
function offScale(css: string): string[] {
  const found: string[] = [];
  const text = css.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '));
  for (const match of text.matchAll(SPACING)) {
    const [, property, value] = match;
    const steps = /^(margin|gap|row-gap|column-gap)/.test(property!) ? BETWEEN_THINGS : INSIDE_A_THING;
    const written = [...value!.matchAll(/(-?\d*\.?\d+)(px|rem)/g)].map((match) => inPx(match[1]!, match[2]!));
    const named = [...value!.matchAll(/var\((--(?:space|gap)-[a-z0-9-]+)/g)].map((match) => TOKENS.get(match[1]!) ?? 0);
    if ([...written, ...named].every((px) => steps.has(px))) continue;
    const line = text.slice(0, match.index).split('\n').length;
    found.push(`${line}: ${property}: ${value!.trim()}`);
  }
  return found;
}

/** How many declarations off the rules each file had on 25 Dec 2026. Lower a number when a file loses some; never raise one. */
const OLD: Record<string, number> = {
  'base.css': 1,
  'book-theme.css': 25,
  'buttons.css': 1,
  'contents.css': 4,
  'copies.css': 7,
  'definition-popup.css': 6,
  'dialogs.css': 1,
  'diary.css': 14,
  'fix-tab.css': 8,
  'footline.css': 8,
  'grammar-pattern.css': 1,
  'help-rows.css': 6,
  'help.css': 11,
  'ink-pill.css': 1,
  'known-share.css': 3,
  'language-pack.css': 1,
  'level-band.css': 7,
  'level-ring.css': 1,
  'loading.css': 1,
  'message-line.css': 11,
  'panel-frame.css': 1,
  'panel-tap-hint.css': 2,
  'phrase-definition.css': 2,
  'phrase-panel.css': 1,
  'place-tabs.css': 2,
  'practice-answers.css': 2,
  'practice-band.css': 4,
  'practice-card.css': 6,
  'practice-definition.css': 2,
  'practice-sessions.css': 4,
  'practice-start-and-end.css': 13,
  'practice.css': 1,
  'running-head.css': 8,
  'scrollbars-and-narrow-screens.css': 2,
  'settings-book.css': 16,
  'settings-details.css': 9,
  'settings-levels.css': 1,
  'settings-rows.css': 22,
  'settings-text.css': 6,
  'settings-words-and-data.css': 15,
  'shared-parts.css': 4,
  'slip.css': 2,
  'sort.css': 41,
  'start-screen.css': 32,
  'upload-area.css': 4,
  'vertical-text.css': 8,
  'vocab-bars.css': 3,
  'vocab-layout.css': 15,
  'vocab-list.css': 10,
  'vocab-panel.css': 17,
  'vocab-word-page.css': 31,
  'word-corrections.css': 1,
  'word-family.css': 5,
  'word-panel-details.css': 2,
  'word-panel-low.css': 7,
  'word-panel.css': 10,
};

describe('the spacing scale', () => {
  const dir = 'src/styles';
  const files = readdirSync(dir).filter((name) => name.endsWith('.css'));

  it('finds a padding off the scale and lets the steps through', () => {
    expect(offScale('.a { padding: 10px 16px; margin: 0 -8px; gap: var(--space-4); }')).toEqual(['1: padding: 10px 16px']);
    expect(offScale('.a { padding: 12px var(--space-5); gap: 12px; margin-top: var(--space-5); }')).toEqual(['1: gap: 12px', '1: margin-top: var(--space-5)']);
    expect(offScale('.a { gap: var(--gap-rows) var(--gap-groups); }')).toEqual([]);
    expect(offScale('/* padding: 10px */ .a { gap: 8px }')).toEqual([]);
  });

  for (const name of files) {
    it(`adds no spacing off the scale in ${name}`, () => {
      const found = offScale(readFileSync(`${dir}/${name}`, 'utf8'));
      expect({ name, count: found.length, found: found.length > (OLD[name] ?? 0) ? found : [] }).toEqual({ name, count: OLD[name] ?? 0, found: [] });
    });
  }
});
