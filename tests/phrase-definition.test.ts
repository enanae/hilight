// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { cleanPhrase, phraseStore, type SavedPhrase } from '../src/phrases/store';
import { definitionOf, definitionText, lacksDefinition, ownDefinition, withFound } from '../src/phrases/definition';
import { phraseCandidates } from '../src/phrases/dictionary';
import { noTranslationLine, nothingFoundLine, shortLine } from '../src/phrases/why-none';
import type { LookupResult } from '../src/types';

const route = vi.hoisted(() => ({
  translationSupport: vi.fn(async (): Promise<unknown> => 'none'),
  translate: vi.fn(async (text: string) => `[${text}]`),
  targetLanguage: () => 'en',
}));
vi.mock('../src/translate/translator', () => route);

const entries = vi.hoisted(() => ({ phrases: {} as Record<string, string>, nouns: [] as string[], offline: false, asked: [] as string[][] }));
vi.mock('../src/dictionary/lookup', () => ({
  dictionaryAnsweredLately: () => false,
  lookupWord: vi.fn(),
  lookupExact: vi.fn(async (_lang: string, forms: readonly string[]): Promise<LookupResult> => {
    entries.asked.push([...forms]);
    if (entries.offline) return { ok: false, reason: 'offline' };
    const form = forms.find((f) => entries.phrases[f]);
    if (!form) return { ok: false, reason: 'not-found' };
    return { ok: true, entry: { word: form, phonetic: '', definitions: [{ partOfSpeech: entries.nouns.includes(form) ? 'Noun' : 'phrase', text: entries.phrases[form]! }] } };
  }),
}));

const row = (text: string, extra: Partial<SavedPhrase> = {}): SavedPhrase => ({
  language: 'es',
  id: text,
  text,
  words: text.split(' '),
  translation: null,
  sentence: null,
  book: null,
  level: 1,
  saved: '2026-12-01T00:00:00.000Z',
  ...extra,
});

describe("a phrase's definition and its source (PD1)", () => {
  it('names the source: the dictionary or the reader first, else the translation', () => {
    expect(definitionOf(row('a pesar de', { translation: 'despite' }))).toEqual({ shown: 'despite', text: 'despite', source: 'Translation' });
    const dictionary = row('echo de menos', { translation: 'I miss', definition: { text: 'to miss', from: 'dictionary', head: 'echar de menos' } });
    expect(definitionOf(dictionary)).toEqual({ shown: 'echar de menos: to miss', text: 'to miss', source: 'Dictionary' });
    expect(definitionText(dictionary)).toBe('to miss');
    expect(definitionOf(row('x y', { definition: { text: 'mine', from: 'yours' } }))?.source).toBe('Yours');
    expect(lacksDefinition(row('x y'))).toBe(true);
    expect(definitionOf(row('x y'))).toBeNull();
  });

  it('never lets a later find replace a dictionary entry or the reader’s own; the reader’s own replaces a dictionary entry', () => {
    const own = row('x y', { definition: { text: 'mine', from: 'yours' } });
    expect(withFound(own, { definition: { text: 'theirs', from: 'dictionary' }, translation: null })).toBe(own);
    const dict = row('x y', { definition: { text: 'entry', from: 'dictionary' } });
    expect(withFound(dict, { definition: { text: 'other', from: 'dictionary' }, translation: 'tr' })).toEqual({ ...dict, translation: 'tr' });
    expect(withFound(dict, { definition: { text: 'mine', from: 'yours' }, translation: null }).definition).toEqual({ text: 'mine', from: 'yours' });
    const translated = row('x y', { translation: 'first' });
    expect(withFound(translated, { definition: null, translation: 'second' })).toBe(translated);
    expect(ownDefinition('   ')).toBeNull();
    expect(ownDefinition(' to  miss ')).toEqual({ text: 'to miss', from: 'yours' });
  });

  it('keeps the source in a backup row; an older row, or a broken definition, keeps only its translation', () => {
    const kept = cleanPhrase({ ...row('x y'), definition: { text: 'entry', from: 'dictionary', head: 'x z' } });
    expect(kept?.definition).toEqual({ text: 'entry', from: 'dictionary', head: 'x z' });
    const old = cleanPhrase({ ...row('x y', { translation: 'tr' }) });
    expect(old?.definition).toBeUndefined();
    expect(definitionOf(old!)?.source).toBe('Translation');
    expect(cleanPhrase({ ...row('x y'), definition: { text: 'z', from: 'machine' } })?.definition).toBeUndefined();
    expect(cleanPhrase({ ...row('x y'), definition: { text: 'z', from: 'yours', head: 'no' } })?.definition).toEqual({ text: 'z', from: 'yours' });
  });
});

