import { ENDPOINT_PAUSE_MS, endpointPaused, resumeEndpoint } from '../src/dictionary/definition-endpoint';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { customUrl, parseCustom } from '../src/dictionary/custom';
import { compoundSplits } from '../src/dictionary/compounds';
import { lacksLemmaDefinitions, reflexiveFirst } from '../src/dictionary/lemma-definitions';
import { forgetCompounds } from '../src/dictionary/compound-parts';
import { fetchLemmas, lookupWord } from '../src/dictionary/lookup';
import { forgetRemembered } from '../src/dictionary/definition-memory';
import { WIKTIONARY_SOURCE } from '../src/stored-versions';
import { useGrammarSenses } from '../src/dictionary/grammar-senses';
import { getDictionarySetting, setDictionarySetting } from '../src/dictionary/settings';
import { fallbackForms } from '../src/dictionary/fallback-forms';
import { entryFrom, lemmaDefinitionsOfItsKind, lemmaOf, sectionsFor, splitAtLaterLabels, wiktionaryPageUrl, withoutEmptyNotes, wiktionaryUrl, readableDefinition, readableMeasureWords, withoutPointers } from '../src/dictionary/wiktionary';
import { forgetMisses } from '../src/dictionary/wiktionary-lookup';
import { seeSections, seeTarget } from '../src/dictionary/wiktionary-see';
import type { Definition, DictionaryEntry } from '../src/types';
import { limiter } from '../src/limiter';
import {
  isSplitPage,
  languageSectionIndex,
  pageSectionsUrl,
  sectionsFromPageHtml,
  sectionTextUrl,
  subpageFor,
  subpagesUrl,
} from '../src/dictionary/wiktionary-page';
import { getDefinitionFrom, putDefinition } from '../src/vocab/db';
import { setFormTable } from '../src/forms/registry';

/** An entry as the cache gives it back: kept under the current Wiktionary key. */
const kept = (entry: DictionaryEntry) => ({ entry, source: WIKTIONARY_SOURCE });

// These tests read the dictionary's own answers, so HiLight's definitions of common grammar words (grammar-senses.ts) stay out.
for (const language of ['ar', 'da', 'de', 'en', 'es', 'fi', 'fr', 'hi', 'id', 'it', 'ja', 'nb', 'nl', 'pl', 'pt', 'ru', 'sv', 'tr', 'uk', 'vi', 'zh']) {
  useGrammarSenses(language, '');
}

vi.mock('../src/vocab/db', () => ({
  getDefinitionFrom: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

const SETTINGS_KEY = 'hilight-dict-settings';

const libroResponse = {
  es: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'a <b>book</b>' }, { definition: 'a volume' }] }],
};

const formOfResponse = {
  es: [
    {
      partOfSpeech: 'Verb',
      definitions: [
        {
          definition:
            'third-person plural future of <span class="form-of-definition-link"><a href="#">desaparecer</a></span>',
        },
      ],
    },
  ],
};

const parseWiktionary = (data: unknown, language: string, word: string) => entryFrom(sectionsFor(data, language), word);
const lemmaFrom = (data: unknown, language: string, word: string) => lemmaOf(sectionsFor(data, language), word);

const MISSING_PAGE = { error: { code: 'missingtitle', info: "The page you specified doesn't exist." } };

/** A sections answer listing level-2 headings; an empty index marks the generated footer of a split page. */
function sectionsAnswer(page: string, lines: [index: string, line: string][]) {
  return {
    parse: {
      title: page,
      pageid: 1,
      sections: lines.map(([index, line]) => ({ toclevel: 1, level: '2', line, number: '1', index, anchor: line })),
    },
  };
}

function textAnswer(html: string) {
  return { parse: { title: 'a', pageid: 1, text: { '*': `<div class="mw-content-ltr mw-parser-output" lang="en" dir="ltr">${html}</div>` } } };
}

const heading = (level: number, text: string) =>
  `<div class="mw-heading mw-heading${level}"><h${level} id="${text.replace(/ /g, '_')}">${text}</h${level}><span class="mw-editsection">[<a href="#">edit</a>]</span></div>`;

/** Modelled on the Spanish section of the live "a/languages M to Z" page. */
const SPANISH_A_HTML = [
  heading(2, 'Spanish'),
  heading(3, 'Pronunciation'),
  '<ul><li>IPA: <span class="IPA">/a/</span></li></ul>',
  heading(3, 'Etymology 1'),
  heading(4, 'Letter'),
  '<p><span class="headword-line"><strong class="Latn headword" lang="es">a</strong></span></p>',
  '<ol><li><span class="use-with-mention">The first letter of the Spanish alphabet.</span></li></ol>',
  heading(3, 'Etymology 2'),
  heading(4, 'Preposition'),
  '<p><span class="headword-line"><strong class="Latn headword" lang="es">a</strong></span></p>',
  '<ol>',
  '<li><a href="/wiki/to">to</a>',
  '<dl><dd><div class="h-usage-example"><i class="e-example">Ven <b>a</b> la casa.</i><dl><dd><span class="e-translation">Come home.</span></dd></dl></div></dd></dl>',
  '<ul><li><div class="citation-whole"><span class="cited-source">1605, Cervantes</span><dl><dd>Tenia en su casa vna ama</dd></dl></div></li></ul></li>',
  '<li><a href="/wiki/by">by</a></li>',
  '<li><style data-mw-deduplicate="TemplateStyles:r1">.mw-parser-output .x{color:red}</style><a href="/wiki/at">at</a></li>',
  '<li>personal a</li>',
  '</ol>',
  heading(5, 'Derived terms'),
  '<ul><li><a href="/wiki/a_la">a la</a></li></ul>',
  heading(3, 'Etymology 3'),
  heading(4, 'Verb'),
  '<p><span class="headword-line"><strong class="Latn headword" lang="es">a</strong></span></p>',
  '<ol><li><span class="form-of-definition use-with-mention">third-person singular present indicative of <span class="form-of-definition-link"><i class="Latn mention" lang="es"><a href="/wiki/haber#Spanish">haber</a></i></span></span></li></ol>',
].join('\n');

const SPANISH_A_DEFINITIONS = [
  { partOfSpeech: 'Preposition', text: 'to', group: 0 },
  { partOfSpeech: 'Preposition', text: 'by', group: 0 },
  { partOfSpeech: 'Preposition', text: 'at', group: 0 },
  { partOfSpeech: 'Preposition', text: 'personal a', group: 0 },
  { partOfSpeech: 'Verb', text: 'third-person singular present indicative of haber', formOf: true, lemma: 'haber', group: 1 },
];

interface Routes {
  rest?: (word: string) => Response;
  sections?: (page: string) => Response;
  text?: (page: string, index: string) => Response;
  subpages?: (prefix: string) => Response;
}

/** Answer each kind of Wiktionary request with its handler; a request without one fails as offline. */
function routeFetch(routes: Routes): void {
  fetchMock.mockReset().mockImplementation(async (input) => {
    const url = new URL(String(input));
    const p = url.searchParams;
    let res: Response | undefined;
    if (url.pathname.startsWith('/api/rest_v1/page/definition/')) {
      res = routes.rest?.(decodeURIComponent(url.pathname.split('/').pop() ?? ''));
    } else if (p.get('list') === 'allpages') {
      res = routes.subpages?.(p.get('apprefix') ?? '');
    } else if (p.get('prop') === 'sections') {
      res = routes.sections?.(p.get('page') ?? '');
    } else if (p.get('prop') === 'text') {
      res = routes.text?.(p.get('page') ?? '', p.get('section') ?? '');
    }
    if (!res) throw new TypeError('Failed to fetch');
    return res;
  });
}

const requested = (kind: 'rest' | 'api') =>
  fetchMock.mock.calls.map(([input]) => String(input)).filter((u) => u.includes(kind === 'rest' ? '/rest_v1/' : '/w/api.php'));

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  localStorage.clear();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.mocked(getDefinitionFrom).mockReset().mockResolvedValue(null);
  vi.mocked(putDefinition).mockReset().mockResolvedValue();
  forgetMisses();
  resumeEndpoint();
  forgetCompounds();
  forgetRemembered();
});

