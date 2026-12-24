import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const STYLES = join(import.meta.dirname, '..', 'src', 'styles');

/**
 * A browser from before 2022 does not know dvh and svh. It skips such a rule and takes the one before it, but not when
 * the rule holds a var(): the property then has no value at all, and the app was as tall as its text, with Continue
 * reading out of view (24 Dec 2026, Chrome 106). base.css has the two units once, behind a check.
 */
describe("the screen's height", () => {
  it('is always read from --screen-h and --screen-h-small', () => {
    const used = readdirSync(STYLES)
      .filter((name) => name.endsWith('.css') && name !== 'base.css')
      .flatMap((name) => [...readFileSync(join(STYLES, name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/[\d.]+[dsl]vh\b/g)].map((match) => `${name}: ${match[0]}`));
    expect(used).toEqual([]);
  });
});