describe("a phrase's dictionary forms (PD2)", () => {
  const formOf = (word: string) => ({ echo: 'echar', dio: 'dar', da: 'dar' })[word] ?? word;

  it('asks as printed, then its words, then each in its dictionary form', () => {
    // Last, the verb as a reflexive one, in case its pronoun was left out of the selection ("dio cuenta").
    expect(phraseCandidates('es', 'Echo de menos', ['echo', 'de', 'menos'], formOf)).toEqual(['echo de menos', 'echar de menos', 'echarse de menos']);
    expect(phraseCandidates('es', 'da en el clavo', ['da', 'en', 'el', 'clavo'], formOf)).toEqual(['da en el clavo', 'dar en el clavo', 'darse en el clavo']);
    expect(phraseCandidates('es', 'dio cuenta', ['dio', 'cuenta'], formOf)).toContain('darse cuenta');
  });

  it('takes a first word that is a word of its own as the verb it is also a form of (phrase check, 9 Dec)', () => {
    const fr: Record<string, string[]> = { dit: ['dit', 'dire'], a: ['a', 'avoir'] };
    const frOf = (w: string) => fr[w]?.[0] ?? w;
    const frForms = (w: string) => fr[w] ?? [w];
    expect(phraseCandidates('fr', 'dit que', ['dit', 'que'], frOf, frForms)).toContain('dire que');
    expect(phraseCandidates('fr', 'a peur', ['a', 'peur'], frOf, frForms)).toContain('avoir peur');
  });

  it('puts the verb of a Swedish, Danish or Norwegian phrase in its dictionary form, with its reflexive and without "not"', () => {
    const sv: Record<string, string[]> = { bryr: ['bry'], var: ['var', 'vara'], kom: ['komma'] };
    const svForms = (w: string) => sv[w] ?? [w];
    const svOf = (w: string) => svForms(w)[0]!;
    expect(phraseCandidates('sv', 'bryr mig inte om', ['bryr', 'mig', 'inte', 'om'], svOf, svForms)).toContain('bry sig om');
    expect(phraseCandidates('sv', 'var till', ['var', 'till'], svOf, svForms)).toContain('vara till');
    expect(phraseCandidates('sv', 'inte alls', ['inte', 'alls'], svOf, svForms)).toContain('inte alls');
  });

  it('puts a German phrase’s verb last with its reflexive first, and keeps its nouns’ capitals', () => {
    const de: Record<string, string[]> = { machte: ['machen'], hatte: ['haben'], tages: ['Tag'], eines: ['ein'], hause: ['Haus'] };
    const deForms = (w: string) => de[w] ?? [w];
    const deOf = (w: string) => deForms(w)[0]!;
    expect(phraseCandidates('de', 'machte sich auf den Weg', ['machte', 'sich', 'auf', 'den', 'weg'], deOf, deForms)).toContain('sich auf den Weg machen');
    expect(phraseCandidates('de', 'hatte Spaß', ['hatte', 'spaß'], deOf, deForms)).toContain('Spaß haben');
    expect(phraseCandidates('de', 'Eines Tages', ['eines', 'tages'], deOf, deForms)).toContain('eines Tages');
    expect(phraseCandidates('de', 'nach Hause', ['nach', 'hause'], deOf, deForms)[0]).toBe('nach Hause');
    expect(phraseCandidates('de', 'gibt es', ['gibt', 'es'], deOf, deForms)).toContain('es gibt');
  });

  it('looks a Polish phrase up with its verb and its nouns in their dictionary form', () => {
    const pl: Record<string, string> = { boi: 'bać', porą: 'pora' };
    const plOf = (w: string) => pl[w] ?? w;
    expect(phraseCandidates('pl', 'boi się', ['boi', 'się'], plOf)).toContain('bać się');
    expect(phraseCandidates('pl', 'porą dnia', ['porą', 'dnia'], plOf)).toContain('pora dnia');
  });

  it('puts a Spanish reflexive pronoun after the verb', () => {
    expect(phraseCandidates('es', 'se dio cuenta', ['se', 'dio', 'cuenta'], formOf)).toEqual(['se dio cuenta', 'se dar cuenta', 'darse cuenta']);
    expect(phraseCandidates('fr', 'se dio cuenta', ['se', 'dio', 'cuenta'], formOf)).not.toContain('darse cuenta');
  });

  it('looks a phrase up as dictionaries list it: verb in its dictionary form, no subject, reflexive where listed (first-page check)', () => {
    const fr: Record<string, string> = { ai: 'avoir', allons: 'aller', promener: 'promener', ma: 'mon', assis: 'asseoir', est: 'être' };
    const frOf = (w: string) => fr[w] ?? w;
    expect(phraseCandidates('fr', "J'ai faim", ["j'", 'ai', 'faim'], frOf)).toContain('avoir faim');
    expect(phraseCandidates('fr', 'Allons nous promener', ['allons', 'nous', 'promener'], frOf)).toContain('aller se promener');
    expect(phraseCandidates('fr', 'Ma mère', ['ma', 'mère'], frOf)).not.toContain('mon mère');
  });

  it('drops a helper verb before a past participle and tries the second verb of a verb pair on its own (French set phrases)', () => {
    const fr: Record<string, string> = { ai: 'avoir', allons: 'aller', promener: 'promener', assis: 'asseoir', est: 'être', a: 'avoir', pris: 'prendre', peur: 'peur', faut: 'falloir', partir: 'partir' };
    const frOf = (w: string) => fr[w] ?? w;
    expect(phraseCandidates('fr', "s'est assis", ["s'", 'est', 'assis'], frOf)).toContain("s'asseoir");
    expect(phraseCandidates('fr', 'a pris peur', ['a', 'pris', 'peur'], frOf)).toContain('prendre peur');
    expect(phraseCandidates('fr', 'Allons nous promener', ['allons', 'nous', 'promener'], frOf)).toContain('se promener');
    expect(phraseCandidates('fr', "J'ai faim", ["j'", 'ai', 'faim'], frOf)).toContain('avoir faim');
    expect(phraseCandidates('fr', "J'ai faim", ["j'", 'ai', 'faim'], frOf)).not.toContain('faim');
    const ru: Record<string, string> = { машет: 'махать', рукой: 'рука' };
    expect(phraseCandidates('ru', 'машет рукой', ['машет', 'рукой'], (w) => ru[w] ?? w)).toContain('махать рукой');
    expect(phraseCandidates('ru', 'машет рукой', ['машет', 'рукой'], (w) => ru[w] ?? w)).not.toContain('махать рука');
  });

  it('joins a Japanese or Chinese phrase without spaces, as it is written (R18)', () => {
    const forms: Record<string, string> = { 待っ: '待つ', て: 'て', い: 'いる', た: 'た' };
    const candidates = phraseCandidates('ja', '雨やみを待っていた', ['雨', 'やみ', 'を', '待っ', 'て', 'い', 'た'], (w) => forms[w] ?? w);
    expect(candidates).toEqual(['雨やみを待っていた', '雨やみを待つているた']);
    expect(candidates.every((c) => !c.includes(' '))).toBe(true);
  });
});

