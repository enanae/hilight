import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const STYLES = join(import.meta.dirname, '..', 'src', 'styles');

/**
 * Safari's engine keeps the old value of a custom property taken with `inherit` when the parent's value changes, if the
 * property is registered as not inherited. The text beside an open place was not narrowed on an iPad for that reason
 * (24 Dec 2026), and no test in Chrome could see it.
 */
describe('custom properties', () => {
  it('are never taken from the parent with inherit', () => {
    const taken = readdirSync(STYLES)
      .filter((name) => name.endsWith('.css'))
      .flatMap((name) => [...readFileSync(join(STYLES, name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/--[\w-]+:\s*inherit\b/g)].map((match) => `${name}: ${match[0]}`));
    expect(taken).toEqual([]);
  });
});