describe('wiktionary parsing', () => {
  it('builds the definition URL with the word encoded', () => {
    expect(wiktionaryUrl('año')).toBe('https://en.wiktionary.org/api/rest_v1/page/definition/a%C3%B1o');
  });

  it('leaves out the Translingual section the endpoint files under English (ISO codes for "the")', () => {
    const the = {
      en: [
        { partOfSpeech: 'Symbol', language: 'Translingual', definitions: [{ definition: 'ISO 639-3 language code for Chitwania Tharu.' }] },
        { partOfSpeech: 'Article', language: 'English', definitions: [{ definition: 'Used before a noun.' }] },
      ],
    };
    const sections = sectionsFor(the, 'en');
    expect(sections.map((s) => s.partOfSpeech)).toEqual(['Article']);
    expect(sectionsFor({ en: [the.en[0]] }, 'en')).toEqual([]);
  });

  it('reads a plain entry and strips HTML', () => {
    expect(parseWiktionary(libroResponse, 'es', 'libro')).toEqual({
      word: 'libro',
      phonetic: '',
      definitions: [
        { partOfSpeech: 'Noun', text: 'a book', group: 0 },
        { partOfSpeech: 'Noun', text: 'a volume', group: 0 },
      ],
    });
  });

  it('leaves out the CSS that Wiktionary embeds in a definition', () => {
    const data = {
      en: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'The early part of the day. <style>.mw-parser-output .x{color:red}</style>' }] }],
    };
    expect(parseWiktionary(data, 'en', 'morning')?.definitions[0]?.text).toBe('The early part of the day.');
  });

  it("leaves out editors' maintenance notes, such as a request to delete the sense", () => {
    // As the endpoint answers for 妖怪, shortened.
    const definition =
      '<a rel="mw:WikiLink" href="/wiki/monster" title="monster">monster</a>; <a rel="mw:WikiLink" href="/wiki/spirit" title="spirit">spirit</a>; ' +
      '<span class="maintenance-line" about="#mwt9" typeof="mw:Transclusion">(<span id="rfd-sense-notice-zh-"></span>Should we ' +
      '<a rel="mw:WikiLink" href="/wiki/Wiktionary:Requests_for_deletion/CJK#妖怪" title="Wiktionary:Requests for deletion/CJK">delete</a> this sense?)</span>' +
      '<link rel="mw:PageProp/Category" href="./Category:Requests_for_deletion_in_Chinese_entries" about="#mwt9"> ' +
      '<a rel="mw:WikiLink" href="/wiki/goblin" title="goblin">goblin</a>';
    const data = { zh: [{ partOfSpeech: 'Noun', definitions: [{ definition }] }] };
    expect(parseWiktionary(data, 'zh', '妖怪')?.definitions[0]?.text).toBe('monster; spirit; goblin');
  });

  it('sets the lemma of a form-of entry', () => {
    const entry = parseWiktionary(formOfResponse, 'es', 'desaparecerán');
    expect(entry?.lemma).toBe('desaparecer');
    expect(entry?.definitions[0]?.text).toBe('third-person plural future of desaparecer');
  });

  // Wiktionary's own markup, cut down (4 Dec 2026): a form-of line that also says what the word means.
  const formOf = (form: string, link: string, after = '') =>
    `<span class="form-of-definition use-with-mention">${form} of <span class="form-of-definition-link"><i class="Latn mention" lang="es"><a href="/wiki/${link}">${link}</a></i>${after}</span></span>`;

  it('takes a meaning set off by a semicolon beside a form as the word\'s own, with no dictionary form ("le" is not "él")', () => {
    const data = { es: [{ partOfSpeech: 'Pronoun', definitions: [{ definition: `to him, for him; ${formOf('dative', 'él')}` }, { definition: `to her, for her; ${formOf('dative', 'ella')}` }] }] };
    const entry = parseWiktionary(data, 'es', 'le');
    expect(entry?.lemma).toBeUndefined();
    expect(entry?.definitions.filter((d) => !d.formOf).map((d) => d.text)).toEqual(['to him, for him', 'to her, for her']);
    expect(entry?.definitions.filter((d) => d.formOf).map((d) => d.text)).toEqual(['to him, for him; dative of él', 'to her, for her; dative of ella']);
    expect(entry?.definitions.some((d) => d.lemma)).toBe(false);
  });

  it('takes a meaning after the form ("lo") and the gloss Wiktionary gives with the linked word ("hay")', () => {
    const lo = { es: [{ partOfSpeech: 'Pronoun', definitions: [{ definition: `${formOf('accusative', 'él')} and usted (when referring to a man); him, you (formal), it, that` }] }] };
    expect(parseWiktionary(lo, 'es', 'lo')?.definitions[0]?.text).toBe('him, you (formal), it, that');
    const hay = { es: [{ partOfSpeech: 'Verb', definitions: [{ definition: formOf('third-person singular present indicative', 'haber', ' <span class="mention-gloss-paren">(</span><span class="mention-gloss-double-quote">“</span><span class="mention-gloss">there is, there are</span><span class="mention-gloss-double-quote">”</span><span class="mention-gloss-paren">)</span>') }] }] };
    const entry = parseWiktionary(hay, 'es', 'hay');
    expect(entry?.definitions[0]).toEqual({ partOfSpeech: 'Verb', text: 'there is, there are', group: 0 });
    expect(entry?.lemma).toBeUndefined();
  });

  it("puts a verb's meaning given beside a noun made from it after the noun's own (ضَوْء is light, not to shine; 18 Dec)", () => {
    const gloss = (text: string) => ` <span class="mention-gloss-paren">(</span><span class="mention-gloss-double-quote">“</span><span class="mention-gloss">${text}</span><span class="mention-gloss-double-quote">”</span><span class="mention-gloss-paren">)</span>`;
    const light = { ar: [{ partOfSpeech: 'Noun', definitions: [{ definition: formOf('verbal noun', 'ضَاءَ', gloss('to shine')) }, { definition: 'light' }] }] };
    expect(parseWiktionary(light, 'ar', 'ضوء')?.definitions.filter((d) => !d.formOf).map((d) => d.text)).toEqual(['light', 'to shine']);
    // With no meaning of its own, the verb's is still given.
    const alone = { ar: [{ partOfSpeech: 'Noun', definitions: [{ definition: formOf('verbal noun', 'ضَاءَ', gloss('to shine')) }] }] };
    expect(parseWiktionary(alone, 'ar', 'ضوء')?.definitions[0]?.text).toBe('to shine');
  });

  it('takes the words before a form-of part as the meaning, not the linked word\'s gloss (walk of 6 Dec)', () => {
    const gloss = ' <span class="mention-gloss-paren">(</span><span class="mention-gloss">brother</span><span class="mention-gloss-paren">)</span>';
    const hermana = { es: [{ partOfSpeech: 'Noun', definitions: [{ definition: `sister; ${formOf('female equivalent', 'hermano', gloss)}` }] }] };
    const entry = parseWiktionary(hermana, 'es', 'hermana');
    expect(entry?.definitions[0]?.text).toBe('sister');
    expect(entry?.lemma).toBeUndefined();
    const abuela = { es: [{ partOfSpeech: 'Noun', definitions: [{ definition: `grandmother, ${formOf('female equivalent', 'abuelo')}` }] }] };
    expect(parseWiktionary(abuela, 'es', 'abuela')?.definitions[0]?.text).toBe('grandmother');
  });

  it('takes a meaning after a colon or in brackets beside a form, keeping its own brackets (first-page check of 8 Dec)', () => {
    const mir = { de: [{ partOfSpeech: 'Pronoun', definitions: [{ definition: `${formOf('dative', 'ich')}: me, to me:` }] }] };
    expect(parseWiktionary(mir, 'de', 'mir')?.definitions[0]?.text).toBe('me, to me');
    const bleibt = { de: [{ partOfSpeech: 'Verb', definitions: [{ definition: `${formOf('third-person singular present', 'bleiben')}; (he/she/it/one) stays/remains` }] }] };
    expect(parseWiktionary(bleibt, 'de', 'bleibt')?.definitions[0]?.text).toBe('(he/she/it/one) stays/remains');
  });

  it('keeps a word its own when a line only points to another word, listed after its meanings (日, Stufe; first-page check of 8 Dec)', () => {
    const hi = { ja: [{ partOfSpeech: 'Noun', definitions: [{ definition: `${formOf('short for', '日曜日')}: Sunday` }] }, { partOfSpeech: 'Noun', definitions: [{ definition: 'the sun' }, { definition: 'a day' }] }] };
    const entry = entryFrom(sectionsFor(hi, 'ja'), '日', undefined, 'ja');
    expect(entry?.lemma).toBeUndefined();
    expect(entry?.definitions.filter((d) => !d.formOf).map((d) => d.text)).toEqual(['the sun', 'a day', 'Sunday']);
    const stufe = { de: [{ partOfSpeech: 'Noun', definitions: [{ definition: `${formOf('clipping of', 'Jahrgangsstufe')}` }, { definition: 'step, tread' }] }] };
    expect(parseWiktionary(stufe, 'de', 'Stufe')?.definitions[0]?.text).toBe('step, tread');
    // An inflection listed first still makes the word that one's form ("era": ser before the noun era).
    const era = { es: [{ partOfSpeech: 'Verb', definitions: [{ definition: formOf('first/third-person singular imperfect indicative', 'ser') }] }, { partOfSpeech: 'Noun', definitions: [{ definition: 'era, age' }] }] };
    expect(parseWiktionary(era, 'es', 'era')?.lemma).toBe('ser');
    // So does the stem of a verb: it is no meaning, and खेल shows the verb's "to play" where it is the verb (26 Dec 2026).
    const khel = { hi: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'game' }] }, { partOfSpeech: 'Verb', definitions: [{ definition: formOf('stem', 'खेलना') }] }] };
    expect(parseWiktionary(khel, 'hi', 'खेल')?.definitions.filter((d) => !d.formOf).map((d) => d.text)).toEqual(['game']);
    // A pointer that gives the meaning keeps its place among the entry's meanings: moto is "motorcycle", then "milestone" (10 Dec).
    const moto = { es: [{ partOfSpeech: 'Noun', definitions: [{ definition: `${formOf('clipping of', 'motocicleta')}; motorcycle` }] }, { partOfSpeech: 'Noun', definitions: [{ definition: 'milestone' }] }] };
    expect(entryFrom(sectionsFor(moto, 'es'), 'moto', undefined, 'es')?.definitions.filter((d) => !d.formOf).map((d) => d.text)).toEqual(['motorcycle', 'milestone']);
    // A word with nothing but a pointer is still that word's other spelling (いる: 居る).
    const iru = { ja: [{ partOfSpeech: 'Verb', definitions: [{ definition: formOf('alternative spelling of', '居る') }] }] };
    expect(entryFrom(sectionsFor(iru, 'ja'), 'いる', undefined, 'ja')?.lemma).toBe('居る');
    // A spelling note written as a description (no form-of class) names the word too: Flußpferd is Flusspferd's old
    // spelling, so its meaning comes from Flusspferd, not from the note (first-page check of 14 Dec).
    const note =
      '<span class="use-with-mention">Formerly standard spelling of <i class="Latn mention" lang="de"><a rel="mw:WikiLink" href="/wiki/Flusspferd#German" title="Flusspferd">Flusspferd</a></i> which was deprecated in the spelling reform of 1996.</span>';
    const flusspferd = { de: [{ partOfSpeech: 'Noun', definitions: [{ definition: note }] }] };
    const parsed = parseWiktionary(flusspferd, 'de', 'Flußpferd');
    expect(parsed?.lemma).toBe('Flusspferd');
    expect(parsed?.definitions[0]?.formOf).toBe(true);
    // A description that only mentions a word is still a definition of its own.
    const pas = { fr: [{ partOfSpeech: 'Adverb', definitions: [{ definition: '<span class="use-with-mention">The most common adverb of negation, typically translating as <i class="mention"><a>not</a></i></span>' }] }] };
    expect(parseWiktionary(pas, 'fr', 'pas')?.lemma).toBeUndefined();
  });

  it("puts an editor's note on a word's use after its meanings, and marks it (lo, first-page check of 14 Dec)", () => {
    const lo = {
      es: [
        { partOfSpeech: 'Pronoun', definitions: [{ definition: 'If le or les precedes lo, la, los, or las in a clause, it is replaced with se.' }, { definition: 'him, it' }] },
        { partOfSpeech: 'Article', definitions: [{ definition: 'the (neuter)' }] },
      ],
    };
    const parsed = entryFrom(sectionsFor(lo, 'es'), 'lo', undefined, 'es');
    expect(parsed?.definitions.map((d) => d.text)).toEqual(['him, it', 'the (neuter)', 'If le or les precedes lo, la, los, or las in a clause, it is replaced with se.']);
    expect(parsed?.definitions[2]?.note).toBe(true);
    // A sense spelled like the word stays where it is: French table is "table" first (re-measure of 14 Dec).
    const table = { fr: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'table' }, { definition: 'table of a stringed instrument' }] }] };
    expect(entryFrom(sectionsFor(table, 'fr'), 'table', undefined, 'fr')?.definitions[0]?.text).toBe('table');
    // A gloss written as a sentence is still a meaning: Turkish çırpmak, "To quickly shake a carpet, a rug etc."
    const cirpmak = { tr: [{ partOfSpeech: 'Verb', definitions: [{ definition: 'To quickly shake a carpet, a rug etc.' }, { definition: 'To steal.' }] }] };
    expect(entryFrom(sectionsFor(cirpmak, 'tr'), 'çırpmak', undefined, 'tr')?.definitions[0]?.note).toBeUndefined();
    const ei = { fi: [{ partOfSpeech: 'Verb', definitions: [{ definition: 'The negative verb or negation verb; not, be not, do not, etc.' }] }, { partOfSpeech: 'Noun', definitions: [{ definition: 'a no' }] }] };
    expect(entryFrom(sectionsFor(ei, 'fi'), 'ei', undefined, 'fi')?.definitions[0]?.text).toMatch(/^The negative verb/);
    // English entries are written as such sentences: they stay meanings.
    const dog = { en: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'A mammal kept as a pet.' }, { definition: 'a dull person' }] }] };
    expect(entryFrom(sectionsFor(dog, 'en'), 'dog', undefined, 'en')?.definitions[0]?.note).toBeUndefined();
  });

  it("narrows a form's dictionary-form definitions to the form's part of speech (will: wollen's verb, not its adjective)", () => {
    const will: DictionaryEntry = { word: 'will', phonetic: '', lemma: 'wollen', definitions: [{ partOfSpeech: 'Verb', text: 'first/third-person singular present of wollen', formOf: true, lemma: 'wollen' }] };
    const wollen = [
      { partOfSpeech: 'Adjective', text: 'wool; woolen, woollen' },
      { partOfSpeech: 'Verb', text: 'to want; to wish' },
    ];
    expect(lemmaDefinitionsOfItsKind(will, wollen).map((d) => d.text)).toEqual(['to want; to wish']);
    // Nothing of its kind: all of them, rather than none.
    expect(lemmaDefinitionsOfItsKind({ ...will, definitions: [{ ...will.definitions[0]!, partOfSpeech: 'Participle' }] }, wollen)).toHaveLength(2);
  });

  it('gives a noun made from a verb the verb\'s definitions, though it is a noun itself (تخويف "frightening", 27 Dec 2026)', () => {
    const frightening: DictionaryEntry = { word: 'تخويف', phonetic: '', lemma: 'خوف', definitions: [{ partOfSpeech: 'Noun', text: 'verbal noun of خَوَّفَ (ḵawwafa) (form II)', formOf: true, lemma: 'خوف' }] };
    const fear = [
      { partOfSpeech: 'Noun', text: 'fear' },
      { partOfSpeech: 'Verb', text: 'to frighten' },
    ];
    expect(lemmaDefinitionsOfItsKind(frightening, fear).map((d) => d.text)).toEqual(['to frighten']);
  });

  it('points a form of two words to the common one, and puts a letter after the other parts of speech (walk of 6 Dec)', () => {
    const vive = { es: [{ partOfSpeech: 'Verb', definitions: [{ definition: `${formOf('inflection', 'vivar')}:` }, { definition: `${formOf('inflection', 'vivir')}:` }] }] };
    expect(entryFrom(sectionsFor(vive, 'es'), 'vive', (lemma) => lemma === 'vivir')?.lemma).toBe('vivir');
    expect(parseWiktionary(vive, 'es', 'vive')?.lemma).toBe('vivar');
    const y = { es: [{ partOfSpeech: 'Letter', definitions: [{ definition: 'The twenty-sixth letter of the Spanish alphabet' }] }, { partOfSpeech: 'Conjunction', definitions: [{ definition: 'and' }] }] };
    expect(parseWiktionary(y, 'es', 'y')?.definitions[0]?.text).toBe('and');
  });

  it('puts a kana syllable after the other parts of speech, so で reads as the particle (language check of 7 Dec)', () => {
    const de = {
      ja: [
        { partOfSpeech: 'Syllable', definitions: [{ definition: 'The hiragana syllable で (de).' }] },
        { partOfSpeech: 'Particle', definitions: [{ definition: 'at, in' }] },
      ],
    };
    expect(parseWiktionary(de, 'ja', 'で')?.definitions.map((d) => d.text)).toEqual(['at, in', 'The hiragana syllable で (de).']);
  });

  it('keeps a plain form-of line as a pointer to its dictionary form', () => {
    const data = { es: [{ partOfSpeech: 'Noun', definitions: [{ definition: formOf('plural', 'casa') }] }] };
    const entry = parseWiktionary(data, 'es', 'casas');
    expect(entry?.lemma).toBe('casa');
    expect(entry?.definitions).toEqual([{ partOfSpeech: 'Noun', text: 'plural of casa', formOf: true, lemma: 'casa', group: 0 }]);
  });

  it('keeps every definition of every part of speech, so the one a sentence needs is never cut, up to 40', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ definition: `d${i}` }));
    const data = {
      en: [
        { partOfSpeech: 'Noun', definitions: many(5) },
        { partOfSpeech: 'Verb', definitions: many(5) },
        { partOfSpeech: 'Adjective', definitions: many(40) },
      ],
    };
    const entry = parseWiktionary(data, 'en', 'x');
    expect(entry?.definitions).toHaveLength(40);
    expect(entry?.definitions.filter((d) => d.partOfSpeech === 'Noun')).toHaveLength(5);
  });

  it('takes Bokmål entries from "other" by language name', () => {
    const data = {
      other: [
        { language: 'Danish', partOfSpeech: 'Noun', definitions: [{ definition: 'danish sense' }] },
        { language: 'Norwegian Bokmål', partOfSpeech: 'Noun', definitions: [{ definition: 'bokmål sense' }] },
      ],
    };
    expect(parseWiktionary(data, 'nb', 'bok')?.definitions).toEqual([{ partOfSpeech: 'Noun', text: 'bokmål sense', group: 0 }]);
  });

  it('returns null when the response only has another language', () => {
    expect(parseWiktionary(libroResponse, 'fr', 'libro')).toBeNull();
    expect(parseWiktionary({ other: [{ language: 'Danish', definitions: [{ definition: 'x' }] }] }, 'nb', 'x')).toBeNull();
    expect(parseWiktionary('nonsense', 'es', 'libro')).toBeNull();
  });

  it('names the lemma, the word itself, or null', () => {
    expect(lemmaFrom(formOfResponse, 'es', 'desaparecerán')).toBe('desaparecer');
    expect(lemmaFrom(libroResponse, 'es', 'libro')).toBe('libro');
    expect(lemmaFrom(libroResponse, 'fr', 'libro')).toBeNull();
  });

  it('keeps one line for each verb an Arabic form belongs to, without its readings', async () => {
    // The live answer for يفخر, with the glossary links reduced to their text.
    const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
    const yafkhar: unknown = JSON.parse(readFileSync('tests/fixtures/wiktionary-ar-yafkhar.json', 'utf8'));
    const entry = parseWiktionary(yafkhar, 'ar', 'يفخر');
    expect(entry?.definitions).toEqual([
      { partOfSpeech: 'Verb', text: 'inflection of فَخَرَ (faḵara)', formOf: true, lemma: 'فخر', group: 0 },
      { partOfSpeech: 'Verb', text: 'inflection of فَخِرَ (faḵira)', formOf: true, lemma: 'فخر', group: 0 },
    ]);
    // The page the link leads to, without vowel marks, so that the lookup of the meaning finds it.
    expect(entry?.lemma).toBe('فخر');
  });

  it('keeps every dictionary-form definition when those of the form\'s kind are only form lines (first-page check: im, in)', () => {
    const im: DictionaryEntry = { word: 'im', phonetic: '', lemma: 'in', definitions: [{ partOfSpeech: 'Contraction', text: 'contraction of in + dem', formOf: true, lemma: 'in' }] };
    const inDefinitions: Definition[] = [
      { partOfSpeech: 'Preposition', text: 'in, inside' },
      { partOfSpeech: 'Contraction', text: 'contraction of in + den', formOf: true, lemma: 'in' },
    ];
    expect(lemmaDefinitionsOfItsKind(im, inDefinitions)).toEqual(inDefinitions);
  });

  it('offers the meanings of the word a pointer line names, after the word\'s own (first-page check: gerne, gern)', async () => {
    const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
    const gerne: unknown = JSON.parse(readFileSync('tests/fixtures/wiktionary-de-gerne.json', 'utf8'));
    const entry = parseWiktionary(gerne, 'de', 'gerne');
    expect(entry?.lemma).toBeUndefined();
    expect(entry?.seeAlso).toBe('gern');
  });

  it('leads an Arabic form to its dictionary form\'s page when that starts with a hamza letter (first-page check, 8 Dec 2026)', async () => {
    // The live answer for يريد: "inflection of أَرَادَ", whose page is أراد. Taking every mark off the link text alone
    // dropped the hamza too (اراد), so the vowelled text was asked for and had no page.
    const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
    const yurid: unknown = JSON.parse(readFileSync('tests/fixtures/wiktionary-ar-yurid.json', 'utf8'));
    expect(parseWiktionary(yurid, 'ar', 'يريد')?.lemma).toBe('أراد');
  });

  it('gives the vocabulary list the same dictionary form as the popup', async () => {
    const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
    const yafkhar: unknown = JSON.parse(readFileSync('tests/fixtures/wiktionary-ar-yafkhar.json', 'utf8'));
    const slova = {
      ru: [
        {
          partOfSpeech: 'Noun',
          definitions: [
            {
              definition:
                'genitive singular of <span class="form-of-definition-link"><i class="Cyrl mention" lang="ru"><a href="/wiki/слово#Russian" title="слово">сло́во</a></i></span>',
            },
          ],
        },
      ],
    };
    for (const [data, language, word, lemma] of [
      [yafkhar, 'ar', 'يفخر', 'فخر'],
      [slova, 'ru', 'сло́ва', 'слово'],
    ] as const) {
      expect(parseWiktionary(data, language, word)?.lemma).toBe(lemma);
      expect(lemmaFrom(data, language, word)).toBe(lemma);
    }
  });

  it('does not take "Definitions" for a part of speech', () => {
    const data = { zh: [{ partOfSpeech: 'Definitions', definitions: [{ definition: 'to learn' }] }] };
    expect(parseWiktionary(data, 'zh', '学')?.definitions).toEqual([{ partOfSpeech: '', text: 'to learn', group: 0 }]);
  });
});