describe('why there is no translation (PD3)', () => {
  it('says why in plain words, and after saving what happens next', () => {
    expect(noTranslationLine({ kind: 'download', mb: 42.1 }, 'Spanish', false)).toBe('There is no definition yet. To get one, download offline translation for Spanish (42 MB).');
    expect(noTranslationLine({ kind: 'download', mb: 42 }, 'Spanish', true)).toBe('There is no definition yet. To get one, download offline translation for Spanish (42 MB). HiLight adds it after the download.');
    expect(noTranslationLine({ kind: 'offline' }, 'Spanish', false)).toBe('There is no definition yet, because you are offline.');
    expect(noTranslationLine({ kind: 'offline' }, 'Spanish', true)).toBe('There is no definition yet, because you are offline. HiLight adds it when you are back online.');
    expect(noTranslationLine({ kind: 'none' }, 'Norwegian', true)).toBe('There is no definition yet, because there is no translator for Norwegian in this browser.');
    // The small panel's line: short enough for one phone line beside Ignore.
    expect(shortLine({ kind: 'download', mb: 42.1 }, 'Spanish')).toBe('Offline translation, 42 MB');
    expect(shortLine({ kind: 'download', mb: null }, 'Spanish')).toBe('Offline translation');
    expect(shortLine({ kind: 'offline' }, 'Spanish')).toBe('You are offline');
    expect(shortLine({ kind: 'offline' }, 'Spanish', true)).toBe('Added when you are online');
    expect(shortLine({ kind: 'none' }, 'Norwegian')).toBe('No translator for Norwegian');
    expect(shortLine({ kind: 'not-translated' }, 'Chinese')).toBe('No definition found');
    expect(noTranslationLine({ kind: 'not-translated' }, 'Chinese', true)).toBe('There is no definition yet, because this phrase could not be translated on this device.');
    expect(nothingFoundLine({ kind: 'not-translated' }, 'Chinese')).toBe('This is not in the dictionary, and this phrase could not be translated on this device.');
    expect(nothingFoundLine({ kind: 'none' }, 'Norwegian')).toBe('This is not in the dictionary, and there is no translator for Norwegian in this browser.');
  });
});

