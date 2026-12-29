/**
 * Spanish and Italian verbs with pronouns joined to their end (domínate, dámelo, sentirsi) that Wiktionary has no
 * page for are looked up as their verb, and say what form they are (Ane, 10 Dec 2026). A Spanish verb that Wiktionary
 * lists as "only used in me escabullía" is a form of escabullirse, not of the pronoun me.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetCompounds } from '../src/dictionary/compound-parts';
import { lookupWord } from '../src/dictionary/lookup';
import { forgetMisses } from '../src/dictionary/wiktionary-lookup';
import { forgetRemembered } from '../src/dictionary/definition-memory';
import { joinedPronouns } from '../src/dictionary/joined-pronouns';
import { entryFrom, sectionsFor } from '../src/dictionary/wiktionary';
import { getDefinitionFrom } from '../src/vocab/db';

vi.mock('../src/vocab/db', () => ({
  getDefinitionFrom: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

const fetchMock = vi.fn<typeof fetch>();

/** Wiktionary's form-of markup, cut down. */
const link = (word: string) => `<span class="form-of-definition-link"><i class="Latn mention" lang="es"><a href="/wiki/${word}#Spanish">${word}</a></i></span>`;
const formOf = (form: string, lemma: string) => `<span class="form-of-definition use-with-mention">${form} of ${link(lemma)}</span>`;
const verb = (language: string, name: string, ...definitions: string[]) => ({
  [language]: [{ partOfSpeech: 'Verb', language: name, definitions: definitions.map((definition) => ({ definition })) }],
});

const PAGES: Record<string, unknown> = {
  domina: verb('es', 'Spanish', `inflection of ${link('dominar')}:`),
  dominar: verb('es', 'Spanish', 'to dominate; to hold sway'),
  dominarse: verb('es', 'Spanish', formOf('infinitive', 'dominar') + ' combined with se'),
  queja: { es: [{ partOfSpeech: 'Noun', language: 'Spanish', definitions: [{ definition: 'complaint' }] }, { partOfSpeech: 'Verb', language: 'Spanish', definitions: [{ definition: formOf('second-person singular imperative', 'quejar') }] }] },
  quejar: verb('es', 'Spanish', 'to grieve'),
  quejarse: verb('es', 'Spanish', 'to complain'),
  levantar: verb('es', 'Spanish', 'to lift, raise'),
  el: { es: [{ partOfSpeech: 'Article', language: 'Spanish', definitions: [{ definition: 'the' }] }] },
  sentire: verb('it', 'Italian', 'to hear; to feel'),
  alza: verb('it', 'Italian', `inflection of ${link('alzare')}:`),
  alzare: verb('it', 'Italian', 'to raise, lift'),
  alzarsi: verb('it', 'Italian', 'to get up'),
  escabullía: verb('es', 'Spanish', `<span class="form-of-definition use-with-mention">only used in ${link('me')} ${link('escabullía')}, first-person singular imperfect indicative of ${link('escabullirse')}</span>`),
  escabullirse: verb('es', 'Spanish', 'to slip away, to sneak off'),
  me: { es: [{ partOfSpeech: 'Pronoun', language: 'Spanish', definitions: [{ definition: 'me' }] }] },
};

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset().mockImplementation(async (input) => {
    const url = new URL(String(input));
    const page = decodeURIComponent(url.pathname.split('/definition/')[1] ?? '');
    if (page in PAGES) return new Response(JSON.stringify(PAGES[page]));
    if (url.searchParams.get('prop') === 'sections') return new Response(JSON.stringify({ error: { code: 'missingtitle' } }));
    return new Response(JSON.stringify({ title: 'Not found' }), { status: 404 });
  });
  forgetMisses();
  forgetCompounds();
  forgetRemembered();
});