describe('wiktionary page parsing', () => {
  it('builds MediaWiki API URLs that allow cross-origin requests', () => {
    expect(pageSectionsUrl('año')).toBe(
      'https://en.wiktionary.org/w/api.php?action=parse&page=a%C3%B1o&prop=sections&redirects=1&format=json&origin=*',
    );
    expect(sectionTextUrl('a/languages M to Z', '664')).toContain('page=a%2Flanguages+M+to+Z&section=664&prop=text');
    expect(subpagesUrl('a')).toContain('list=allpages&apnamespace=0&apprefix=a%2Flanguages+');
  });

  it('finds the level-2 section of a language by its English name', () => {
    const data = sectionsAnswer('casas', [['1', 'English'], ['22', 'Portuguese'], ['28', 'Spanish']]);
    expect(languageSectionIndex(data, 'Spanish')).toBe('28');
    expect(languageSectionIndex(data, 'French')).toBeNull();
    expect(languageSectionIndex(MISSING_PAGE, 'Spanish')).toBeNull();
  });

  it('only counts level-2 headings', () => {
    const data = sectionsAnswer('x', [['1', 'English']]);
    data.parse.sections.push({ toclevel: 2, level: '3', line: 'Spanish', number: '1.1', index: '2', anchor: 'Spanish' });
    expect(languageSectionIndex(data, 'Spanish')).toBeNull();
  });

  it('recognises a split page and picks the subpage whose range covers the language', () => {
    const split = sectionsAnswer('a', [['1', 'Translingual'], ['19', 'English'], ['', 'More languages']]);
    expect(isSplitPage(split)).toBe(true);
    expect(isSplitPage(sectionsAnswer('casas', [['1', 'English']]))).toBe(false);
    const subpages = {
      query: {
        allpages: [
          { ns: 0, title: 'a/languages A to L' },
          { ns: 0, title: 'a/languages M to Z' },
        ],
      },
    };
    expect(subpageFor(subpages, 'a', 'Spanish')).toBe('a/languages M to Z');
    expect(subpageFor(subpages, 'a', 'Norwegian Bokmål')).toBe('a/languages M to Z');
    expect(subpageFor(subpages, 'a', 'Danish')).toBe('a/languages A to L');
    expect(subpageFor(subpages, 'a', 'Latin')).toBe('a/languages A to L');
    expect(subpageFor({ query: { allpages: [] } }, 'a', 'Spanish')).toBeNull();
  });

  it('reads definitions under part-of-speech headings, without quotations, examples, CSS or the Letter heading', () => {
    const sections = sectionsFromPageHtml(textAnswer(SPANISH_A_HTML));
    expect(sections.map((s) => s.partOfSpeech)).toEqual(['Preposition', 'Verb']);
    const entry = entryFrom(sections, 'a');
    expect(entry?.definitions).toEqual(SPANISH_A_DEFINITIONS);
    expect(entry?.lemma).toBeUndefined();
  });

  it('reads the senses nested under a line of labels only (Polish ziemia: "(Modern Standard Polish)", then "(countable)")', () => {
    const label = (text: string) => `<span class="usage-label-sense"><span class="ib-brac label-brac">(</span><span class="ib-content label-content">${text}</span><span class="ib-brac label-brac">)</span></span>`;
    const html = `${heading(2, 'Polish')}${heading(3, 'Noun')}<p><strong class="headword">ziemia</strong></p><ol><li>${label('Modern Standard Polish')}<ol><li>${label('countable')}<ol><li><a href="/wiki/earth">earth</a> (planet)<dl><dd>Synonym: glob</dd></dl></li><li><a href="/wiki/land">land</a>; country</li></ol></li><li>soil, ground</li></ol></li></ol>`;
    const entry = entryFrom(sectionsFromPageHtml(textAnswer(html)), 'ziemia', undefined, 'pl');
    expect(entry?.definitions.map((d) => d.text)).toEqual(['earth (planet)', 'land; country', 'soil, ground']);
  });

  it('sets the lemma when the first definition is a form-of reference', () => {
    const html = `${heading(2, 'Spanish')}${heading(4, 'Noun')}<p><strong class="headword">casas</strong></p><ol><li><span class="form-of-definition use-with-mention">plural of <span class="form-of-definition-link"><i class="Latn mention" lang="es"><a href="/wiki/casa#Spanish">casa</a></i></span></span></li></ol>`;
    const entry = entryFrom(sectionsFromPageHtml(textAnswer(html)), 'casas');
    expect(entry).toEqual({ word: 'casas', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'plural of casa', formOf: true, lemma: 'casa', group: 0 }], lemma: 'casa' });
  });

  it('keeps every definition of every part of speech from the page, up to 40', () => {
    const list = (n: number) => `<ol>${Array.from({ length: n }, (_, i) => `<li>d${i}</li>`).join('')}</ol>`;
    const html = ['Noun', 'Verb', 'Adjective'].map((pos) => heading(4, pos) + list(5)).join('');
    const entry = entryFrom(sectionsFromPageHtml(textAnswer(html)), 'x');
    expect(entry?.definitions).toHaveLength(15);
    expect(entry?.definitions.filter((d) => d.partOfSpeech === 'Noun')).toHaveLength(5);
  });

  it('reads a Korean Ideophone (살금살금 "stealthily"), and leaves out a Hanja row with nothing after its colon', () => {
    const html = `${heading(4, 'Ideophone')}<ol><li>secretly; stealthily</li></ol>`;
    expect(entryFrom(sectionsFromPageHtml(textAnswer(html)), '살금살금', undefined, 'ko')?.definitions).toEqual([{ partOfSpeech: 'Ideophone', text: 'secretly; stealthily', group: 0 }]);
    const syllable = entryFrom([{ partOfSpeech: 'Syllable', definitions: ['伐: to attack', '閥:', '筏: '] }], '벌', undefined, 'ko');
    expect(syllable?.definitions.map((d) => d.text)).toEqual(['伐: to attack']);
  });

  it('keeps an English word over nested senses as a sense: Thai บ้าน "house:" comes before "village"', () => {
    const html = `${heading(4, 'Noun')}<ol><li>house: <ol><li>place of habitation; residence</li><li>family; household</li></ol></li><li>village</li></ol>`;
    expect(entryFrom(sectionsFromPageHtml(textAnswer(html)), 'บ้าน', undefined, 'th')?.definitions.map((d) => d.text)).toEqual(['house', 'village']);
  });

  it('leaves out a short heading over nested senses, such as "As an auxiliary verb:" under English be', () => {
    const be = entryFrom([{ partOfSpeech: 'Verb', definitions: ['As an auxiliary verb:', 'used to form the passive voice'] }], 'be', undefined, 'en');
    expect(be?.definitions.map((d) => d.text)).toEqual(['used to form the passive voice']);
  });

  it('keeps a heading that defines, without its trailer: little "Small, not large, limited", farmer', () => {
    const little = entryFrom([{ partOfSpeech: 'Adjective', definitions: ['Small, not large, limited, particularly:', 'Not much.'] }], 'little', undefined, 'en');
    expect(little?.definitions.map((d) => d.text)).toEqual(['Small, not large, limited', 'Not much.']);
    const farmer = entryFrom([{ partOfSpeech: 'Noun', definitions: ['Someone or something that farms, as:', 'One who takes taxes'] }], 'farmer', undefined, 'en');
    expect(farmer?.definitions[0]?.text).toBe('Someone or something that farms');
  });

  it('leaves out a heading that names a use, long or short ("Mental senses related to determining…:")', () => {
    const tell = entryFrom([{ partOfSpeech: 'Verb', definitions: ['Mental senses related to determining, reckoning, or perceiving:', 'To count.'] }], 'tell', undefined, 'en');
    expect(tell?.definitions.map((d) => d.text)).toEqual(['To count.']);
  });

  it('reads a Russian Predicative section (должен "must")', () => {
    const html = `${heading(4, 'Predicative')}<ol><li>must, have to</li></ol>`;
    expect(entryFrom(sectionsFromPageHtml(textAnswer(html)), 'должен', undefined, 'ru')?.definitions[0]?.text).toBe('must, have to');
  });

  it('leaves out Wiktionary’s request for a definition, in any language', () => {
    const request = 'This term needs a translation to English. Please help out and add a translation, then remove the text {{rfdef}}.';
    const entry = entryFrom([{ partOfSpeech: 'Noun', definitions: ['news', request] }], '소식', undefined, 'ko');
    expect(entry?.definitions.map((d) => d.text)).toEqual(['news']);
    expect(entryFrom([{ partOfSpeech: 'Noun', definitions: [request] }], 'mot', undefined, 'nb')?.definitions ?? []).toEqual([]);
  });

  it('reads nothing from an error answer', () => {
    expect(sectionsFromPageHtml(MISSING_PAGE)).toEqual([]);
    expect(sectionsFromPageHtml('nonsense')).toEqual([]);
  });
});

describe('fallback forms', () => {
  it('has no rules for most languages', () => {
    expect(fallbackForms('es', 'libro')).toEqual([]);
  });

  it('gives back the r of a Portuguese infinitive clipped before a joined pronoun (pegá-los, mantê-la)', () => {
    expect(fallbackForms('pt', 'pegá')).toEqual(['pegar']);
    expect(fallbackForms('pt', 'mantê')).toEqual(['manter']);
    expect(fallbackForms('pt', 'encontramo')).toEqual(['encontramos']); // encontramo-nos
    expect(fallbackForms('pt', 'perseguí')).toEqual(['perseguir']);
    expect(fallbackForms('pt', 'compô')).toEqual(['compor']);
    expect(fallbackForms('pt', 'casa')).toEqual([]);
  });

  it('strips Arabic vowel marks, then a conjunction, then the article', () => {
    expect(fallbackForms('ar', 'وَالْكِتَابُ')).toEqual(['والكتاب', 'الكتاب', 'كتاب']);
    expect(fallbackForms('ar', 'فالكتاب')).toEqual(['الكتاب', 'كتاب']);
    // تاب (ك as a particle) comes after كتاب, which is found first.
    expect(fallbackForms('ar', 'كـتاب')).toEqual(['كتاب', 'تاب']);
  });

  it('takes a first و or ف for a conjunction only when it carries the conjunction\'s fatha, or no vowel at all (R23 youssef-4)', () => {
    // فِيلٌ "elephant": the ف has a kasra, so it is the word's own letter, not "and" (it was looked up as يل).
    expect(fallbackForms('ar', 'فِيلٌ')).toEqual(['فيل']);
    expect(fallbackForms('ar', 'وُجُوهٌ')).not.toContain('جوه');
    expect(fallbackForms('ar', 'فَقَالَ')).toContain('قال');
    expect(fallbackForms('ar', 'فيل')).toContain('يل');
  });

  it('strips the article after a particle', () => {
    expect(fallbackForms('ar', 'بالكتاب')).toEqual(['كتاب']);
    expect(fallbackForms('ar', 'كالبيت')).toEqual(['بيت']);
    expect(fallbackForms('ar', 'للبيت')).toEqual(['بيت', 'لبيت']);
  });

  it('reads ـني as ـي "my" on a word ending in ن first, and a word with the article as itself first (Arabic starter check, 18 Dec)', () => {
    // ثَمَانِي is ثمان "eight" with its ي, not ثما with ـني "me"; لكني is لكن with ـي.
    expect(fallbackForms('ar', 'ثَمَانِي').slice(0, 3)).toEqual(['ثماني', 'ثمان', 'ثما']);
    expect(fallbackForms('ar', 'لكني')[0]).toBe('لكن');
    // الياباني is ياباني "Japanese", not اليابان "Japan" with ـي; الحملة is حملة "campaign", not الحمل with its ending.
    expect(fallbackForms('ar', 'الياباني')[0]).toBe('ياباني');
    expect(fallbackForms('ar', 'الحملة')[0]).toBe('حملة');
    // وَحْشِيَّةٍ is وحشي "wild" with its feminine ending, not و "and" with حشية.
    expect(fallbackForms('ar', 'وَحْشِيَّةٍ').slice(0, 3)).toEqual(['وحشية', 'وحشي', 'حشية']);
  });

  it('takes a joined pronoun and an ending off an Arabic word, the end before the front (first-page check, 8 Dec 2026)', () => {
    expect(fallbackForms('ar', 'أُخْتِي')).toEqual(['أختي', 'أخت', 'أخة']);
    expect(fallbackForms('ar', 'زَرَافَتَانِ')).toEqual(['زرافتان', 'زرافة']);
    expect(fallbackForms('ar', 'سَعِيدًا')).toEqual(['سعيدا', 'سعيد']);
    expect(fallbackForms('ar', 'صَدِيقَتِي')).toEqual(['صديقتي', 'صديقت', 'صديقة', 'صديق']);
    expect(fallbackForms('ar', 'كَلاَمَهَا')).toEqual(['كلامها', 'كلام', 'لامها', 'لام']);
    expect(fallbackForms('ar', 'وَسَتَدْفَعِينَ')).toEqual(['وستدفعين', 'ستدفعين', 'ستدفع', 'تدفعين', 'تدفع']);
    expect(fallbackForms('ar', 'أَنَّكِ')).toEqual(['أنك', 'أن']);
    expect(fallbackForms('ar', 'مِنِّي')).toEqual(['مني', 'من', 'منى']);
    // A final ى is written ي before a pronoun, and with ـي the two are one doubled ي.
    expect(fallbackForms('ar', 'عَلَيْهِ')).toEqual(['عليه', 'علي', 'على']);
    expect(fallbackForms('ar', 'علي')).toEqual(['عل', 'على']);
    // Printed with its doubled ي, the ى and the pronoun are one: that form first.
    expect(fallbackForms('ar', 'عَلَيَّ')).toEqual(['علي', 'على', 'عل']);
    // A one-letter preposition with only a pronoun is the preposition.
    expect(fallbackForms('ar', 'لَهُمْ')).toEqual(['لهم', 'ل']);
    expect(fallbackForms('ar', 'بِهَا')).toEqual(['بها', 'ب']);
    expect(fallbackForms('ar', 'بِبُطْءٍ')).toEqual(['ببطء', 'بطء']);
  });

  it('puts a numeral Symbol after the word\'s own entries (first-page check: لِ "for" before the twelfth numeral symbol)', () => {
    const sections = [
      { partOfSpeech: 'Symbol', definitions: ['The twelfth numeral symbol of the Arabic alphabet'] },
      { partOfSpeech: 'Preposition', definitions: ['to, for, belonging to'] },
    ];
    expect(entryFrom(sections, 'ل')?.definitions[0]?.text).toBe('to, for, belonging to');
  });

  it('never leaves fewer than 2 letters', () => {
    expect(fallbackForms('ar', 'وب')).toEqual([]);
    expect(fallbackForms('ar', 'الم')).toEqual([]);
    expect(fallbackForms('ar', 'والد')).toEqual(['الد']);
  });

  it('capitalises a German word, since German nouns are written with a capital', () => {
    expect(fallbackForms('de', 'fortschritte')).toEqual(['Fortschritte', 'Fortschritt']);
    expect(fallbackForms('de', 'überlegung')).toEqual(['Überlegung']);
    expect(fallbackForms('de', 'Welt')).toEqual([]);
  });

  it('takes a German noun\'s case or plural ending off (first-page check of 8 Dec: Hases, Flußpferde)', () => {
    expect(fallbackForms('de', 'hases')).toEqual(['Hases', 'Hase', 'Has']);
    expect(fallbackForms('de', 'flußpferdes')).toEqual(['Flußpferdes', 'Flußpferde', 'Flußpferd']);
    expect(fallbackForms('de', 'löwen')).toEqual(['Löwen', 'Löwe', 'Löw']);
    // A stem keeps three letters at least.
    expect(fallbackForms('de', 'see')).toEqual(['See']);
  });

  it.each([
    ['해리는', ['해리']],
    ['돈을', ['돈']],
    ['호그와트에', ['호그와트']],
    ['이모부가', ['이모부']],
    ['마법사의', ['마법사']],
    ['사람들은', ['사람들', '사람']],
    ['아이들이', ['아이들', '아이']],
    ['친구에게', ['친구']],
    ['학교에서', ['학교']],
    ['서울로', ['서울']],
    ['집으로', ['집', '집으']],
    ['책이나', ['책', '책이']],
    ['아이나', ['아이']],
    ['친구을', []],
    ['돈', []],
    ['가', []],
    ['TV를', ['TV']],
  ])('removes one Korean particle that fits the syllable before it: %s', (word, forms) => {
    expect(fallbackForms('ko', word)).toEqual(forms);
  });

  it.each([
    ['연못가에서', ['연못가', '연못']],
    ['연못가', ['연못']],
    ['물속에', ['물속']],
    ['사과', []],
    ['나무들', ['나무']],
  ])('also tries a Korean noun without the noun written onto it, keeping two syllables: %s', (word, forms) => {
    expect(fallbackForms('ko', word)).toEqual(forms);
  });
});

