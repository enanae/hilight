// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { sectionNames, sectionsFor } from '../src/dictionary/wiktionary';
import { languageSectionIndex } from '../src/dictionary/wiktionary-page';

const entry = (definition: string, partOfSpeech = 'Adverb') => ({ partOfSpeech, language: '', definitions: [{ definition }] });

describe('a Norwegian book written in Nynorsk', () => {
  it('reads the Nynorsk entry of a word that has no Bokmål entry (ikkje)', () => {
    const answer = { nn: [entry('not')] };
    expect(sectionsFor(answer, 'nb').map((s) => s.definitions)).toEqual([['not']]);
  });

  it('keeps the Bokmål entry first where the word has both (hus)', () => {
    const answer = { nb: [entry('house', 'Noun')], nn: [entry('house (Nynorsk)', 'Noun')] };
    expect(sectionsFor(answer, 'nb').map((s) => s.definitions)).toEqual([['house']]);
  });

  it('reads a Nynorsk entry filed under "other" by its name', () => {
    const answer = { other: [{ ...entry('I'), language: 'Norwegian Nynorsk' }] };
    expect(sectionsFor(answer, 'nb').map((s) => s.definitions)).toEqual([['I']]);
  });

  it('leaves other languages as they were: Swedish never reads a Nynorsk entry', () => {
    expect(sectionsFor({ nn: [entry('not')] }, 'sv')).toEqual([]);
    expect(sectionNames('sv')).toEqual(['Swedish']);
  });

  it('finds the Nynorsk heading on the page when Bokmål has none', () => {
    const sections = (lines: string[]) => ({ parse: { sections: lines.map((line, i) => ({ level: '2', line, index: String(i + 1) })) } });
    expect(languageSectionIndex(sections(['English', 'Norwegian Nynorsk']), sectionNames('nb'))).toBe('2');
    expect(languageSectionIndex(sections(['Norwegian Nynorsk', 'Norwegian Bokmål']), sectionNames('nb'))).toBe('2');
  });
});
