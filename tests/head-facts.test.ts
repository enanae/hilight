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
    expect(factsFor(all, 'Verb')).toMatchObject({ partOfSpeech: 'Verb', genders: [], plural: null, hanja: null, partner: null, root: null });
    expect(factsFor(all, 'noun')).toMatchObject({ partOfSpeech: 'Noun', genders: ['m'], plural: 'haceres', hanja: null });
  });

  it("reads a German plural and a Korean word's hanja after their italic labels", () => {
    const de = section(
      '<div class="mw-heading mw-heading3"><h3>Noun</h3></div><p><span class="headword-line"><strong class="Latn headword" lang="de">Ausnahme</strong>&#160;<span class="gender"><abbr title="feminine gender">f</abbr></span> (<i>genitive</i> <b>Ausnahme</b>, <i>plural</i> <b class="Latn form-of lang-de p-form-of">Ausnahmen</b>)</span></p>',
    );
    expect(headFactsFromSectionHtml(de)).toEqual([{ partOfSpeech: 'Noun', genders: ['f'], pluralNoun: false, plural: 'Ausnahmen', hanja: null, partner: null, root: null }]);
    const ko = section('<h3>Noun</h3><p><span class="headword-line"><strong class="Kore headword" lang="ko">후회</strong> (<i>hanja</i> <b class="Kore" lang="ko"><a>後悔</a></b>)</span></p>');
    expect(headFactsFromSectionHtml(ko)[0]?.hanja).toBe('後悔');
  });

  it("reads a Polish verb's aspect partner, a Polish noun's gender and an Arabic root (markup as on the live pages, 8 Dec)", () => {
    const pl = section(
      '<h4>Verb</h4><p><span class="headword-line"><strong class="Latn headword" lang="pl">robić</strong> <span class="gender"><abbr title="imperfective aspect">impf</abbr></span> (<i>perfective</i> <b class="Latn" lang="pl"><a title="zrobić">zrobić</a></b>, <i>frequentative</i> <span>robiwać</span>)</span></p>' +
        '<h4>Noun</h4><p><span class="headword-line"><strong class="Latn headword" lang="pl">dom</strong> <span class="gender"><abbr title="masculine inanimate gender">m inan</abbr></span></span></p>',
    );
    const [verb, noun] = headFactsFromSectionHtml(pl);
    expect(verb).toMatchObject({ genders: [], partner: { aspect: 'perfective', word: 'zrobić' } });
    expect(noun).toMatchObject({ genders: ['m'], partner: null });
    const ar = section(
      '<div class="floatright"><table class="inflection-table"><tbody><tr><th>Root</th></tr><tr><td><span class="Arab" lang="ar"><a href="/wiki/Appendix:Arabic_roots/%D9%83_%D8%AA_%D8%A8" title="Appendix:Arabic roots/ك ت ب">ك ت ب</a></span></td></tr></tbody></table></div>' +
        '<h4>Noun</h4><p><span class="headword-line"><strong class="Arab headword" lang="ar">كِتَاب</strong> <span class="gender"><abbr title="masculine gender">m</abbr></span></span></p>',
    );
    expect(headFactsFromSectionHtml(ar)[0]).toMatchObject({ genders: ['m'], root: 'ك ت ب' });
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

describe('a plural noun with a page of its own (manzanas, 10 Dec 2026)', () => {
  it('reads "f pl" as a feminine plural', () => {
    const es = section(
      '<h3>Noun</h3><p><span class="headword-line"><strong class="headword">manzanas</strong>&nbsp;<span class="gender"><abbr title="feminine gender">f</abbr>&#160;<abbr title="plural number">pl</abbr></span></span></p>',
    );
    expect(headFactsFromSectionHtml(es)[0]).toMatchObject({ genders: ['f'], pluralNoun: true });
  });

  it('gives it the plural article', () => {
    expect(articleFor('es', 'manzanas', ['f'], true)).toBe('las');
    expect(articleFor('es', 'libros', ['m'], true)).toBe('los');
    expect(articleFor('pt', 'casas', ['f'], true)).toBe('as');
    expect(articleFor('fr', 'arbres', ['m'], true)).toBe('les');
    expect(articleFor('it', 'libri', ['m'], true)).toBe('i');
    expect(articleFor('it', 'studenti', ['m'], true)).toBe('gli');
    expect(articleFor('it', 'case', ['f'], true)).toBe('le');
    expect(articleFor('de', 'Häuser', ['n'], true)).toBe('die');
    expect(articleFor('nb', 'jenter', ['f'], true)).toBeNull();
  });
});