/** Modelled on the Chinese section of the live page 电话. */
const ZH_SEE_HTML = [
  heading(2, 'Chinese'),
  '<table class="wikitable zh-see mw-collapsible mw-collapsed"><tbody><tr><td><b>For pronunciation and definitions of </b>',
  '<span class="Hans" lang="zh"><a href="/wiki/%E7%94%B5#Chinese" title="电">电</a><a href="/wiki/%E8%AF%9D#Chinese" title="话">话</a></span>',
  '<b> – see <span class="Hant" lang="zh"><a href="/wiki/%E9%9B%BB%E8%A9%B1#Chinese" title="電話">電話</a></span> (“<a href="/wiki/telephone" title="telephone">telephone</a>; etc.”).</b>',
  '<br>(<i>This term is the simplified form of</i> <span class="Hant" lang="zh"><a href="/wiki/%E9%9B%BB%E8%A9%B1#Chinese" title="電話">電話</a></span>).</td></tr>',
  '<tr><td class="mw-collapsible-content"><b>Notes:</b><ul><li><a href="https://en.wikipedia.org/wiki/Simplified_Chinese" class="extiw" title="w:Simplified Chinese">Simplified Chinese</a> is mainly used in Mainland China.</li></ul></td></tr></tbody></table>',
].join('');

/** Modelled on the Japanese section of the live page まだ; ja-see-kango renders with the same class. */
const JA_SEE_HTML = [
  heading(2, 'Japanese'),
  '<table class="wikitable ja-see"><tbody><tr><td><b>For pronunciation and definitions of <span lang="ja" class="Jpan">まだ</span> – see the following entries.</b></td></tr>',
  '<tr><td><table><tbody><tr><td><span lang="ja" class="Jpan">【<a href="/wiki/%E6%9C%AA%E3%81%A0#Japanese" title="未だ">未だ</a>】</span></td>',
  '<td><dl><dd><span>[adverb]</span> <a href="/wiki/yet" title="yet">yet</a>, <a href="/wiki/still" title="still">still</a></dd></dl></td></tr></tbody></table></td></tr></tbody></table>',
  '<p><small>(The following entries do not have a page created for them yet: <a href="/w/index.php?title=%E3%83%9E%E3%83%80&amp;action=edit&amp;redlink=1" class="new" title="マダ (page does not exist)">マダ</a>.)</small></p>',
].join('');

/** Modelled on the Japanese section of the live page とまる (8 Dec 2026): two spellings, the second only a pointer. */
const row = (spelling: string, lines: string) =>
  `<tr><td><table><tbody><tr><td><span lang="ja" class="Jpan">【<a href="/wiki/${encodeURIComponent(spelling)}#Japanese" title="${spelling}">${spelling}</a>】</span></td><td><dl>${lines}</dl></td></tr></tbody></table></td></tr>`;
const line = (wordClass: string, html: string) => `<dd><span style="font-size:80%">[${wordClass}]</span> ${html}</dd>`;
const TOMARU_HTML = [
  heading(2, 'Japanese'),
  '<table class="wikitable ja-see"><tbody><tr><td><b>For pronunciation and definitions of <span lang="ja" class="Jpan">とまる</span> – see the following entries.</b></td></tr>',
  row(
    '止まる',
    line('verb', 'to <a href="/wiki/stop">stop</a>, to be stopped') +
      line('verb', '<span class="usage-label-sense">(of a bird or insect)</span> to <a href="/wiki/perch">perch</a>') +
      '<dd><div>Alternative spelling<br><a href="/wiki/x" title="留まる">留まる</a></div></dd>',
  ),
  row('泊まる', line('verb', 'to stay overnight')),
  row('留まる', line('verb', '<span class="form-of-definition use-with-mention">alternative form of <a title="止まる">止まる</a></span>')),
  '</tbody></table>',
].join('');

describe('"see" pointers', () => {
  it('keeps each line of a Japanese box with two or more spellings, named by its spelling, but not lines that only point', () => {
    const sections = seeSections(textAnswer(TOMARU_HTML));
    expect(sections.map((s) => [s.partOfSpeech, s.headword, s.definitions.length])).toEqual([
      ['Verb', '止まる', 2],
      ['Verb', '泊まる', 1],
    ]);
    const entry = entryFrom(sections, 'とまる', undefined, 'ja');
    expect(entry?.definitions.map((d) => d.text)).toEqual(['【止まる】 to stop, to be stopped', '【止まる】 to perch', '【泊まる】 to stay overnight']);
  });

  it('reads every box of a page with several histories, each box of one spelling (やむ)', () => {
    const two = TOMARU_HTML.replace(row('泊まる', line('verb', 'to stay overnight')), '</tbody></table>' + heading(3, 'Etymology 2') + '<table class="wikitable ja-see"><tbody>' + row('泊まる', line('verb', 'to stay overnight')));
    expect(seeSections(textAnswer(two)).map((s) => s.headword)).toEqual(['止まる', '泊まる']);
  });

  it('keeps no lines of a box with one spelling: its page is read instead', () => {
    expect(seeSections(textAnswer(JA_SEE_HTML))).toEqual([]);
  });

  it('reads a Japanese word in kana from its page, where the box is, not from the definition endpoint, which leaves it out', async () => {
    routeFetch({
      rest: () => jsonResponse({ ja: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'a rafter' }] }] }),
      sections: (page) => jsonResponse(sectionsAnswer(page, [['1', 'Japanese']])),
      text: () => jsonResponse(textAnswer(TOMARU_HTML)),
    });
    const result = await lookupWord('ja', 'とまる');
    expect(result.ok && result.entry.definitions.map((d) => d.text)).toContain('【泊まる】 to stay overnight');
    expect(requested('rest')).toEqual([]);
  });

  it('reads the target of a Chinese box from the bold "see" text, past the links to the word\'s own characters', () => {
    expect(seeTarget(textAnswer(ZH_SEE_HTML))).toBe('電話');
    expect(sectionsFromPageHtml(textAnswer(ZH_SEE_HTML))).toEqual([]);
  });

  it('reads the first target of a Japanese box', () => {
    expect(seeTarget(textAnswer(JA_SEE_HTML))).toBe('未だ');
  });

  it('finds none in a section that defines the word, or in an error answer', () => {
    expect(seeTarget(textAnswer(SPANISH_A_HTML))).toBeNull();
    expect(seeTarget(MISSING_PAGE)).toBeNull();
  });
});

describe('custom dictionaries', () => {
  it('fills in the word and language placeholders', () => {
    expect(customUrl('https://d.example/{lang}/{word}', 'es', 'año')).toBe('https://d.example/es/a%C3%B1o');
  });

  it('reads the meanings shape', () => {
    const data = [
      { word: 'run', phonetic: '/rʌn/', meanings: [{ partOfSpeech: 'verb', definitions: [{ definition: 'move fast' }] }] },
    ];
    expect(parseCustom(data, 'run')).toEqual({
      word: 'run',
      phonetic: '/rʌn/',
      definitions: [{ partOfSpeech: 'verb', text: 'move fast' }],
    });
  });

  it('reads the meaning map, flat list, single definition and plain string shapes', () => {
    expect(parseCustom({ meaning: { noun: [{ definition: 'a thing' }] } }, 'w')?.definitions).toEqual([
      { partOfSpeech: 'noun', text: 'a thing' },
    ]);
    expect(parseCustom({ definitions: [{ partOfSpeech: 'adj', text: 'big' }] }, 'w')?.definitions).toEqual([
      { partOfSpeech: 'adj', text: 'big' },
    ]);
    expect(parseCustom({ definition: 'one sense', pronunciation: 'wuh' }, 'w')).toMatchObject({
      word: 'w',
      phonetic: 'wuh',
      definitions: [{ partOfSpeech: '', text: 'one sense' }],
    });
    expect(parseCustom('just text', 'w')?.definitions).toEqual([{ partOfSpeech: '', text: 'just text' }]);
  });

  it('returns null when there are no definitions', () => {
    expect(parseCustom({}, 'w')).toBeNull();
    expect(parseCustom([], 'w')).toBeNull();
    expect(parseCustom({ meanings: [] }, 'w')).toBeNull();
  });
});

describe('dictionary settings', () => {
  it('is null by default', () => {
    expect(getDictionarySetting('es')).toBeNull();
  });

  it('round-trips a custom dictionary in the legacy shape', () => {
    setDictionarySetting('es', { customUrl: 'https://d.example/{word}' });
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '')).toEqual({
      es: { provider: 'custom', urlTemplate: 'https://d.example/{word}' },
    });
    expect(getDictionarySetting('es')).toEqual({ customUrl: 'https://d.example/{word}' });
  });

  it('removes only that language when reset to Wiktionary', () => {
    setDictionarySetting('es', { customUrl: 'https://a/{word}' });
    setDictionarySetting('fr', { customUrl: 'https://b/{word}' });
    setDictionarySetting('es', null);
    expect(getDictionarySetting('es')).toBeNull();
    expect(getDictionarySetting('fr')).not.toBeNull();
  });

  it('reads legacy shapes: a template without provider is custom, other providers are not', () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        de: { urlTemplate: 'https://d/{word}' },
        en: { provider: 'free-dict' },
        fr: { provider: 'wiktionary', urlTemplate: 'https://f/{word}' },
        it: { provider: 'custom', urlTemplate: '' },
      }),
    );
    expect(getDictionarySetting('de')).toEqual({ customUrl: 'https://d/{word}' });
    expect(getDictionarySetting('en')).toBeNull();
    expect(getDictionarySetting('fr')).toBeNull();
    expect(getDictionarySetting('it')).toBeNull();
  });

  it('ignores corrupt storage', () => {
    localStorage.setItem(SETTINGS_KEY, '{nope');
    expect(getDictionarySetting('es')).toBeNull();
  });
});

