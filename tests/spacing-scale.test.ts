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
 * A few are off the rules on purpose, mostly the insides of small drawings: each file may keep the ones it has
 * (ON_PURPOSE below). A file that now has fewer fails too, so that its number comes down here and stays down.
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

/** How many declarations each file has off the rules, on purpose. Lower a number when a file loses some; never raise one. */
const ON_PURPOSE: Record<string, number> = {
  'definition-popup.css': 2,
  'fix-tab.css': 1,
  'footline.css': 1,
  'help.css': 2,
  'level-band.css': 1,
  'level-ring.css': 1,
  'message-line.css': 2,
  'practice-band.css': 2,
  'practice-sessions.css': 1,
  'running-head.css': 2,
  'settings-book.css': 6,
  'settings-rows.css': 1,
  'settings-words-and-data.css': 2,
  'start-screen.css': 11,
  'text-fields.css': 1,
  'vertical-text.css': 1,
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
      expect({ name, count: found.length, found: found.length > (ON_PURPOSE[name] ?? 0) ? found : [] }).toEqual({ name, count: ON_PURPOSE[name] ?? 0, found: [] });
    });
  }
});
