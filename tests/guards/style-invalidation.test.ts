// @vitest-environment node
/**
 * Keeps out the style rules that made Chrome restyle every element under an element a :has() rule looks at, the
 * book's whole chapter included, whenever anything changed there (21 Dec 2026: 15,000 elements as a Finnish word was
 * marked or its panel closed, 0.4 to 0.9 s on a phone slowed four times):
 *
 * - "* + *" or "* ~ *": the same elements are ":not(:first-child)" (wrap it in :where() to keep the weight);
 * - a :has() inside :not() whose argument goes on to a sibling ("+" or "~"): say "not chosen" the positive way;
 * - a :has() with no element before it, at the start of a selector: name the elements it is asked of;
 * - a :has() that decides about every element under it (".a:has(.b) *"): give .a a class instead (29 Dec 2026: opening a
 *   word took three times as long);
 * - "+ :not(.a)" or "~ :not(.a)": every element but one kind, after a sibling: name the elements it is for (30 Dec 2026:
 *   a tap on a word took twice as long);
 * - "[style*=...]" inside :has(): asked again whenever any element's inline style changes, anywhere on the page: give the
 *   element an attribute or a class (30 Dec 2026: each such change took 0.6 ms, not 0.015).
 */
import { describe, expect, it } from 'vitest';

/** Every style file's text, by its path from the repository's root. */
const STYLES: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../../src/**/*.css', { query: '?raw', import: 'default', eager: true })).map(([path, text]) => [
    path.replace('../../', ''),
    text,
  ]),
);

/** Each selector of each rule, comments left out. */
function selectors(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...text.matchAll(/([^{}]+)\{/g)]
    .map((match) => match[1]!.trim())
    .filter((selector) => !selector.startsWith('@'))
    .flatMap(splitTopLevel);
}

/** A selector list split at its top-level commas. */
function splitTopLevel(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    if (list[i] === '(') depth++;
    else if (list[i] === ')') depth--;
    else if (list[i] === ',' && depth === 0) {
      parts.push(list.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(list.slice(start).trim());
  return parts;
}

/** The arguments of every :not() in the selector, nested ones too. */
function notArguments(selector: string): string[] {
  const found: string[] = [];
  for (let at = selector.indexOf(':not('); at >= 0; at = selector.indexOf(':not(', at + 1)) {
    let depth = 0;
    for (let i = at + 4; i < selector.length; i++) {
      if (selector[i] === '(') depth++;
      else if (selector[i] === ')' && --depth === 0) {
        found.push(selector.slice(at + 5, i));
        break;
      }
    }
  }
  return found;
}

export function costlyForStyleChanges(selector: string): string | null {
  if (/\*\s*[+~]\s*\*/.test(selector)) return '"* + *" or "* ~ *"';
  if (/[+~]\s*:not\(/.test(selector)) return '"+ :not()" or "~ :not()" with no element named';
  if (notArguments(selector).some((argument) => argument.includes(':has(') && /\)\s*[+~]/.test(argument))) return ':has() inside :not() going on to a sibling';
  if (/:has\([^)]*\[style/.test(selector)) return ':has() that asks for an inline style';
  if (/^:has\(/.test(selector)) return 'a :has() with no element before it';
  if (/:has\(.*\)\s.*(?<![\w)\]-])\*$/.test(selector)) return 'a :has() that decides about every element under it';
  return null;
}

describe('style rules', () => {
  it('names the patterns', () => {
    expect(costlyForStyleChanges('.a > * + *')).not.toBeNull();
    expect(costlyForStyleChanges('.r > button:not(:is(.on, :has(> input:checked)) + *)')).not.toBeNull();
    expect(costlyForStyleChanges(':has(.x) ~ .y')).not.toBeNull();
    expect(costlyForStyleChanges(".a:has(> .b[style*='--c'])")).not.toBeNull();
    expect(costlyForStyleChanges('.a:has(.b) :is(.c, .d) *')).not.toBeNull();
    expect(costlyForStyleChanges('.a > .b + :not(.c)')).not.toBeNull();
    expect(costlyForStyleChanges('.a > .b + .d:not(.c)')).toBeNull();
    expect(costlyForStyleChanges('.a:has(.b) .c')).toBeNull();
    expect(costlyForStyleChanges('.a:has(> .b + *)')).toBeNull();
    expect(costlyForStyleChanges('.a > :where(:not(:first-child))')).toBeNull();
    expect(costlyForStyleChanges('.x:not(:has(.y)) .z')).toBeNull();
  });

  it('makes no change on the page restyle everything under it', () => {
    expect(Object.keys(STYLES).length).toBeGreaterThan(20);
    const found = Object.entries(STYLES).flatMap(([path, css]) =>
      selectors(css).flatMap((selector) => {
        const why = costlyForStyleChanges(selector);
        return why ? [`${path}: ${selector.slice(0, 100)} (${why})`] : [];
      }),
    );
    expect(found).toEqual([]);
  });
});