describe('lookupWord', () => {
  it('follows a dictionary form that is only a form of another word to that word (rió: rio, a form of reír)', async () => {
    const formOfLink = (what: string, link: string) =>
      `${what} of <span class="form-of-definition-link"><a href="/wiki/${link}">${link}</a></span>`;
    const pages: Record<string, unknown> = {
      rió: { es: [{ partOfSpeech: 'Verb', definitions: [{ definition: formOfLink('Superseded spelling', 'rio') }] }] },
      rio: { es: [{ partOfSpeech: 'Verb', definitions: [{ definition: formOfLink('third-person singular preterite indicative', 'reír') }] }] },
      reír: { es: [{ partOfSpeech: 'Verb', definitions: [{ definition: 'to laugh' }] }] },
    };
    routeFetch({
      rest: (word) => (pages[word] ? jsonResponse(pages[word]) : jsonResponse({ title: 'Not found' }, 404)),
      sections: () => jsonResponse(MISSING_PAGE),
    });
    const result = await lookupWord('es', 'rió');
    expect(result.ok && result.entry.lemma).toBe('reír');
    expect(result.ok && result.entry.lemmaDefinitions?.map((d) => d.text)).toEqual(['to laugh']);
  });

  it('keeps a word with meanings of its own as its own dictionary form when a line sends it on (held-out check, 14 Dec: bad was bid)', async () => {
    const formOfLink = (what: string, link: string) =>
      `${what} of <span class="form-of-definition-link"><a href="/wiki/${link}">${link}</a></span>`;
    const pages: Record<string, unknown> = {
      bad: { en: [{ partOfSpeech: 'Adjective', definitions: [{ definition: 'Of low quality.' }] }, { partOfSpeech: 'Verb', definitions: [{ definition: formOfLink('Alternative form', 'bade') }] }] },
      bade: { en: [{ partOfSpeech: 'Verb', definitions: [{ definition: formOfLink('simple past', 'bid') }] }] },
      bid: { en: [{ partOfSpeech: 'Verb', definitions: [{ definition: 'To issue a command; to tell.' }] }] },
    };
    routeFetch({
      rest: (word) => (pages[word] ? jsonResponse(pages[word]) : jsonResponse({ title: 'Not found' }, 404)),
      sections: () => jsonResponse(MISSING_PAGE),
    });
    const result = await lookupWord('en', 'bad');
    expect(result.ok && result.entry.lemma).toBeUndefined();
    expect(result.ok && result.entry.definitions[0]?.text).toBe('Of low quality.');
  });

  it('fetches from Wiktionary and caches the entry', async () => {
    fetchMock.mockResolvedValue(jsonResponse(libroResponse));
    const result = await lookupWord('es', 'libro');
    expect(result).toMatchObject({ ok: true, entry: { word: 'libro' } });
    expect(fetchMock).toHaveBeenCalledWith(wiktionaryUrl('libro'), expect.anything());
    expect(putDefinition).toHaveBeenCalledWith('es', 'libro', WIKTIONARY_SOURCE, expect.objectContaining({ word: 'libro' }));
  });

  it('returns a cached entry without a request', async () => {
    const entry = { word: 'libro', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'book' }] };
    vi.mocked(getDefinitionFrom).mockResolvedValue(kept(entry));
    expect(await lookupWord('es', 'libro')).toEqual({ ok: true, entry });
    expect(getDefinitionFrom).toHaveBeenCalledWith('es', 'libro', expect.arrayContaining([WIKTIONARY_SOURCE]));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('skips the cache when fresh is set', async () => {
    vi.mocked(getDefinitionFrom).mockResolvedValue(kept({ word: 'libro', phonetic: '', definitions: [] }));
    fetchMock.mockResolvedValue(jsonResponse(libroResponse));
    await lookupWord('es', 'libro', { fresh: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('survives a failing cache', async () => {
    vi.mocked(getDefinitionFrom).mockRejectedValue(new Error('idb'));
    vi.mocked(putDefinition).mockRejectedValue(new Error('idb'));
    fetchMock.mockResolvedValue(jsonResponse(libroResponse));
    expect((await lookupWord('es', 'libro')).ok).toBe(true);
  });

  it('also fetches the definitions of the lemma of an inflected form', async () => {
    fetchMock.mockImplementation(async (url) =>
      String(url).endsWith('desaparecer')
        ? jsonResponse({ es: [{ partOfSpeech: 'Verb', definitions: [{ definition: 'to disappear' }] }] })
        : jsonResponse(formOfResponse),
    );
    const result = await lookupWord('es', 'desaparecerán');
    expect(result).toMatchObject({
      ok: true,
      entry: { lemma: 'desaparecer', lemmaDefinitions: [{ partOfSpeech: 'Verb', text: 'to disappear' }] },
    });
  });

  it('neither keeps nor shows a form whose dictionary form could not be fetched (acordarse, 10 Dec 2026)', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(formOfResponse))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    // Only "third-person plural future of desaparecer", with nothing it means: the look failed as the fetch did.
    expect(await lookupWord('es', 'desaparecerán')).toEqual({ ok: false, reason: 'offline' });
    expect(putDefinition).not.toHaveBeenCalled();
  });

  describe('a feminine participle, two steps from its verb ("si è rotta": rotto, rompere; 26 Dec 2026)', () => {
    const formOf = (text: string, lemma: string) => `${text} <span class="form-of-definition-link"><a href="#">${lemma}</a></span>`;
    const pages: Record<string, unknown> = {
      rotta: {
        it: [
          { partOfSpeech: 'Noun', definitions: [{ definition: 'course, route' }] },
          { partOfSpeech: 'Adjective', definitions: [{ definition: formOf('feminine singular of', 'rotto') }] },
        ],
      },
      rotto: {
        it: [
          { partOfSpeech: 'Adjective', definitions: [{ definition: 'broken' }] },
          { partOfSpeech: 'Participle', definitions: [{ definition: formOf('past participle of', 'rompere') }] },
        ],
      },
      rompere: { it: [{ partOfSpeech: 'Verb', definitions: [{ definition: 'to break' }] }] },
    };
    const word = (url: unknown) => decodeURIComponent(String(url).split('/').pop() ?? '');

    it('offers the meanings of the verb too, marked as the participle\'s verb\'s', async () => {
      fetchMock.mockImplementation(async (url) => jsonResponse(pages[word(url)] ?? {}));
      const result = await lookupWord('it', 'rotta');
      const meanings = result.ok ? result.entry.lemmaDefinitions?.filter((d) => !d.formOf) : undefined;
      expect(meanings?.map(({ text, of, ofParticiplesVerb }) => ({ text, of, ofParticiplesVerb }))).toEqual([
        { text: 'broken', of: 'rotto', ofParticiplesVerb: undefined },
        { text: 'to break', of: 'rompere', ofParticiplesVerb: true },
      ]);
      expect(result.ok && result.entry.lemmasAsked).toEqual(['rotto', 'rompere']);
    });
  });

  describe('a form of two dictionary forms ("una voz baja": the adjective bajo, and the verb bajar; 10 Dec 2026)', () => {
    const formOf = (text: string, lemma: string) => `${text} <span class="form-of-definition-link"><a href="#">${lemma}</a></span>`;
    const pages: Record<string, unknown> = {
      baja: {
        es: [
          { partOfSpeech: 'Noun', definitions: [{ definition: 'casualty, loss' }] },
          { partOfSpeech: 'Verb', definitions: [{ definition: formOf('third-person singular present indicative of', 'bajar') }] },
          { partOfSpeech: 'Adjective', definitions: [{ definition: formOf('feminine singular of', 'bajo') }] },
        ],
      },
      bajar: { es: [{ partOfSpeech: 'Verb', definitions: [{ definition: 'to go down, come down' }] }] },
      bajo: {
        es: [
          { partOfSpeech: 'Adjective', definitions: [{ definition: 'low' }, { definition: 'short' }] },
          { partOfSpeech: 'Preposition', definitions: [{ definition: 'under' }] },
        ],
      },
    };
    const word = (url: unknown) => decodeURIComponent(String(url).split('/').pop() ?? '');
    beforeEach(() => fetchMock.mockImplementation(async (url) => jsonResponse(pages[word(url)] ?? {})));
    afterEach(() => setFormTable('es', null));

    it('offers the meanings of both, each of its kind and marked as that word\'s', async () => {
      const result = await lookupWord('es', 'baja');
      expect(result.ok && result.entry.lemmaDefinitions?.map(({ partOfSpeech, text, of }) => ({ partOfSpeech, text, of }))).toEqual([
        { partOfSpeech: 'Verb', text: 'to go down, come down', of: 'bajar' },
        { partOfSpeech: 'Adjective', text: 'low', of: 'bajo' },
        { partOfSpeech: 'Adjective', text: 'short', of: 'bajo' },
      ]);
      expect(result.ok && result.entry.lemmasAsked).toEqual(['bajar', 'bajo']);
    });

    it('asks first for the one the table of forms takes the word for', async () => {
      setFormTable('es', { size: { pairs: 1, lemmas: 1 }, family: () => 0, formsOf: () => [], candidates: (key: string) => (key === 'baja' ? ['bajo', 'baja', 'bajar'] : null) });
      const result = await lookupWord('es', 'baja');
      expect(result.ok && result.entry.lemmaDefinitions?.map((d) => d.of)).toEqual(['bajo', 'bajo', 'bajar']);
    });

    it('asks again for an entry stored when only one was asked for', async () => {
      vi.mocked(getDefinitionFrom).mockResolvedValue(kept({
        word: 'baja',
        phonetic: '',
        definitions: [
          { partOfSpeech: 'Verb', text: 'third-person singular present indicative of bajar', formOf: true, lemma: 'bajar' },
          { partOfSpeech: 'Adjective', text: 'feminine singular of bajo', formOf: true, lemma: 'bajo' },
        ],
        lemmaDefinitions: [{ partOfSpeech: 'Verb', text: 'to go down, come down' }],
      }));
      const result = await lookupWord('es', 'baja');
      expect(result.ok && result.entry.lemmaDefinitions?.map((d) => d.text)).toEqual(['to go down, come down', 'low', 'short']);
    });
  });

  describe('a word whose dictionary form the table of forms knows (casas: casa; 10 Dec 2026)', () => {
    afterEach(() => setFormTable('es', null));

    it('asks for the dictionary form at once, beside the word, not after its answer', async () => {
      setFormTable('es', { size: { pairs: 1, lemmas: 1 }, family: () => 0, formsOf: () => [], candidates: (key: string) => (key === 'casas' ? ['casa'] : null) });
      const pages: Record<string, unknown> = {
        casas: { es: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'plural of <span class="form-of-definition-link"><a href="#">casa</a></span>' }] }] },
        casa: { es: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'house' }] }] },
      };
      const asked: string[] = [];
      let answerCasas: () => void = () => {};
      fetchMock.mockImplementation(async (url) => {
        const word = decodeURIComponent(String(url).split('/').pop() ?? '');
        asked.push(word);
        if (word === 'casas') await new Promise<void>((resolve) => (answerCasas = resolve));
        return jsonResponse(pages[word] ?? {});
      });
      const pending = lookupWord('es', 'casas');
      await vi.waitFor(() => expect(asked).toEqual(expect.arrayContaining(['casas', 'casa'])));
      answerCasas();
      const result = await pending;
      expect(result.ok && result.entry.lemmaDefinitions?.map((d) => d.text)).toEqual(['house']);
      expect(asked.filter((w) => w === 'casa')).toHaveLength(1);
    });
  });

  describe('a word with no page of its own whose dictionary form the table knows (vauvaa: vauva; round 12, 15 Dec 2026)', () => {
    afterEach(() => setFormTable('fi', null));
    const vauva = { fi: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'baby' }] }] };

    it('shows the dictionary form\'s definitions, from the answer already asked for', async () => {
      setFormTable('fi', { size: { pairs: 1, lemmas: 1 }, family: () => 0, formsOf: () => [], candidates: (key: string) => (key === 'vauvaa' ? ['vauva'] : null) });
      const asked: string[] = [];
      fetchMock.mockImplementation(async (url) => {
        const word = decodeURIComponent(String(url).split('/').pop() ?? '');
        asked.push(word);
        return word === 'vauva' ? jsonResponse(vauva) : new Response('', { status: 404 });
      });
      const result = await lookupWord('fi', 'vauvaa');
      expect(result).toMatchObject({ ok: true, entry: { word: 'vauvaa', lemma: 'vauva', lemmaDefinitions: [{ text: 'baby' }] } });
      expect(asked.filter((w) => w === 'vauva')).toHaveLength(1);
    });

    it('is not found when the dictionary form has no definitions either', async () => {
      setFormTable('fi', { size: { pairs: 1, lemmas: 1 }, family: () => 0, formsOf: () => [], candidates: (key: string) => (key === 'vauvaa' ? ['vauva'] : null) });
      fetchMock.mockImplementation(async () => new Response('', { status: 404 }));
      const result = await lookupWord('fi', 'vauvaa');
      expect(result.ok).toBe(false);
    });
  });

  describe('a stored entry whose dictionary form could not be fetched (manzanas "blocks"; 10 Dec 2026)', () => {
    const pluralOf = (gloss: string) =>
      `plural of <span class="form-of-definition-link"><a href="#">manzana</a></span> (“${gloss}”)`;
    const stored: DictionaryEntry = {
      word: 'manzanas',
      phonetic: '',
      definitions: [
        { partOfSpeech: 'Noun', text: 'apple' },
        { partOfSpeech: 'Noun', text: 'butterfingers' },
        { partOfSpeech: 'Noun', text: 'plural of manzana (“apple”)', formOf: true, lemma: 'manzana' },
      ],
    };
    const manzana = { es: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'apple' }, { definition: 'city block' }] }] };

    it('fetches the dictionary form\'s definitions when it is read back, and stores them', async () => {
      vi.mocked(getDefinitionFrom).mockResolvedValue(kept(structuredClone(stored)));
      fetchMock.mockResolvedValue(jsonResponse(manzana));
      const result = await lookupWord('es', 'manzanas');
      expect(result).toMatchObject({ ok: true, entry: { lemmaDefinitions: [{ text: 'apple' }, { text: 'city block' }] } });
      expect(String(fetchMock.mock.calls[0]?.[0])).toMatch(/manzana$/);
      expect(putDefinition).toHaveBeenCalledWith('es', 'manzanas', WIKTIONARY_SOURCE, expect.objectContaining({ lemmaDefinitions: expect.any(Array) }));
    });

    it('shows the entry as stored while the dictionary cannot be reached, and tries again at the next look', async () => {
      vi.mocked(getDefinitionFrom).mockResolvedValue(kept(structuredClone(stored)));
      // The definition endpoint and the page both fail for the dictionary form.
      const unreachable = new TypeError('Failed to fetch');
      fetchMock.mockRejectedValueOnce(unreachable).mockRejectedValueOnce(unreachable).mockResolvedValue(jsonResponse(manzana));
      expect(await lookupWord('es', 'manzanas')).toMatchObject({ ok: true, entry: { definitions: stored.definitions } });
      expect(putDefinition).not.toHaveBeenCalled();
      expect(await lookupWord('es', 'manzanas')).toMatchObject({ ok: true, entry: { lemmaDefinitions: [{ text: 'apple' }, { text: 'city block' }] } });
    });

    it('marks a dictionary form the dictionary has no entry for, so that it is not asked for at every look', async () => {
      fetchMock.mockImplementation(async (url) =>
        String(url).endsWith('manzanas')
          ? jsonResponse({ es: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'butterfingers' }, { definition: pluralOf('apple') }] }] })
          : jsonResponse({ fr: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'a word of another language' }] }] }),
      );
      const result = await lookupWord('es', 'manzanas');
      expect(result).toMatchObject({ ok: true, entry: { lemmaDefinitions: [] } });
      expect(result.ok && lacksLemmaDefinitions(result.entry)).toBe(false);
    });
  });

  it('uses the custom URL and caches under its source', async () => {
    setDictionarySetting('es', { customUrl: 'https://d.example/{lang}/{word}' });
    fetchMock.mockResolvedValue(jsonResponse({ definition: 'a book' }));
    const result = await lookupWord('es', 'libro');
    expect(fetchMock).toHaveBeenCalledWith('https://d.example/es/libro', expect.anything());
    expect(result).toMatchObject({ ok: true, entry: { word: 'libro' } });
    expect(putDefinition).toHaveBeenCalledWith('es', 'libro', 'custom:https://d.example/{lang}/{word}', expect.anything());
  });

  it('reports offline when the request fails', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await lookupWord('es', 'libro')).toEqual({ ok: false, reason: 'offline' });
  });

  it('reports a timeout when the answer takes longer than 8 seconds', async () => {
    vi.useFakeTimers();
    try {
      fetchMock.mockImplementation(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
          }),
      );
      const pending = lookupWord('es', 'libro');
      await vi.advanceTimersByTimeAsync(8000);
      expect(await pending).toEqual({ ok: false, reason: 'timeout' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('reports not-found for a missing page, an answer without the language, an error status and a bad body', async () => {
    routeFetch({ rest: () => jsonResponse({ title: 'Not found' }, 404), sections: () => jsonResponse(MISSING_PAGE) });
    expect(await lookupWord('es', 'zzz')).toEqual({ ok: false, reason: 'not-found' });
    routeFetch({ rest: () => jsonResponse({ fr: [] }), sections: () => jsonResponse(MISSING_PAGE) });
    expect(await lookupWord('es', 'zzz')).toEqual({ ok: false, reason: 'not-found' });
    routeFetch({ rest: () => jsonResponse({}, 403) });
    expect(await lookupWord('es', 'zzz')).toEqual({ ok: false, reason: 'not-found' });
    routeFetch({ rest: () => new Response('<html>', { status: 200 }) });
    expect(await lookupWord('es', 'zzz')).toEqual({ ok: false, reason: 'not-found' });
    expect(putDefinition).not.toHaveBeenCalled();
  });
});

describe('a busy dictionary', () => {
  it('reports rate limiting and server errors as a slow answer when the page cannot be read either, without trying other forms', async () => {
    for (const status of [429, 503]) {
      routeFetch({ rest: () => jsonResponse({}, status) });
      expect(await lookupWord('ar', 'والكتاب')).toEqual({ ok: false, reason: 'timeout' });
      // The definition endpoint, then the page's section list.
      expect(fetchMock).toHaveBeenCalledTimes(2);
    }
  });
});

describe('when the definition endpoint refuses', () => {
  const spanishA = {
    sections: (page: string) => jsonResponse(sectionsAnswer(page, [['1', 'English'], ['7', 'Spanish']])),
    text: (page: string, index: string) => (page === 'a' && index === '7' ? jsonResponse(textAnswer(SPANISH_A_HTML)) : jsonResponse(MISSING_PAGE)),
  };

  it('reads the page instead, for an error status, a body that is not JSON, or no connection', async () => {
    const refusals: (() => Response)[] = [
      () => jsonResponse({}, 429),
      () => jsonResponse({}, 503),
      () => jsonResponse({}, 410),
      () => new Response('<html>', { status: 200 }),
      () => {
        throw new TypeError('Failed to fetch');
      },
    ];
    for (const rest of refusals) {
      resumeEndpoint();
      forgetRemembered();
      routeFetch({ rest, ...spanishA });
      expect(await lookupWord('es', 'a')).toMatchObject({ ok: true, entry: { word: 'a', definitions: SPANISH_A_DEFINITIONS } });
    }
  });

  it('leaves the endpoint alone for 5 minutes once the page has answered in its place, then asks it again', async () => {
    vi.useFakeTimers();
    try {
      routeFetch({ rest: () => jsonResponse({}, 503), ...spanishA });
      expect((await lookupWord('es', 'a')).ok).toBe(true);
      expect(requested('rest')).toHaveLength(1);

      fetchMock.mockClear();
      forgetRemembered();
      expect((await lookupWord('es', 'a')).ok).toBe(true);
      expect(requested('rest')).toEqual([]);
      expect(requested('api')).toHaveLength(2);

      vi.advanceTimersByTime(ENDPOINT_PAUSE_MS);
      fetchMock.mockClear();
      forgetRemembered();
      routeFetch({ rest: () => jsonResponse(libroResponse) });
      expect((await lookupWord('es', 'libro')).ok).toBe(true);
      expect(requested('rest')).toHaveLength(1);
      expect(requested('api')).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps asking the endpoint when the page could not be read either', async () => {
    routeFetch({ rest: () => jsonResponse({}, 503) });
    expect(await lookupWord('es', 'libro')).toEqual({ ok: false, reason: 'timeout' });
    expect(endpointPaused()).toBe(false);
  });

  it('does not read the page after a timeout, so the reader waits 8 seconds at most', async () => {
    vi.useFakeTimers();
    try {
      fetchMock.mockImplementation(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
          }),
      );
      const pending = lookupWord('es', 'libro');
      await vi.advanceTimersByTimeAsync(8000);
      expect(await pending).toEqual({ ok: false, reason: 'timeout' });
      expect(requested('api')).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reads the page for a word in a language whose page is asked for alongside (Korean)', async () => {
    const html = `${heading(3, 'Noun')}<ol><li>book</li></ol>`;
    routeFetch({
      rest: () => jsonResponse({}, 503),
      sections: (page) => jsonResponse(sectionsAnswer(page, [['1', 'Korean']])),
      text: () => jsonResponse(textAnswer(html)),
    });
    expect(await lookupWord('ko', '책')).toMatchObject({ ok: true, entry: { definitions: [{ text: 'book' }] } });
    expect(endpointPaused()).toBe(true);
  });
});

describe('lookupWord on the whole page', () => {
  const englishOnly = { en: [{ partOfSpeech: 'Article', definitions: [{ definition: 'the indefinite article' }] }] };

  it('reads the page when the definition answer lacks the language', async () => {
    routeFetch({
      rest: () => jsonResponse(englishOnly),
      sections: (page) => jsonResponse(sectionsAnswer(page, [['1', 'English'], ['7', 'Spanish']])),
      text: (page, index) => (page === 'a' && index === '7' ? jsonResponse(textAnswer(SPANISH_A_HTML)) : jsonResponse(MISSING_PAGE)),
    });
    const result = await lookupWord('es', 'a');
    expect(result).toMatchObject({ ok: true, entry: { word: 'a', definitions: SPANISH_A_DEFINITIONS } });
    expect(putDefinition).toHaveBeenCalledWith('es', 'a', WIKTIONARY_SOURCE, expect.objectContaining({ word: 'a' }));
  });

  it('does not read the page when the definition answer has the language', async () => {
    routeFetch({ rest: () => jsonResponse(libroResponse) });
    expect((await lookupWord('es', 'libro')).ok).toBe(true);
    expect(requested('api')).toEqual([]);
  });

  it('reads the page when the definition endpoint answers 404 for a page that exists', async () => {
    routeFetch({
      rest: () => jsonResponse({ title: 'Not found' }, 404),
      sections: (page) => jsonResponse(sectionsAnswer(page, [['1', 'Translingual'], ['5', 'Chinese'], ['11', 'Japanese']])),
      text: (_page, index) =>
        jsonResponse(textAnswer(index === '11' ? `${heading(3, 'Kanji')}<ol><li>hard; to harden</li></ol>${heading(4, 'Readings')}<ul><li>ko</li></ul>` : '')),
    });
    expect(await lookupWord('ja', '固')).toMatchObject({
      ok: true,
      entry: { word: '固', definitions: [{ partOfSpeech: 'Kanji', text: 'hard; to harden' }] },
    });
  });

  it('follows a split page to the subpage that holds the language', async () => {
    routeFetch({
      rest: () => jsonResponse(englishOnly),
      sections: (page) =>
        jsonResponse(
          page === 'a'
            ? sectionsAnswer('a', [['1', 'Translingual'], ['19', 'English'], ['', 'More languages']])
            : sectionsAnswer(page, [['1', 'Malay'], ['664', 'Spanish']]),
        ),
      subpages: () => jsonResponse({ query: { allpages: [{ title: 'a/languages A to L' }, { title: 'a/languages M to Z' }] } }),
      text: (page, index) =>
        page === 'a/languages M to Z' && index === '664' ? jsonResponse(textAnswer(SPANISH_A_HTML)) : jsonResponse(MISSING_PAGE),
    });
    expect(await lookupWord('es', 'a')).toMatchObject({ ok: true, entry: { definitions: SPANISH_A_DEFINITIONS } });
  });

  it('asks for no section text when the page has no section for the language', async () => {
    routeFetch({
      rest: () => jsonResponse(englishOnly),
      sections: (page) => jsonResponse(sectionsAnswer(page, [['1', 'English'], ['4', 'French']])),
    });
    expect(await lookupWord('es', 'a')).toEqual({ ok: false, reason: 'not-found' });
    expect(requested('api')).toHaveLength(1);
  });

  it('reports not-found when the page does not exist', async () => {
    routeFetch({ rest: () => jsonResponse({ title: 'Not found' }, 404), sections: () => jsonResponse(MISSING_PAGE) });
    expect(await lookupWord('ja', 'zzz', { printed: 'zzz' })).toEqual({ ok: false, reason: 'not-found' });
    expect(requested('api')).toHaveLength(1);
  });

  it('reports offline when the page request fails', async () => {
    routeFetch({ rest: () => jsonResponse(englishOnly) });
    expect(await lookupWord('es', 'a')).toEqual({ ok: false, reason: 'offline' });
  });
});

describe('lookupWord with fallback forms', () => {
  const book = { ar: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'book' }] }] };

  it('tries the Arabic forms in order and caches what it found under the word asked for', async () => {
    routeFetch({
      rest: (word) => (word === 'كتاب' ? jsonResponse(book) : jsonResponse({ title: 'Not found' }, 404)),
      sections: () => jsonResponse(MISSING_PAGE),
      text: () => jsonResponse(MISSING_PAGE),
    });
    const result = await lookupWord('ar', 'وَالْكِتَابُ');
    expect(result).toMatchObject({ ok: true, entry: { word: 'كتاب', definitions: [{ text: 'book' }] } });
    expect(requested('rest').map((u) => decodeURIComponent(u.split('/').pop() ?? ''))).toEqual([
      'وَالْكِتَابُ',
      'والكتاب',
      'الكتاب',
      'كتاب',
    ]);
    expect(putDefinition).toHaveBeenCalledWith('ar', 'وَالْكِتَابُ', WIKTIONARY_SOURCE, expect.objectContaining({ word: 'كتاب' }));
  });

  it('asks for the other forms at once and keeps the likeliest found, even when a later one answers first', async () => {
    const answers: Record<string, () => Promise<Response>> = {
      الكتاب: () => new Promise((resolve) => setTimeout(() => resolve(jsonResponse({ ar: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'the book' }] }] })), 20)),
      كتاب: async () => jsonResponse(book),
    };
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/w/api.php')) return jsonResponse(MISSING_PAGE);
      const answer = answers[decodeURIComponent(url.split('/').pop() ?? '')];
      return answer ? answer() : jsonResponse({}, 404);
    });
    const result = await lookupWord('ar', 'والكتاب');
    expect(result).toMatchObject({ ok: true, entry: { word: 'الكتاب', definitions: [{ text: 'the book' }] } });
    expect(requested('rest')).toHaveLength(3);
  });

  it('asks for no other form while the word itself is being looked up', async () => {
    let restRequests = 0;
    fetchMock.mockImplementation(async (input) => {
      if (String(input).includes('/w/api.php')) return jsonResponse(MISSING_PAGE);
      restRequests++;
      return jsonResponse(restRequests === 1 ? book : {}, restRequests === 1 ? 200 : 404);
    });
    expect((await lookupWord('ar', 'وَالْكِتَابُ')).ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('tries at most 3 other forms and reports not-found', async () => {
    routeFetch({ rest: () => jsonResponse({}, 404), sections: () => jsonResponse(MISSING_PAGE), text: () => jsonResponse(MISSING_PAGE) });
    expect(await lookupWord('ar', 'وَالْكِتَابُ')).toEqual({ ok: false, reason: 'not-found' });
    expect(requested('rest')).toHaveLength(4);
    expect(putDefinition).not.toHaveBeenCalled();
  });

  it('tries no other form when the dictionary cannot be reached', async () => {
    routeFetch({});
    expect(await lookupWord('ar', 'والكتاب')).toEqual({ ok: false, reason: 'offline' });
    // The definition endpoint, then the page's first section (Arabic's, wiktionary-lookup.ts FIRST_SECTION).
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('returns a cached fallback entry for the word asked for', async () => {
    const entry = { word: 'كتاب', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'book' }] };
    vi.mocked(getDefinitionFrom).mockResolvedValue(kept(entry));
    expect(await lookupWord('ar', 'والكتاب')).toEqual({ ok: true, entry });
    expect(getDefinitionFrom).toHaveBeenCalledWith('ar', 'والكتاب', expect.arrayContaining([WIKTIONARY_SOURCE]));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('lookupWord in German and Korean', () => {
  it('finds a German noun under its capitalised page name', async () => {
    routeFetch({
      rest: (word) =>
        word === 'Fortschritte'
          ? jsonResponse({ de: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'nominative plural of Fortschritt' }] }] })
          : jsonResponse({ title: 'Not found' }, 404),
      sections: () => jsonResponse(MISSING_PAGE),
    });
    expect(await lookupWord('de', 'fortschritte')).toMatchObject({ ok: true, entry: { word: 'Fortschritte' } });
  });

  it('finds a Korean noun without its particle', async () => {
    routeFetch({
      rest: (word) =>
        word === '돈' ? jsonResponse({ ko: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'money' }] }] }) : jsonResponse({}, 404),
      sections: () => jsonResponse(MISSING_PAGE),
    });
    expect(await lookupWord('ko', '돈을')).toMatchObject({ ok: true, entry: { word: '돈', definitions: [{ text: 'money' }] } });
    expect(putDefinition).toHaveBeenCalledWith('ko', '돈을', WIKTIONARY_SOURCE, expect.objectContaining({ word: '돈' }));
  });
});

