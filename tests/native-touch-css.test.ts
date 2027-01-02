// @vitest-environment node
/**
 * Every box that scrolls keeps its own bounce (src/styles/native-touch.css, part 3): a rule that lets a box scroll
 * either sets overscroll-behavior itself or names its selector in native-touch.css's list. Without it a pull past
 * the box's end reaches the page, which on an iPhone stretched the page and slid the bars down (4 Dec 2026).
 */
import { describe, expect, it, vi } from 'vitest';

// Typed by hand: the project has no @types/node.
const { readdirSync, readFileSync } = await vi.importActual<{ readdirSync(path: string): string[]; readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');

const STYLES = 'src/styles';

type Rule = { file: string; selectors: string[]; body: string };

/** The innermost rules of a stylesheet, comments taken out: a rule inside @media is read as it is. */
function rulesOf(file: string): Rule[] {
  const css = readFileSync(`${STYLES}/${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    file,
    selectors: m[1]!
      .split(/,(?![^(]*\))/)
      .map((s: string) => s.trim().replace(/\s+/g, ' '))
      .filter(Boolean),
    body: m[2]!,
  }));
}

const scrolls = (body: string) => /overflow(-x|-y)?\s*:\s*(auto|scroll)/.test(body);
const contains = (body: string) => /overscroll-behavior(-x|-y)?\s*:/.test(body);

describe('every scroller keeps its own bounce', () => {
  const files = readdirSync(STYLES).filter((f) => f.endsWith('.css'));
  const rules: Rule[] = files.flatMap(rulesOf);
  const listed = new Set(rules.filter((r) => r.file === 'native-touch.css' && contains(r.body)).flatMap((r) => r.selectors));

  it('finds the scrollers it checks', () => {
    expect(rules.filter((r) => scrolls(r.body)).length).toBeGreaterThan(15);
  });

  for (const rule of rules.filter((r) => scrolls(r.body) && !contains(r.body))) {
    it(`${rule.file}: ${rule.selectors.join(', ')}`, () => {
      expect(rule.selectors.filter((s) => !listed.has(s))).toEqual([]);
    });
  }
});

describe("the phone's grey flash on a press", () => {
  it('is taken away once, for the whole app, and by no control for itself', () => {
    // Not on a word of the book either: Safari and Chrome draw the flash over the word panel that comes up on it.
    const setting = readdirSync(STYLES).filter((file) => file.endsWith('.css') && rulesOf(file).some(({ body }) => /tap-highlight-color/.test(body)));
    expect(setting.sort()).toEqual(['native-touch.css']);
  });
});