describe('saved phrases fill themselves in (PD5)', () => {
  beforeEach(async () => {
    vi.resetModules();
    entries.phrases = {};
    entries.offline = false;
    entries.asked = [];
    route.translationSupport.mockImplementation(async () => 'none');
    for (const saved of phraseStore.list('es')) await phraseStore.remove('es', saved.id);
  });

  async function freshFill() {
    const { fillIn, forgetTriedInVain } = await import('../src/phrases/fill-in');
    const { forgetPhraseLookups } = await import('../src/phrases/dictionary');
    const { phraseStore: store } = await import('../src/phrases/store');
    forgetTriedInVain();
    forgetPhraseLookups();
    return { fillIn, store };
  }

  it('gives the ones with none their dictionary entry, keeps the others as they are, and tries a phrase with nothing once', async () => {
    const { fillIn, store } = await freshFill();
    entries.phrases = { 'echo de menos': 'to miss' };
    await store.put(row('echo de menos'));
    await store.put(row('la sal del mar'));
    await store.put(row('a pesar de', { translation: 'despite' }));
    expect(await fillIn('es')).toBe(1);
    expect(store.get('es', 'echo de menos')?.definition).toEqual({ text: 'to miss', from: 'dictionary' });
    expect(store.get('es', 'la sal del mar')?.definition).toBeUndefined();
    expect(store.get('es', 'a pesar de')?.definition).toBeUndefined();
    const asked = entries.asked.length;
    expect(await fillIn('es')).toBe(0);
    // Nothing for la sal del mar: not asked again until the app starts again.
    expect(entries.asked.length).toBe(asked);
  });

  it('translates them when this device can without asking, and stops at once when offline', async () => {
    const { fillIn, store } = await freshFill();
    await store.put(row('la sal del mar'));
    entries.offline = true;
    expect(await fillIn('es')).toBe(0);
    entries.offline = false;
    route.translationSupport.mockImplementation(async () => 'ready');
    expect(await fillIn('es')).toBe(1);
    expect(store.get('es', 'la sal del mar')?.translation).toBe('[la sal del mar]');
  });

  it('forgets a kept translation that is still in the language of the book, and keeps the others', async () => {
    const { fillIn, store } = await freshFill();
    await store.put({ ...row('沾 了'), language: 'zh', translation: '澾' });
    await store.put({ ...row('吃 了'), language: 'zh', translation: 'Ate', formTranslation: { form: '吃', text: '喫' } });
    await fillIn('zh');
    expect(store.list('zh').map(({ translation }) => translation).sort()).toEqual(['Ate', null]);
    expect(store.list('zh').some((kept) => kept.formTranslation)).toBe(false);
  });
});

describe('a phrase whose dictionary entry is another use of the same words (26 Dec 2026)', () => {
  beforeEach(async () => {
    (await import('../src/phrases/dictionary')).forgetPhraseLookups();
    Object.assign(entries, { offline: false, nouns: ['me gusta', 'oveja negra'], phrases: { 'me gusta': 'like, thumbs up', 'oveja negra': 'black sheep', 'darse cuenta': 'to realise' } });
  });
  const found = async (printed: string, words: string[]) => (await import('../src/phrases/dictionary')).lookUpPhrase('es', printed, words);

  it('has no noun for a definition when it begins as a sentence does: "me gusta" is not "like, thumbs up"', async () => {
    expect((await found('Me gusta', ['me', 'gustar'])).kind).toBe('missing');
  });

  it('keeps the noun of any other phrase, and any other definition of a sentence', async () => {
    expect(await found('oveja negra', ['oveja', 'negra'])).toMatchObject({ definition: { text: 'black sheep' } });
    expect(await found('se dio cuenta', ['se', 'dar', 'cuenta'])).toMatchObject({ definition: { text: 'to realise' } });
  });
});