describe('compounds without an entry', () => {
  /** Answers the definition endpoint for the given words of one language; every other page is missing. */
  function knownWords(language: string, words: Record<string, string>): void {
    routeFetch({
      rest: (word) =>
        words[word] ? jsonResponse({ [language]: [{ partOfSpeech: 'Noun', definitions: [{ definition: words[word] }] }] }) : jsonResponse({}, 404),
      sections: () => jsonResponse(MISSING_PAGE),
    });
  }

  it('tries the split at a linking letter first, the longer second part first, the second part in its base forms', () => {
    expect(compoundSplits('nb', 'krigsakademiet')[0]).toEqual({ first: 'krig', heads: ['akademie', 'akademi', 'akademiet'] });
    const ormesjeler = compoundSplits('nb', 'ormesjeler').map(({ first, heads }) => `${first}+${heads[1]}`);
    expect(ormesjeler.slice(0, 2)).toEqual(['orme+sjel', 'orm+sjel']);
    const firsts = compoundSplits('nb', 'førsteåring').filter(({ heads }) => heads.includes('åring')).map(({ first }) => first);
    expect(firsts).toEqual(['første', 'først']);
    expect(compoundSplits('de', 'Modalkategorie')).toContainEqual({ first: 'Modal', heads: ['Kategorie'] });
    expect(compoundSplits('nb', 'krigen').every(({ first, heads }) => first.length >= 3 && heads.every((h) => h.length >= 3))).toBe(true);
    expect(compoundSplits('es', 'casaverde')).toEqual([]);
  });

  it('finds remmene as rem by its fallback forms and looks up no compound parts', async () => {
    knownWords('nb', { rem: 'strap', mene: 'to mean' });
    const result = await lookupWord('nb', 'remmene');
    expect(result).toMatchObject({ ok: true, entry: { word: 'rem', definitions: [{ text: 'strap' }] } });
    const pages = requested('rest').map((u) => decodeURIComponent(u.split('/').pop() ?? ''));
    expect(pages).toContain('rem');
    expect(pages).not.toContain('mene');
  });

  it('returns the entries of both parts with the not-found result, within 12 part lookups', async () => {
    knownWords('nb', { krig: 'war', akademi: 'academy' });
    const result = await lookupWord('nb', 'krigsakademiet');
    expect(result).toMatchObject({
      ok: false,
      reason: 'not-found',
      parts: [
        { word: 'krig', definitions: [{ text: 'war' }] },
        { word: 'akademi', definitions: [{ text: 'academy' }] },
      ],
    });
    // The word, its 2 base forms, and at most 12 parts.
    expect(requested('rest').length).toBeLessThanOrEqual(15);
    expect(putDefinition).toHaveBeenCalledWith('nb', 'akademi', WIKTIONARY_SOURCE, expect.objectContaining({ word: 'akademi' }));

    fetchMock.mockClear();
    expect(await lookupWord('nb', 'krigsakademiet')).toEqual(result);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('offers a retry when no split was found but a part lookup was refused as too many requests', async () => {
    routeFetch({
      rest: (word) => (word === 'krig' ? jsonResponse({}, 429) : jsonResponse({}, 404)),
      sections: (page) => (page === 'krig' ? jsonResponse({}, 429) : jsonResponse(MISSING_PAGE)),
    });
    expect(await lookupWord('nb', 'krigsakademiet')).toEqual({ ok: false, reason: 'timeout' });
  });

  it('reads a name with a genitive ending as the name, not as two words (Russlands, Ane 17 Dec 2026)', async () => {
    knownWords('nb', { Russland: 'Russia', rus: 'intoxication', land: 'country', Norge: 'Norway', nor: 'nook', England: 'England', eng: 'meadow', Tyskland: 'Germany', tysk: 'German' });
    // Inside a sentence and at its start: the capital says it may be a name either way.
    for (const [printed, opening, name] of [['Russlands', false, 'Russland'], ['Russlands', true, 'Russland'], ['Norges', false, 'Norge'], ['Englands', false, 'England'], ['Tysklands', true, 'Tyskland']] as const) {
      const result = await lookupWord('nb', printed.toLowerCase(), { printed, opening });
      expect(result, printed).toMatchObject({ ok: true, entry: { word: name } });
    }
    knownWords('sv', { Ryssland: 'Russia', rys: 'shiver', land: 'country' });
    expect(await lookupWord('sv', 'rysslands', { printed: 'Rysslands', opening: false })).toMatchObject({ ok: true, entry: { word: 'Ryssland' } });
    knownWords('de', { Russland: 'Russia', Russ: 'soot', Land: 'country' });
    expect(await lookupWord('de', 'russlands', { printed: 'Russlands', opening: false })).toMatchObject({ ok: true, entry: { word: 'Russland' } });
  });

  it('leaves a short name whole, and reads a long one and an ordinary word in parts (Kattegat was "cat + anus")', async () => {
    const parts = { marked: 'market', udvalget: 'committee', mark: 'field', vej: 'road' };
    const printedAs = (printed: string, opening = false) => lookupWord('da', printed.toLowerCase(), { printed, opening });
    knownWords('da', { ...parts, amt: 'county', råd: 'advice' });
    expect(await printedAs('Markvej')).toEqual({ ok: false, reason: 'not-found' });
    expect(await printedAs('Markedsudvalget')).toMatchObject({ ok: false, parts: [{ word: 'marked' }, { word: 'udvalget' }] });
    // At a sentence's start the capital says nothing.
    expect(await printedAs('Markvej', true)).toMatchObject({ ok: false, parts: [{ word: 'mark' }, { word: 'vej' }] });
    // The table of forms has other forms of an ordinary word, and none of a name it lists.
    setFormTable('da', { size: { pairs: 1, lemmas: 2 }, family: (word: string) => (word === 'amtsråd' ? 3 : 0), formsOf: () => [], candidates: (key: string) => (['amtsråd', 'markvej'].includes(key) ? [] : null) });
    try {
      expect(await printedAs('Amtsråd')).toMatchObject({ ok: false, parts: [{ word: 'amt' }, { word: 'råd' }] });
      expect(await printedAs('Markvej')).toEqual({ ok: false, reason: 'not-found' });
    } finally {
      setFormTable('da', null);
    }
  });

  it('still reads a German noun in parts, since German gives every noun a capital', async () => {
    knownWords('de', { Wald: 'forest', Weg: 'way' });
    expect(await lookupWord('de', 'waldweg', { printed: 'Waldweg', opening: false })).toMatchObject({ ok: false, parts: [{ word: 'Wald' }, { word: 'Weg' }] });
  });

  it('still splits a word printed in lower case', async () => {
    knownWords('nb', { Russland: 'Russia', rus: 'intoxication', lands: 'countries' });
    expect(await lookupWord('nb', 'russlands')).toMatchObject({ ok: false, parts: [{ word: 'rus' }, { word: 'lands' }] });
  });

  it('splits the dictionary form the table gives, and asks for a prefix as the prefix (unnviker, Ane 17 Dec 2026)', async () => {
    setFormTable('nb', { size: { pairs: 1, lemmas: 1 }, family: () => 0, formsOf: () => [], candidates: (key: string) => (key === 'unnlusker' ? ['unnluske'] : null) });
    try {
      knownWords('nb', { 'unn-': 'away', unne: 'to grant', luske: 'to sneak', lusk: 'sneak', lusker: 'sneaks' });
      expect(await lookupWord('nb', 'unnlusker')).toMatchObject({ ok: false, parts: [{ word: 'unn-' }, { word: 'luske' }] });
    } finally {
      setFormTable('nb', null);
    }
  });

  it('asks for a last part that is an ending as the ending: pludselighed is sudden + -ness, not sudden + hot', async () => {
    knownWords('da', { pludselig: 'sudden', '-hed': '-ness', hed: 'hot' });
    expect(await lookupWord('da', 'pludselighed')).toMatchObject({ ok: false, parts: [{ word: 'pludselig' }, { word: '-hed' }] });
    // A second part that is a word comes before the ending, and an ending keeps its own letters.
    knownWords('nb', { tale: 'speech', frihet: 'freedom', talefri: 'speechless', '-het': '-ness' });
    expect(await lookupWord('nb', 'talefrihet')).toMatchObject({ ok: false, parts: [{ word: 'tale' }, { word: 'frihet' }] });
    knownWords('nb', { trøstesløs: 'dreary', '-het': '-ness' });
    expect(await lookupWord('nb', 'trøstesløshet')).toMatchObject({ ok: false, parts: [{ word: 'trøstesløs' }, { word: '-het' }] });
    knownWords('nl', { martelaar: 'martyr', '-schap': '-ship', chap: 'slice' });
    expect(await lookupWord('nl', 'martelaarschap')).toMatchObject({ ok: false, parts: [{ word: 'martelaar' }, { word: '-schap' }] });
  });

  it('finds a particle verb in the app\'s own definitions when asked for exactly (slippe inn)', async () => {
    knownWords('nb', {});
    const { lookupExact } = await import('../src/dictionary/lookup');
    expect(await lookupExact('nb', ['slippe inn'])).toMatchObject({ ok: true, entry: { word: 'slippe inn', definitions: [{ text: 'to let in' }] } });
  });

  it('looks German parts up with a capital', async () => {
    knownWords('de', { Modal: 'modal verb', Kategorie: 'category' });
    expect(await lookupWord('de', 'Modalkategorie')).toMatchObject({ parts: [{ word: 'Modal' }, { word: 'Kategorie' }] });
  });

  it('gives no parts unless both have an entry, and splits only in Norwegian, Danish, Swedish and German', async () => {
    knownWords('nb', { krig: 'war' });
    expect(await lookupWord('nb', 'krigsbåten')).toEqual({ ok: false, reason: 'not-found' });
    knownWords('es', { casa: 'house', verde: 'green' });
    expect(await lookupWord('es', 'casaverde')).toEqual({ ok: false, reason: 'not-found' });
    expect(requested('rest')).toHaveLength(1);
  });
});

describe('lookupWord through a "see" pointer', () => {
  const telephone = { zh: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'telephone' }] }] };

  it('returns the entry of the traditional form a simplified Chinese page points to', async () => {
    routeFetch({
      rest: (word) => (word === '電話' ? jsonResponse(telephone) : jsonResponse({}, 404)),
      sections: (page) => jsonResponse(page === '电话' ? sectionsAnswer(page, [['1', 'Chinese']]) : MISSING_PAGE),
      text: (page) => jsonResponse(page === '电话' ? textAnswer(ZH_SEE_HTML) : MISSING_PAGE),
    });
    const result = await lookupWord('zh', '电话');
    expect(result).toMatchObject({ ok: true, entry: { word: '電話', definitions: [{ partOfSpeech: 'Noun', text: 'telephone' }] } });
    expect(putDefinition).toHaveBeenCalledWith('zh', '电话', WIKTIONARY_SOURCE, expect.objectContaining({ word: '電話' }));
  });

  it('returns the entry of the kanji spelling a kana page points to, read from its page', async () => {
    routeFetch({
      rest: () => jsonResponse({}, 404),
      sections: (page) => jsonResponse(sectionsAnswer(page, [['1', 'Japanese']])),
      text: (page) =>
        jsonResponse(textAnswer(page === 'まだ' ? JA_SEE_HTML : `${heading(3, 'Adverb')}<p>headword</p><ol><li>yet, still</li></ol>`)),
    });
    expect(await lookupWord('ja', 'まだ')).toMatchObject({
      ok: true,
      entry: { word: '未だ', definitions: [{ partOfSpeech: 'Adverb', text: 'yet, still' }] },
    });
  });

  it('follows one pointer and no further', async () => {
    routeFetch({
      rest: () => jsonResponse({}, 404),
      sections: (page) => jsonResponse(sectionsAnswer(page, [['1', 'Chinese']])),
      text: (page) => jsonResponse(textAnswer(page === '电话' ? ZH_SEE_HTML : ZH_SEE_HTML.replaceAll('title="電話"', 'title="電话"'))),
    });
    expect(await lookupWord('zh', '电话')).toEqual({ ok: false, reason: 'not-found' });
    const pages = fetchMock.mock.calls.map(([input]) => new URL(String(input)).searchParams.get('page')).filter(Boolean);
    expect(new Set(pages)).toEqual(new Set(['电话', '電話']));
    expect(requested('rest').map((u) => decodeURIComponent(u.split('/').pop() ?? ''))).toEqual(['电话', '電話']);
  });

  it('counts a pointing word as its own dictionary form', async () => {
    routeFetch({
      rest: (word) => (word === '電話' ? jsonResponse(telephone) : jsonResponse({}, 404)),
      sections: (page) => jsonResponse(sectionsAnswer(page, [['1', 'Chinese']])),
      text: () => jsonResponse(textAnswer(ZH_SEE_HTML)),
    });
    expect(await fetchLemmas('zh', ['电话'])).toEqual(new Map([['电话', '电话']]));
  });
});