describe('reading a word as a verb with joined pronouns', () => {
  it('reads Spanish imperatives, infinitives and gerunds from the starter book and Harry Potter', () => {
    expect(joinedPronouns('es', 'domínate')).toEqual({ verbs: ['domina'], pronouns: ['te'], form: 'imperative', reflexive: true });
    expect(joinedPronouns('es', 'dámelo')).toMatchObject({ verbs: ['da'], pronouns: ['me', 'lo'], form: 'imperative', reflexive: false });
    expect(joinedPronouns('es', 'decírselo')).toMatchObject({ verbs: ['decir'], pronouns: ['se', 'lo'], form: 'infinitive' });
    expect(joinedPronouns('es', 'levantarse')).toMatchObject({ verbs: ['levantar'], pronouns: ['se'], form: 'infinitive', reflexive: true });
    expect(joinedPronouns('es', 'mírame')).toMatchObject({ verbs: ['mira'], pronouns: ['me'], form: 'imperative', reflexive: false });
    expect(joinedPronouns('es', 'saludándola')).toMatchObject({ verbs: ['saludando'], pronouns: ['la'], form: 'gerund' });
    expect(joinedPronouns('es', 'acompáñenme')).toMatchObject({ verbs: ['acompañen'], pronouns: ['me'], form: 'imperative' });
    expect(joinedPronouns('es', 'hazlo')).toMatchObject({ verbs: ['haz'], pronouns: ['lo'], form: 'imperative' });
    expect(joinedPronouns('es', 'sentémonos')).toMatchObject({ verbs: ['sentemos'], pronouns: ['nos'], form: 'imperative', reflexive: true });
    expect(joinedPronouns('es', 'sentaos')).toMatchObject({ verbs: ['sentad'], pronouns: ['os'], form: 'imperative', reflexive: true });
  });

  it('keeps an accent the verb has of its own as a second spelling (envíame, reírse)', () => {
    expect(joinedPronouns('es', 'envíame')?.verbs).toEqual(['envia', 'envía']);
    expect(joinedPronouns('es', 'reírse')?.verbs).toEqual(['reír', 'reir']);
    expect(joinedPronouns('es', 'tráeme')?.verbs).toEqual(['trae']);
  });

  it('leaves Spanish words that do not end like a verb with pronouns', () => {
    expect(joinedPronouns('es', 'escabullía')).toBeNull();
    expect(joinedPronouns('es', 'casa')).toBeNull();
    expect(joinedPronouns('es', 'zapatos')).toBeNull();
    // An accent and an ending like lo or la, but no imperative before it (the fetch-ahead test asked for "capitu").
    expect(joinedPronouns('es', 'capítulo')).toBeNull();
    expect(joinedPronouns('es', 'película')).toBeNull();
    expect(joinedPronouns('es', 'artículo')).toBeNull();
  });

  it('reads Italian infinitives, gerunds and imperatives from the starter book', () => {
    expect(joinedPronouns('it', 'sentirsi')).toMatchObject({ verbs: ['sentire'], pronouns: ['si'], form: 'infinitive', reflexive: true });
    expect(joinedPronouns('it', 'andarsene')).toMatchObject({ verbs: ['andare'], pronouns: ['se', 'ne'], form: 'infinitive' });
    expect(joinedPronouns('it', 'fermandosi')).toMatchObject({ verbs: ['fermando'], pronouns: ['si'], form: 'gerund' });
    expect(joinedPronouns('it', 'prestargli')).toMatchObject({ verbs: ['prestare'], pronouns: ['gli'], form: 'infinitive', reflexive: false });
    expect(joinedPronouns('it', 'guardami')).toMatchObject({ verbs: ['guarda'], pronouns: ['mi'], form: 'imperative' });
    expect(joinedPronouns('it', 'dimmelo')).toMatchObject({ verbs: ["di'", 'di'], pronouns: ['me', 'lo'], form: 'imperative' });
    expect(joinedPronouns('it', 'porlo')).toMatchObject({ verbs: ['porre'], form: 'infinitive' });
  });

  it('has no rules for Portuguese, which joins its pronouns with a hyphen', () => {
    expect(joinedPronouns('pt', 'levantou')).toBeNull();
  });
});

