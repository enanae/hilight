import { beforeEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import type { LookupResult } from '../src/types';

const lookupWord = vi.fn<(language: string, word: string) => Promise<LookupResult>>();
vi.mock('../src/dictionary/lookup', () => ({ lookupWord: (language: string, word: string) => lookupWord(language, word) }));

const meaningOpened = vi.fn();
vi.mock('../src/sound/feedback', () => ({ meaningOpened: () => meaningOpened(), holdTook: vi.fn() }));

const { defineWord } = await import('../src/app/actions');
const { definition, language } = await import('../src/app/state');

function span(attributes: Record<string, string>, text: string): HTMLElement {
  const element = document.createElement('span');
  element.className = 'hl-word';
  Object.assign(element.dataset, attributes);
  element.textContent = text;
  document.body.replaceChildren(element);
  return element;
}

const found = (word: string, text: string): LookupResult => ({
  ok: true,
  entry: { word, phonetic: '', definitions: [{ partOfSpeech: 'Noun', text }] },
});
const missing: LookupResult = { ok: false, reason: 'not-found' };

beforeEach(() => {
  lookupWord.mockReset();
  meaningOpened.mockReset();
  definition.value = null;
  language.value = 'ko';
});

describe('defineWord', () => {
  it('turns a page when the popup opens, not when it moves on to another word', () => {
    lookupWord.mockResolvedValue(missing);
    document.body.innerHTML = '<span class="hl-word" data-word="one">one</span> <span class="hl-word" data-word="two">two</span>';
    const [one, two] = document.querySelectorAll<HTMLElement>('.hl-word');
    defineWord(one!);
    defineWord(two!);
    expect(meaningOpened).toHaveBeenCalledOnce();
  });

  it("looks up a compound's parts when the compound has no entry", async () => {
    lookupWord.mockImplementation(async (_language, word) =>
      word === '이웃' ? found(word, 'neighbour') : word === '사람' ? found(word, 'person') : missing,
    );
    defineWord(span({ word: '이웃사람', parts: '이웃 사람' }, '이웃사람은'));
    await vi.waitFor(() => expect(definition.value?.result).not.toBeNull());
    expect(lookupWord.mock.calls.map((call) => call[1])).toEqual(['이웃사람', '이웃', '사람']);
    expect(definition.value?.partEntries?.map((entry) => entry.word)).toEqual(['이웃', '사람']);
    expect(definition.value?.printed).toBe('이웃사람은');
  });

  it('leaves the parts alone when the compound is found', async () => {
    lookupWord.mockResolvedValue(found('학교생활', 'school life'));
    defineWord(span({ word: '학교생활', parts: '학교 생활' }, '학교생활'));
    await vi.waitFor(() => expect(definition.value?.result).not.toBeNull());
    expect(lookupWord).toHaveBeenCalledOnce();
    expect(definition.value?.partEntries).toBeUndefined();
  });

  it('marks all pieces of the pressed word until the popup closes or another word is pressed', () => {
    lookupWord.mockResolvedValue(missing);
    document.body.innerHTML =
      '<p><span class="hl-word" data-word="word">W</span><b><span class="hl-word" data-word="word" data-cont="">ord</span></b> ' +
      '<span class="hl-word" data-word="two">two</span></p>';
    const [first, second, other] = document.querySelectorAll<HTMLElement>('.hl-word');
    defineWord(second!);
    expect([first, second, other].map((s) => s!.classList.contains('hl-pressed'))).toEqual([true, true, false]);
    defineWord(other!);
    expect([first, second, other].map((s) => s!.classList.contains('hl-pressed'))).toEqual([false, false, true]);
    definition.value = null;
    expect(document.querySelector('.hl-pressed')).toBeNull();
  });

  it("takes the word's neighbours and pieces from its own block only", () => {
    lookupWord.mockResolvedValue(missing);
    language.value = 'en';
    document.body.innerHTML =
      '<div><p><span class="hl-word" data-word="end">end</span></p>' +
      '<p><span class="hl-word" data-word="word" data-cont="">W</span><span class="hl-word" data-word="word" data-cont="">ord</span> ' +
      '<span class="hl-word" data-word="next">next</span></p></div>';
    defineWord(document.querySelectorAll<HTMLElement>('.hl-word')[1]!);
    const context = definition.value?.context;
    expect(context?.printed).toBe('Word');
    expect(context?.previous).toBeUndefined();
    expect(context?.next).toEqual({ printed: 'next', between: ' ' });
    expect(context?.before).toBe('');
  });

  it('keeps only the parts that have an entry', async () => {
    lookupWord.mockImplementation(async (_language, word) => (word === '사람' ? found(word, 'person') : missing));
    defineWord(span({ word: '이웃사람', parts: '이웃 사람' }, '이웃사람'));
    await vi.waitFor(() => expect(definition.value?.result).not.toBeNull());
    expect(definition.value?.partEntries?.map((entry) => entry.word)).toEqual(['사람']);
  });
});
