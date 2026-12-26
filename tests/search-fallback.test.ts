import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetCompounds } from '../src/dictionary/compound-parts';
import { fetchLemmas, lookupWord } from '../src/dictionary/lookup';
import { forgetMisses } from '../src/dictionary/wiktionary-lookup';
import { forgetRemembered } from '../src/dictionary/definition-memory';
import { WIKTIONARY_SOURCE } from '../src/stored-versions';
import { listsForm, SEARCH_LANGUAGES, searchCandidates } from '../src/dictionary/wiktionary-search';
import { putDefinition } from '../src/vocab/db';

vi.mock('../src/vocab/db', () => ({
  getDefinitionFrom: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

const MISSING_PAGE = { error: { code: 'missingtitle', info: "The page you specified doesn't exist." } };

function sectionsAnswer(page: string, lines: [index: string, line: string][]) {
  return {
    parse: { title: page, pageid: 1, sections: lines.map(([index, line]) => ({ toclevel: 1, level: '2', line, number: '1', index, anchor: line })) },
  };
}

function textAnswer(html: string) {
  return { parse: { title: 'a', pageid: 1, text: { '*': `<div class="mw-parser-output">${html}</div>` } } };
}

function searchAnswer(titles: string[]) {
  return { batchcomplete: '', query: { searchinfo: { totalhits: titles.length }, search: titles.map((title) => ({ ns: 0, title })) } };
}

const heading = (level: number, text: string) => `<div class="mw-heading mw-heading${level}"><h${level} id="${text}">${text}</h${level}></div>`;

/** Modelled on the Russian section of the live маленький page: the stressed forms stand in a declension table. */
const MALENKIY_HTML = [
  heading(2, 'Russian'),
  heading(3, 'Adjective'),
  '<p><span class="headword-line"><strong class="Cyrl headword" lang="ru">ма́ленький</strong></span></p>',
  '<ol><li>small, little</li><li>young</li></ol>',
  heading(4, 'Declension'),
  '<div class="NavFrame"><div class="NavContent"><table class="inflection-table"><tr><th>prepositional</th><td><span lang="ru">о ма́леньком</span></td><td>о ма́ленькой</td></tr></table></div></div>',
].join('\n');

/** A page that uses the form only in a quotation under a definition. */
const QUOTING_HTML = [
  heading(2, 'Russian'),
  heading(3, 'Noun'),
  '<p><span class="headword-line"><strong class="Cyrl headword" lang="ru">мальчик</strong></span></p>',
  '<ol><li>boy<dl><dd><div class="h-quotation"><span class="e-quotation">в ма́леньком доме</span></div></dd></dl></li></ol>',
].join('\n');

interface Routes {
  search?: (query: string) => Response;
  sections?: (page: string) => Response;
  text?: (page: string, index: string) => Response;
}

/** The word's own lookups miss (404 and a missing page); the search and the found page answer through the handlers. */
function routeFetch(routes: Routes): void {
  fetchMock.mockReset().mockImplementation(async (input, init) => {
    if (init?.signal?.aborted) throw new DOMException('aborted', 'AbortError');
    const url = new URL(String(input));
    const p = url.searchParams;
    let res: Response | undefined;
    if (url.pathname.startsWith('/api/rest_v1/page/definition/')) res = jsonResponse({ title: 'Not found' }, 404);
    else if (p.get('list') === 'search') res = routes.search?.(p.get('srsearch') ?? '');
    else if (p.get('prop') === 'sections') res = routes.sections?.(p.get('page') ?? '') ?? jsonResponse(MISSING_PAGE);
    else if (p.get('prop') === 'text') res = routes.text?.(p.get('page') ?? '', p.get('section') ?? '');
    if (!res) throw new TypeError('Failed to fetch');
    return res;
  });
}

const searches = () => fetchMock.mock.calls.filter(([input]) => new URL(String(input)).searchParams.get('list') === 'search');

const malenkiy: Routes = {
  search: () => jsonResponse(searchAnswer(['разнохарактерный', 'паюсный', 'хомяк', 'маленький'])),
  sections: (page) => (page === 'маленький' ? jsonResponse(sectionsAnswer(page, [['1', 'Russian']])) : jsonResponse(MISSING_PAGE)),
  text: (page, index) => (page === 'маленький' && index === '1' ? jsonResponse(textAnswer(MALENKIY_HTML)) : jsonResponse(MISSING_PAGE)),
};

beforeEach(() => {
  localStorage.clear();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.mocked(putDefinition).mockReset().mockResolvedValue();
  forgetMisses();
  forgetCompounds();
  forgetRemembered();
});

describe('choosing a search result', () => {
  it('takes the results that start like the word, in order, skipping the word itself and pages that start otherwise', () => {
    const answer = searchAnswer(['разнохарактерный', 'маленьком', 'паюсный', 'маленький', 'малый']);
    expect(searchCandidates(answer, 'маленьком', 'ru')).toEqual(['маленький', 'малый']);
    expect(searchCandidates(searchAnswer(['паюсный']), 'маленьком', 'ru')).toEqual([]);
    expect(searchCandidates({ error: {} }, 'маленьком', 'ru')).toEqual([]);
  });

  it('finds the form in a table without its stress marks, and not in a quotation', () => {
    const root = (html: string) => new DOMParser().parseFromString(html, 'text/html').body;
    expect(listsForm(root(MALENKIY_HTML), 'маленьком', 'ru')).toBe(true);
    expect(listsForm(root(MALENKIY_HTML), 'маленьк', 'ru')).toBe(false);
    expect(listsForm(root(QUOTING_HTML), 'маленьком', 'ru')).toBe(false);
  });
});

describe('lookupWord through the search', () => {
  it('finds the dictionary form of an inflected form without a page of its own', async () => {
    routeFetch(malenkiy);
    const result = await lookupWord('ru', 'маленьком');
    expect(result).toEqual({
      ok: true,
      entry: {
        word: 'маленький',
        phonetic: '',
        definitions: [
          { partOfSpeech: 'Adjective', text: 'small, little', group: 0 },
          { partOfSpeech: 'Adjective', text: 'young', group: 0 },
        ],
        via: 'search',
      },
    });
    expect(String(searches()[0]?.[0])).toContain(encodeURIComponent('incategory:"Russian lemmas"').replace(/%20/g, '+'));
    expect(putDefinition).toHaveBeenCalledWith('ru', 'маленьком', WIKTIONARY_SOURCE, expect.objectContaining({ word: 'маленький', via: 'search' }));
  });

  it('rejects a page that does not list the form', async () => {
    routeFetch({
      search: () => jsonResponse(searchAnswer(['мальчик'])),
      sections: (page) => (page === 'мальчик' ? jsonResponse(sectionsAnswer(page, [['1', 'Russian']])) : jsonResponse(MISSING_PAGE)),
      text: () => jsonResponse(textAnswer(QUOTING_HTML)),
    });
    expect(await lookupWord('ru', 'маленьком')).toEqual({ ok: false, reason: 'not-found' });
  });

  it('reads the next result when the first that starts like the word only quotes the form, two pages at most', async () => {
    const pages: Record<string, string> = { мальчик: QUOTING_HTML, малыш: QUOTING_HTML, маленький: MALENKIY_HTML };
    const routes = (titles: string[]): Routes => ({
      search: () => jsonResponse(searchAnswer(titles)),
      sections: (page) => (pages[page] ? jsonResponse(sectionsAnswer(page, [['1', 'Russian']])) : jsonResponse(MISSING_PAGE)),
      text: (page) => jsonResponse(textAnswer(pages[page] ?? '')),
    });
    routeFetch(routes(['паюсный', 'мальчик', 'маленький']));
    expect(await lookupWord('ru', 'маленьком')).toMatchObject({ ok: true, entry: { word: 'маленький', via: 'search' } });

    // The first answer is kept for the session too; the second ask starts afresh.
    forgetMisses();
    forgetRemembered();
    routeFetch(routes(['мальчик', 'малыш', 'маленький']));
    expect(await lookupWord('ru', 'маленьком')).toEqual({ ok: false, reason: 'not-found' });
    // Besides the word's own page.
    const read = fetchMock.mock.calls.map(([input]) => new URL(String(input)).searchParams.get('page')).filter((page) => page && page !== 'маленьком');
    expect(new Set(read)).toEqual(new Set(['мальчик', 'малыш']));
  });

  it('rejects a page without a section in the language', async () => {
    routeFetch({
      search: () => jsonResponse(searchAnswer(['маленький'])),
      sections: (page) => jsonResponse(sectionsAnswer(page, [['1', 'Ukrainian']])),
      text: () => jsonResponse(textAnswer(MALENKIY_HTML)),
    });
    expect(await lookupWord('ru', 'маленьком')).toEqual({ ok: false, reason: 'not-found' });
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes('prop=text'))).toBe(false);
  });

  it('does not search in a language outside the list', async () => {
    expect(SEARCH_LANGUAGES.has('it')).toBe(false);
    routeFetch(malenkiy);
    expect(await lookupWord('it', 'zzz')).toEqual({ ok: false, reason: 'not-found' });
    expect(searches()).toHaveLength(0);
  });

  it('sends no second search when the word is asked for again', async () => {
    routeFetch({ search: () => jsonResponse(searchAnswer([])) });
    expect(await lookupWord('ru', 'маленьком')).toEqual({ ok: false, reason: 'not-found' });
    expect(await lookupWord('ru', 'маленьком')).toEqual({ ok: false, reason: 'not-found' });
    expect(searches()).toHaveLength(1);
  });

  it('reports a busy search as a slow answer, and does not remember it as a miss', async () => {
    routeFetch({ search: () => jsonResponse({}, 429) });
    expect(await lookupWord('ru', 'маленьком')).toEqual({ ok: false, reason: 'timeout' });
    routeFetch(malenkiy);
    expect((await lookupWord('ru', 'маленьком')).ok).toBe(true);
  });

  it('stops when the caller aborts', async () => {
    routeFetch(malenkiy);
    const controller = new AbortController();
    controller.abort();
    expect(await lookupWord('ru', 'маленьком', { signal: controller.signal })).toEqual({ ok: false, reason: 'offline' });
    expect(putDefinition).not.toHaveBeenCalled();
    routeFetch(malenkiy);
    expect((await lookupWord('ru', 'маленьком')).ok).toBe(true);
  });

  it('is not used to find dictionary forms for the vocabulary list', async () => {
    routeFetch(malenkiy);
    expect(await fetchLemmas('ru', ['маленьком'])).toEqual(new Map([['маленьком', null]]));
    expect(searches()).toHaveLength(0);
  });
});
