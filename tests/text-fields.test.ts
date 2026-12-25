/**
 * Safari on an iPhone enlarges the whole page when a field with letters under 16 px is tapped (Ane, 25 Dec 2026).
 * The size is set in one place, src/styles/text-fields.css, and checked in every field in a browser
 * (e2e/text-fields.e2e.mjs). These tests keep both true for a field written later.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript module of the browser tests, without types
import { TEXT_FIELDS } from '../e2e/lib/text-fields.mjs';

const APP = join(process.cwd(), 'src/app');
const STYLES = join(process.cwd(), 'src/styles');
const NOT_TYPED_IN = /type="(checkbox|radio|range|file|color|button|submit|reset)"/;

/** The opening tags of the fields a component draws for typing. */
function fieldsIn(source: string): string[] {
  const tags = [...source.matchAll(/^\s*(?:\{.*)?<(input|textarea|select)\b[\s\S]*?\/>/gm)].map(([tag]) => tag);
  return tags.filter((tag) => !NOT_TYPED_IN.test(tag));
}

const components = readdirSync(APP, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.tsx'));
const withFields = components.flatMap((file) => fieldsIn(readFileSync(join(APP, file), 'utf8')).map(() => relative('.', file).replaceAll('\\', '/')));

describe('the fields a reader types in', () => {
  it('are all walked by the browser test and by the iPhone check: a new one gets an entry in e2e/lib/text-fields.mjs', () => {
    const walked = TEXT_FIELDS.map((field: { component: string }) => field.component);
    // A shared part, such as the search field, is walked once in each place that uses it.
    const times = (list: string[], file: string) => list.filter((one) => one === file).length;
    expect([...new Set(walked)].sort()).toEqual([...new Set(withFields)].sort());
    expect(withFields.filter((file) => times(walked, file) < times(withFields, file))).toEqual([]);
  });

  it('are never made editable in another way, which neither the rule nor the walks would find', () => {
    const editable = components.filter((file) => /\bcontentEditable\b\s*=/i.test(readFileSync(join(APP, file), 'utf8')));
    expect(editable).toEqual([]);
  });

  it('leave words of the book as they are typed, whatever the language of the keyboard', () => {
    const corrected = TEXT_FIELDS.filter((field: { bookWords?: boolean; component: string }) => field.bookWords && !fieldsIn(readFileSync(join(APP, field.component), 'utf8')).some((tag) => tag.includes('{...LEARNED_WORD}')));
    expect(corrected).toEqual([]);
  });

  it('have their looks and the size of their letters from text-fields.css alone', () => {
    const FIELD = /(\binput|\btextarea|-field|-input|\.input-full|-search|\.level-name)(:focus[\w-]*)?\s*(,|$)/;
    const LOOKS = /(^|[;\s])(font-size|border[\w-]*|background[\w-]*|box-shadow|outline[\w-]*|padding[\w-]*|height)\s*:/;
    const elsewhere = readdirSync(STYLES)
      .filter((file) => file.endsWith('.css') && file !== 'text-fields.css')
      .flatMap((file) =>
        [...readFileSync(join(STYLES, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
          .map(([, selectors, rules]) => ({ selectors: selectors!.trim(), rules: rules! }))
          .filter(({ selectors, rules }) => FIELD.test(selectors) && LOOKS.test(rules))
          .map(({ selectors }) => `${file}: ${selectors}`),
      );
    expect(elsewhere).toEqual([]);
  });
});