describe('request order and count', () => {
  it('asks the definition endpoint and the page at once for Chinese, and stops reading the page when the endpoint has the entry', async () => {
    let restAsked = () => {};
    const restWasAsked = new Promise<void>((resolve) => {
      restAsked = resolve;
    });
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname.startsWith('/api/')) {
        restAsked();
        return jsonResponse({ zh: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'we' }] }] });
      }
      if (url.searchParams.get('prop') === 'sections') {
        await restWasAsked;
        await new Promise((r) => setTimeout(r, 10));
        return jsonResponse(sectionsAnswer('我们', [['1', 'Chinese']]));
      }
      return jsonResponse(textAnswer(''));
    });
    expect(await lookupWord('zh', '我们')).toMatchObject({ ok: true, entry: { word: '我们' } });
    await new Promise((r) => setTimeout(r, 20));
    expect(requested('api')).toHaveLength(1);
    expect(requested('api')[0]).toContain('prop=sections');
  });

  it('asks a REST-first language\'s page only after the endpoint misses', async () => {
    routeFetch({ rest: () => jsonResponse(libroResponse) });
    expect((await lookupWord('es', 'libro')).ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('remembers a missing word for the session, also across lookups and lemma scans', async () => {
    routeFetch({ rest: () => jsonResponse({}, 404), sections: () => jsonResponse(MISSING_PAGE) });
    expect(await lookupWord('es', 'zzz')).toEqual({ ok: false, reason: 'not-found' });
    const calls = fetchMock.mock.calls.length;
    expect(await lookupWord('es', 'zzz')).toEqual({ ok: false, reason: 'not-found' });
    expect(await fetchLemmas('es', ['zzz'])).toEqual(new Map([['zzz', null]]));
    expect(fetchMock).toHaveBeenCalledTimes(calls);
  });

  it('does not remember a failed request as a miss', async () => {
    routeFetch({});
    expect(await lookupWord('es', 'zzz')).toEqual({ ok: false, reason: 'offline' });
    routeFetch({ rest: () => jsonResponse(libroResponse) });
    expect((await lookupWord('es', 'zzz')).ok).toBe(true);
  });

  it('keeps at most 5 requests open in a lemma scan, and at most one of them to the Action API', async () => {
    let active = 0;
    let peak = 0;
    let activeAction = 0;
    let peakAction = 0;
    fetchMock.mockImplementation(async (input) => {
      const action = String(input).includes('/w/api.php');
      active++;
      if (action) activeAction++;
      peak = Math.max(peak, active);
      peakAction = Math.max(peakAction, activeAction);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      if (action) activeAction--;
      return action ? jsonResponse(MISSING_PAGE) : jsonResponse({}, 404);
    });
    const words = Array.from({ length: 12 }, (_, i) => `단어${i}`);
    expect((await fetchLemmas('ko', words)).size).toBe(12);
    expect(peak).toBeLessThanOrEqual(5);
    expect(peakAction).toBe(1);
  });

  it('links a word to its language section on Wiktionary, for the credit under a definition', () => {
    expect(wiktionaryPageUrl('libro', 'es')).toBe('https://en.wiktionary.org/wiki/libro#Spanish');
    expect(wiktionaryPageUrl('hus', 'nb')).toBe('https://en.wiktionary.org/wiki/hus#Norwegian_Bokm%C3%A5l');
    expect(wiktionaryPageUrl('a priori', 'xx')).toBe('https://en.wiktionary.org/wiki/a_priori');
  });

  it('names the app to Wikimedia on every Wiktionary request', async () => {
    routeFetch({ rest: () => jsonResponse({}, 404), sections: () => jsonResponse(MISSING_PAGE) });
    await lookupWord('es', 'zzz');
    expect(fetchMock.mock.calls.length).toBeGreaterThan(1);
    for (const [, init] of fetchMock.mock.calls) {
      expect(new Headers(init?.headers).get('Api-User-Agent')).toMatch(/^HiLight\/\S+ \(https:\/\/github\.com\/enanae\/hilight\/issues\)$/);
    }
  });

  it('starts tasks beyond the limit in the order they came, as slots free up', async () => {
    const limit = limiter(2);
    const started: number[] = [];
    const finishers: (() => void)[] = [];
    const tasks = [0, 1, 2, 3].map((i) =>
      limit(() => {
        started.push(i);
        return new Promise<void>((resolve) => finishers.push(resolve));
      }),
    );
    expect(started).toEqual([0, 1]);
    finishers[1]?.();
    await vi.waitFor(() => expect(started).toEqual([0, 1, 2]));
    finishers[0]?.();
    await vi.waitFor(() => expect(started).toEqual([0, 1, 2, 3]));
    for (const finish of finishers) finish();
    await Promise.all(tasks);
  });
});

describe('fetchLemmas', () => {
  it('maps lemmas, the word itself and missing entries, and leaves failed words out', async () => {
    fetchMock.mockImplementation(async (url) => {
      if (String(url).includes('/w/api.php')) {
        const page = new URL(String(url)).searchParams.get('page');
        return page === 'broken' || page === 'offline' ? jsonResponse({}, 503) : jsonResponse(MISSING_PAGE);
      }
      const word = decodeURIComponent(String(url).split('/').pop() ?? '');
      if (word === 'desaparecerán') return jsonResponse(formOfResponse);
      if (word === 'libro') return jsonResponse(libroResponse);
      if (word === 'zzz') return jsonResponse({ title: 'Not found' }, 404);
      if (word === 'broken') return jsonResponse({}, 500);
      throw new TypeError('Failed to fetch');
    });
    const lemmas = await fetchLemmas('es', ['desaparecerán', 'libro', 'zzz', 'broken', 'offline']);
    expect(lemmas).toEqual(
      new Map([
        ['desaparecerán', 'desaparecer'],
        ['libro', 'libro'],
        ['zzz', null],
      ]),
    );
  });

  it('reads the page for a word the definition endpoint answers 404 for, and leaves out a timed-out word', async () => {
    vi.useFakeTimers();
    try {
      fetchMock.mockImplementation(async (input, init) => {
        const url = new URL(String(input));
        if (url.pathname.endsWith('/%E9%96%89') || url.searchParams.get('page') === '閉') {
          return new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
          });
        }
        if (url.pathname.startsWith('/api/')) return jsonResponse({}, 404);
        if (url.searchParams.get('prop') === 'sections') return jsonResponse(sectionsAnswer('固', [['11', 'Japanese']]));
        return jsonResponse(textAnswer(`${heading(3, 'Kanji')}<ol><li>hard</li></ol>`));
      });
      const pending = fetchLemmas('ja', ['固', '閉']);
      await vi.advanceTimersByTimeAsync(8000);
      expect(await pending).toEqual(new Map([['固', '固']]));
    } finally {
      vi.useRealTimers();
    }
  });

  it('runs at most 5 requests at a time', async () => {
    let active = 0;
    let peak = 0;
    fetchMock.mockImplementation(async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      return jsonResponse(libroResponse);
    });
    const words = Array.from({ length: 20 }, (_, i) => `w${i}`);
    const lemmas = await fetchLemmas('es', words);
    expect(lemmas.size).toBe(20);
    expect(peak).toBe(5);
  });

  it('stops early when the signal aborts', async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation(async () => {
      controller.abort();
      return jsonResponse(libroResponse);
    });
    const words = Array.from({ length: 20 }, (_, i) => `w${i}`);
    const lemmas = await fetchLemmas('es', words, { signal: controller.signal });
    expect(lemmas.size).toBeLessThanOrEqual(5);
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(5);
  });
});

