// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { entryFrom } from '../src/dictionary/wiktionary';
import { sectionsFromPageHtml } from '../src/dictionary/wiktionary-page';

const page = (kind: string, line: string, senses: string[]) => ({
  parse: {
    text: {
      '*': `<div class="mw-parser-output"><h4>${kind}</h4><p><strong class="headword">أقل</strong></p><ol><li><span class="form-of-definition">${line} <span class="form-of-definition-link"><a title="قليل">قليل</a></span></span>:<ol>${senses.map((sense) => `<li>${sense}</li>`).join('')}</ol></li></ol></div>`,
    },
  },
});

const definitions = (html: unknown) => entryFrom(sectionsFromPageHtml(html), 'أقل', () => false, 'ar')?.definitions.map((d) => d.text) ?? [];

describe('a page line that names a word\'s form and gives senses under it', () => {
  it('reads the senses too: أقل is "fewer, less" (23 Dec 2026)', () => {
    expect(definitions(page('Adjective', 'elative degree of', ['fewer, less', 'rarer'])).slice(0, 2)).toEqual(['fewer, less', 'rarer']);
  });

  it('leaves out the forms listed under "inflection of"', () => {
    expect(definitions(page('Verb', 'inflection of', ['third-person dual past active']))).not.toContain('third-person dual past active');
  });
});
