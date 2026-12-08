import { describe, expect, it, vi } from 'vitest';
import { articleFor, factsFor, headFactsFromSectionHtml } from '../src/dictionary/head-facts';

/** A language section of a Wiktionary page as the MediaWiki API answers it (saved 8 Dec 2026). */
async function saved(name: string): Promise<unknown> {
  const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
  return JSON.parse(readFileSync(`tests/fixtures/word-history/${name}.json`, 'utf8'));
}
const section = (html: string) => ({ parse: { text: { '*': `<div class="mw-parser-output">${html}</div>` } } });

describe("a noun's head facts from its Wiktionary page (WP4)", () => {
  it("reads each headword line's gender and plural under its part of speech", async () => {
    const all = headFactsFromSectionHtml(await saved('es-hacer'));
    expect(factsFor(all, 'Verb')).toEqual({ partOfSpeech: 'Verb', genders: [], plural: null, hanja: null });
    expect(factsFor(all, 'noun')).toEqual({ partOfSpeech: 'Noun', genders: ['m'], plural: 'haceres', hanja: null });
  });

  it("reads a German plural and a Korean word's hanja after their italic labels", () => {
    const de = section(
      '<div class="mw-heading mw-heading3"><h3>Noun</h3></div><p><span class="headword-line"><strong class="Latn headword" lang="de">Ausnahme</strong>&#160;<span class="gender"><abbr title="feminine gender">f</abbr></span> (<i>genitive</i> <b>Ausnahme</b>, <i>plural</i> <b class="Latn form-of lang-de p-form-of">Ausnahmen</b>)</span></p>',
    );
    expect(headFactsFromSectionHtml(de)).toEqual([{ partOfSpeech: 'Noun', genders: ['f'], plural: 'Ausnahmen', hanja: null }]);
    const ko = section('<h3>Noun</h3><p><span class="headword-line"><strong class="Kore headword" lang="ko">후회</strong> (<i>hanja</i> <b class="Kore" lang="ko"><a>後悔</a></b>)</span></p>');
    expect(headFactsFromSectionHtml(ko)[0]?.hanja).toBe('後悔');
  });

  it('gives the article a learner is taught, and none for two genders', () => {
    expect(articleFor('es', 'casa', ['f'])).toBe('la');
    expect(articleFor('es', 'mar', ['m', 'f'])).toBeNull();
    expect(articleFor('fr', 'arbre', ['m'])).toBe('l’');
    expect(articleFor('it', 'studente', ['m'])).toBe('lo');
    expect(articleFor('it', 'libro', ['m'])).toBe('il');
    expect(articleFor('de', 'Haus', ['n'])).toBe('das');
    expect(articleFor('nl', 'huis', ['n'])).toBe('het');
    expect(articleFor('nb', 'jente', ['f'])).toBe('ei');
    expect(articleFor('ja', '家', ['n'])).toBeNull();
  });
});
