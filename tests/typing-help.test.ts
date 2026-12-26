// @vitest-environment node
/**
 * On 25 Dec 2026, 1 of the 11 text fields told the phone's keyboard not to correct what was typed, though three of them
 * take words of the language being learned. Now every field says what is typed in it (typing-help.ts), and this fails
 * when a new field does not.
 */
import { describe, expect, it, vi } from 'vitest';

// Typed by hand: the project has no @types/node.
const { readdirSync, readFileSync } = await vi.importActual<{
  readdirSync(path: string, options: { recursive: true; encoding: 'utf8' }): string[];
  readFileSync(path: string, encoding: 'utf8'): string;
}>('node:fs');

const APP = 'src/app';
const NOT_TYPED_IN = /type="(checkbox|radio|file|range)"/;
const SAYS_WHAT_IS_TYPED = /\{\.\.\.(LEARNED_WORD|OWN_WORDS|WEB_ADDRESS)\}/;
const OWN_CHOICE = /\s(dir|autocomplete|autocorrect|autocapitalize|spellcheck)=/i;

/** The opening tag of each field, up to its own `/>`; a field holds no other tag. */
const fields = readdirSync(APP, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.tsx'))
  .flatMap((file) => {
    const code = readFileSync(`${APP}/${file}`, 'utf8');
    return [...code.matchAll(/<(?:input|textarea)\s[\s\S]*?\/>/g)].map(([tag]) => ({ file, tag }));
  })
  .filter(({ tag }) => !NOT_TYPED_IN.test(tag));

describe('every text field says what is typed in it', () => {
  it('finds the fields it checks', () => {
    expect(fields.length).toBeGreaterThan(10);
  });

  it.each(fields)('$file: the shared choice, and none of its own', ({ tag }) => {
    expect(tag).toMatch(SAYS_WHAT_IS_TYPED);
    expect(tag).not.toMatch(OWN_CHOICE);
  });
});