describe('Korean compounds', () => {
  const read = (word: string) => compoundSplits('ko', word).map(({ first, heads }) => `${first}+${heads[0]}`);

  it('reads a noun as two nouns, two-syllable parts first, without its particle', () => {
    expect(read('연못물')).toEqual(['연못+물']);
    expect(read('나무꾼은')).toEqual(['나무+꾼은', '나무+꾼']);
  });

  it('reads the whole word before the word without what looks like a particle (신용한도 "credit" + "limit")', () => {
    expect(read('신용한도')[0]).toBe('신용+한도');
  });

  it('leaves a two-syllable word whole', () => {
    expect(read('풍덩')).toEqual([]);
    expect(read('도끼를')).toEqual([]);
  });
});

describe('labels, headings and references are not definitions (first-page check, 8 Dec)', () => {
  const read = (definitions: string[], partOfSpeech = 'Preposition') => entryFrom(sectionsFor({ ru: [{ partOfSpeech, language: 'Russian', definitions: definitions.map((definition) => ({ definition })) }] }, 'ru'), 'на');

  it('keeps the senses under a "[with accusative]" heading, not the heading', () => {
    const heading =
      '<span about="#mwt1">[</span><i about="#mwt1">with</i><span about="#mwt1"> </span><span class="object-usage-tag" about="#mwt1"><a href="/wiki/Appendix:Glossary#accusative_case">accusative</a></span><span about="#mwt1">]</span> <ol><li><a href="/wiki/onto">onto</a>, <a href="/wiki/on">on</a></li></ol>';
    expect(read([heading, '<a href="/wiki/onto">onto</a>, <a href="/wiki/on">on</a>'])?.definitions.map((d) => d.text)).toEqual(['onto, on']);
  });

  it('takes out a whole "[with de (+ infinitive) …]" note whose tag has no template id of its own (tratar, Ane 10 Dec)', () => {
    const tratar =
      '<a href="/wiki/try">to try</a>, to seek, to attempt, to strive, to endeavor <span about="#mwt9"><span>[</span><i>with</i> <b>de</b> (+ <span class="object-usage-tag">infinitive</span>) <small>‘to do something’</small><span>]</span></span>';
    const line = read([tratar], 'Verb')?.definitions[0];
    expect(line?.text).toBe('to try, to seek, to attempt, to strive, to endeavor');
    expect(line?.labels?.[0]).toContain('infinitive');
  });

  it('never shows the empty brackets a usage note leaves behind', () => {
    expect(withoutEmptyNotes('to fall (+ ), to drop')).toBe('to fall, to drop');
    expect(withoutEmptyNotes('at or to the (+ plural noun)')).toBe('at or to the (+ plural noun)');
  });

  it('keeps a label apart from the definition it stands before', () => {
    const he =
      '<span class="usage-label-sense"><span class="ib-brac">(</span><span class="ib-content">chiefly Mandarin, originally gender-neutral</span><span class="ib-brac">)</span></span> <a href="/wiki/he">he</a>; <a href="/wiki/him">him</a>';
    expect(read([he], 'Pronoun')?.definitions[0]).toMatchObject({ text: 'he; him', labels: ['chiefly Mandarin, originally gender-neutral'] });
  });

  it('marks a line that had a label even when the endpoint dropped its words (assiette, "(equestrianism)")', () => {
    const emptyLabel = '<span class="usage-label-sense"></span> <a href="/wiki/seat">seat</a>, manner of being seated';
    const definitions = read([emptyLabel, '<a href="/wiki/plate">plate</a>'], 'Noun')?.definitions;
    expect(definitions?.map((d) => d.qualified)).toEqual([true, undefined]);
  });

  it('keeps the label of a line that only points to a synonym (Polish mama: "synonym of mamka (wetnurse)")', () => {
    const synonym =
      '<span class="usage-label-sense"></span> <span class="form-of-definition use-with-mention">synonym of <span class="form-of-definition-link"><i lang="pl"><a href="/wiki/mamka#Polish" title="mamka">mamka</a></i> <span class="mention-gloss-paren">(</span><span class="mention-gloss-double-quote">“</span><span class="mention-gloss"><a href="/wiki/wetnurse">wetnurse</a></span><span class="mention-gloss-double-quote">”</span><span class="mention-gloss-paren">)</span></span></span>';
    const definitions = read(['<a href="/wiki/mum">mum</a>', synonym], 'Noun')?.definitions;
    expect(definitions?.find((d) => d.text === 'wetnurse')).toMatchObject({ qualified: true });
  });

  it('keeps a description in place of a gloss, but not one that heads nested senses, and no references', () => {
    const pas = '<span class="use-with-mention" about="#mwt3">The most common adverb of negation, typically translating as <a href="/wiki/not">not</a></span>';
    const heading = '<span class="use-with-mention" about="#mwt4">referring to physical place</span> <ol><li><a href="/wiki/there">there</a></li></ol>';
    const reference = '<span class="mw-cite-backlink"><a href="#cite_ref-1"><span class="mw-linkback-text">↑</span></a></span> <span class="mw-reference-text">1868, A. Brachet, An etymological dictionary</span>';
    expect(read([pas, heading, '<a href="/wiki/there">there</a>', reference], 'Adverb')?.definitions.map((d) => d.text)).toEqual([
      'The most common adverb of negation, typically translating as not',
      'there',
    ]);
  });
});

describe('a reflexive use of a verb (poniéndose rojo, acordarse; 10 Dec 2026)', () => {
  // poner's line on its page, cut down: two senses on one line, each with its label.
  const label = (text: string) =>
    `<span class="usage-label-sense"><span class="ib-brac label-brac">(</span><span class="ib-content label-content"><a href="/wiki/Appendix:Glossary#${text}">${text}</a></span><span class="ib-brac label-brac">)</span></span>`;
  const poner = `${label('transitive')} to <a href="/wiki/put">put</a> <span class="mention-gloss-paren">(</span><span class="mention-gloss">cause to assume a specified state</span><span class="mention-gloss-paren">)</span>, ${label('reflexive')} to <a href="/wiki/become">become</a>, to <a href="/wiki/get">get</a>, to <a href="/wiki/put">put</a> oneself in a specified state`;

  it('reads a line with a second label as two senses, each with its label', () => {
    expect(splitAtLaterLabels(poner)).toHaveLength(2);
    const entry = entryFrom([{ partOfSpeech: 'Verb', definitions: [`to <a href="/wiki/put">put</a>, to place`, poner] }], 'poner', undefined, 'es');
    expect(entry?.definitions.map((d) => [d.text, d.labels])).toEqual([
      ['to put, to place', undefined],
      ['to put (cause to assume a specified state)', ['transitive']],
      ['to become, to get, to put oneself in a specified state', ['reflexive']],
    ]);
  });

  it('leaves a line whose only label comes first, or that has senses nested in it, whole', () => {
    expect(splitAtLaterLabels(`${label('transitive')} to put`)).toHaveLength(1);
    expect(splitAtLaterLabels(`to put, ${label('reflexive')} to become<ol><li>x</li></ol>`)).toHaveLength(1);
  });

  it("puts the dictionary form's reflexive senses first for a word whose pronoun makes the verb reflexive", () => {
    const senses = [
      { partOfSpeech: 'Verb', text: 'to put (cause to assume a specified state)', labels: ['transitive'] },
      { partOfSpeech: 'Verb', text: 'to become, to get', labels: ['reflexive'] },
    ];
    expect(reflexiveFirst('es', 'poniéndose', senses).map((d) => d.text)).toEqual(['to become, to get', 'to put (cause to assume a specified state)']);
    expect(reflexiveFirst('es', 'acordarse', [{ partOfSpeech: 'Verb', text: 'to agree' }, { partOfSpeech: 'Verb', text: 'to remember, recall', labels: ['reflexive, also with de'] }])[0]?.text).toBe('to remember, recall');
    // Not reflexive: poniéndolo ("putting it"), and a verb with no pronoun.
    expect(reflexiveFirst('es', 'poniéndolo', senses)).toBe(senses);
    expect(reflexiveFirst('es', 'poner', senses)).toBe(senses);
  });
});

describe('a word for a woman beside the word for a man', () => {
  it('has the words that say what it means, without the other word', () => {
    expect(readableDefinition('grandmother, female equivalent of abuelo')).toBe('grandmother');
    expect(readableDefinition('female equivalent of americano')).toBe('female equivalent of americano');
  });
});

describe('Chinese definitions made readable (Ane, 17 Dec 2026, the word page of 河)', () => {
  const zh = (definition: string) =>
    entryFrom(sectionsFor({ zh: [{ partOfSpeech: 'Noun', language: 'Chinese', definitions: [{ definition }] }] }, 'zh'), '河', undefined, 'zh')?.definitions[0]?.text;
  const tag = (letter: string, dialect: string) => `<span style="border-bottom: 1px dotted; cursor:help" title="${dialect}"><i>${letter}</i></span>`;

  it('keeps the measure words Mandarin uses, without the dialect letters', () => {
    const he = `river, especially a smaller river <span><span>(<i>Classifier</i>: <span lang="zh-Hant">條</span><span>／</span><span lang="zh-Hans">条</span> ${tag('m', 'Mandarin')} ${tag('c', 'Cantonese')};<span>&nbsp;</span><span>道</span> ${tag('m', 'Mandarin')})</span></span>`;
    expect(zh(he)).toBe('river, especially a smaller river (measure words: 條／条, 道)');
  });

  it('leaves out a list with no measure word for Mandarin', () => {
    expect(readableMeasureWords('field (Classifier: 笪 c)')).toBe('field');
    expect(readableMeasureWords('land (Classifier: 塊／块 m c; 笪 c)')).toBe('land (measure word: 塊／块)');
  });

  it('reads a definition kept from before the same way', () => {
    expect(readableMeasureWords('river. See usage note. (Classifier: 條 / 条 m c; 道 m)')).toBe('river. See usage note. (measure words: 條／条, 道)');
  });

  it('drops a pointer to a usage note the app does not show', () => {
    expect(withoutPointers('river, especially a smaller river. See usage note.')).toBe('river, especially a smaller river.');
    expect(withoutPointers('to go (see the usage notes below)')).toBe('to go');
    expect(withoutPointers('a notebook to see things in')).toBe('a notebook to see things in');
  });
});

describe('a shortening line on a word with meanings of its own (河: "short for 河粉")', () => {
  const he = (definitions: DictionaryEntry['definitions']): DictionaryEntry => ({ word: '河', phonetic: '', definitions });
  const short = { text: 'short for 河粉 (héfěn)', partOfSpeech: 'Noun', formOf: true as const, lemma: '河粉' };

  it('does not make the word wait for the longer word\'s page', () => {
    expect(lacksLemmaDefinitions(he([{ text: 'river', partOfSpeech: 'Noun' }, short]))).toBe(false);
  });

  it('does not offer the longer word\'s meanings, which the line already names', () => {
    // As entryFrom reads 河 in Chinese: the pointer after the meanings, the word it names kept as seeAlso.
    const read = { ...he([{ text: 'river', partOfSpeech: 'Noun' }, { text: 'short for 河粉 (héfěn)', partOfSpeech: 'Noun' }]), seeAlso: '河粉' };
    expect(lacksLemmaDefinitions(read)).toBe(false);
    const gerne = { word: 'gerne', phonetic: '', definitions: [{ text: 'gladly', partOfSpeech: 'Adverb' }, { text: 'alternative form of gern', partOfSpeech: 'Adverb' }], seeAlso: 'gern' };
    expect(lacksLemmaDefinitions(gerne)).toBe(true);
  });

  it('still fetches it for a word that is only a shortening', () => {
    expect(lacksLemmaDefinitions(he([short]))).toBe(true);
  });
});