describe('looking up a verb with joined pronouns that has no page', () => {
  it('finds domínate as the imperative of dominar combined with te, with dominar\'s definitions', async () => {
    const result = await lookupWord('es', 'domínate');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.entry.word).toBe('domínate');
    expect(result.entry.lemma).toBe('dominar');
    expect(result.entry.definitions).toEqual([{ partOfSpeech: 'Verb', text: 'imperative of dominar combined with te', formOf: true, lemma: 'dominar' }]);
    expect(result.entry.lemmaDefinitions?.map((d) => d.text)).toEqual(['to dominate; to hold sway']);
  });

  it('takes the meaning from the reflexive verb when it has meanings of its own (quéjate: quejarse)', async () => {
    const result = await lookupWord('es', 'quéjate');
    expect(result.ok && result.entry.definitions[0]?.text).toBe('imperative of quejarse');
    expect(result.ok && result.entry.lemmaDefinitions?.map((d) => d.text)).toEqual(['to complain']);
  });

  it('finds an infinitive with a pronoun (levantarme) as that infinitive', async () => {
    const result = await lookupWord('es', 'levantarme');
    expect(result.ok && result.entry.definitions[0]?.text).toBe('infinitive of levantar combined with me');
    expect(result.ok && result.entry.lemmaDefinitions?.map((d) => d.text)).toEqual([expect.stringMatching(/^to raise, to lift/), 'to lift, raise']);
  });

  it('finds Italian alzati as the imperative of alzarsi, whose meaning it takes, and sentirti as sentire combined with ti', async () => {
    const alzati = await lookupWord('it', 'alzati');
    expect(alzati.ok && alzati.entry.definitions[0]?.text).toBe('imperative of alzarsi');
    expect(alzati.ok && alzati.entry.lemmaDefinitions?.map((d) => d.text)).toEqual(['to get up']);
    const sentirti = await lookupWord('it', 'sentirti');
    expect(sentirti.ok && sentirti.entry.definitions[0]?.text).toBe('infinitive of sentire combined with ti');
    // HiLight's own words for sentire (src/dictionary/usual-senses/it.txt) come before the dictionary's.
    expect(sentirti.ok && sentirti.entry.lemmaDefinitions?.map((d) => d.text)).toEqual(['to feel; to hear', 'to hear; to feel']);
  });

  it('never gives a word that only looks like a verb with pronouns another kind of word\'s entry (ellos is not el + los)', async () => {
    const result = await lookupWord('es', 'ellos');
    // Only the app's own definition of the pronoun, which stands in for a page the dictionary did not give.
    expect(result.ok && result.entry.definitions.map((d) => d.text)).toEqual(['they, them']);
  });
});

describe('a Spanish verb used only with its pronoun', () => {
  it('is a form of the verb named after "of", not of the pronoun in "only used in me escabullía"', async () => {
    const result = await lookupWord('es', 'escabullía');
    expect(result.ok && result.entry.lemma).toBe('escabullirse');
    expect(result.ok && result.entry.lemmaDefinitions?.map((d) => d.text)).toEqual(['to slip away, to sneak off']);
  });

  it('still takes the first link when none follows "of" ("contraction of à + le" keeps à)', () => {
    const data = { fr: [{ partOfSpeech: 'Contraction', definitions: [{ definition: `<span class="form-of-definition use-with-mention">contraction of ${link('à')} + ${link('le')}</span>` }] }] };
    expect(entryFrom(sectionsFor(data, 'fr'), 'au')?.lemma).toBe('à');
  });

  it('looks escabullía up again when it was cached as a form of me', async () => {
    const stale = { word: 'escabullía', phonetic: '', definitions: [{ partOfSpeech: 'Verb', text: 'only used in me escabullía, first-person singular imperfect indicative of escabullirse', formOf: true as const, lemma: 'me' }], lemma: 'me' };
    vi.mocked(getDefinitionFrom).mockResolvedValueOnce({ entry: stale, source: 'wiktionary:12' });
    const result = await lookupWord('es', 'escabullía');
    expect(result.ok && result.entry.lemma).toBe('escabullirse');
  });
});
