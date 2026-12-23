import { beforeEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import type { LookupResult } from '../src/types';

const missing: LookupResult = { ok: false, reason: 'not-found' };
vi.mock('../src/dictionary/lookup', () => ({ lookupWord: async () => missing }));

const { lastEncounter, recordEncounter } = await import('../src/app/encounters');
const { defineWord } = await import('../src/app/open-word');
await import('../src/app/actions');
const { definition, language } = await import('../src/app/state');

function paragraph(text: string, word: string): HTMLElement {
  const p = document.createElement('p');
  const [before, after] = text.split(word);
  const span = document.createElement('span');
  span.className = 'hl-word';
  span.dataset.word = word;
  span.textContent = word;
  p.append(before ?? '', span, after ?? '');
  document.body.replaceChildren(p);
  return span;
}

beforeEach(() => {
  localStorage.clear();
  definition.value = null;
  language.value = 'es';
});

describe('the last lookup of a word', () => {
  it('is remembered per language, and the newest replaces the older', () => {
    recordEncounter('es', 'gato', { sentence: 'El gato duerme.', book: 'Uno', at: 1 });
    recordEncounter('es', 'gato', { sentence: 'Vi un gato.', book: 'Dos', at: 2 });
    expect(lastEncounter('es', 'gato')).toEqual({ sentence: 'Vi un gato.', book: 'Dos', at: 2 });
    expect(lastEncounter('fr', 'gato')).toBeNull();
    expect(lastEncounter('es', 'constructor')).toBeNull();
  });

  it('keeps the newest 1,000 words of a language', () => {
    for (let i = 0; i < 1005; i++) recordEncounter('es', `w${i}`, { sentence: 's', book: '', at: i });
    expect(lastEncounter('es', 'w4')).toBeNull();
    expect(lastEncounter('es', 'w5')).not.toBeNull();
  });

  it('survives garbage in storage', () => {
    localStorage.setItem('hilight-encounters', '{"es":{"gato":5}}');
    expect(lastEncounter('es', 'gato')).toBeNull();
    localStorage.setItem('hilight-encounters', 'not json');
    expect(lastEncounter('es', 'gato')).toBeNull();
  });

  it('shows the earlier sentence when the word is looked up somewhere else', () => {
    defineWord(paragraph('El gato duerme. Nada más.', 'gato'));
    expect(definition.value?.lastSeen).toBeUndefined();
    defineWord(paragraph('Ayer vi un gato en la calle.', 'gato'));
    expect(definition.value?.lastSeen?.sentence).toBe('El gato duerme.');
    expect(lastEncounter('es', 'gato')?.sentence).toBe('Ayer vi un gato en la calle.');
  });

  it('shows nothing when the same sentence is opened again', () => {
    defineWord(paragraph('El gato duerme.', 'gato'));
    defineWord(paragraph('El gato duerme.', 'gato'));
    expect(definition.value?.lastSeen).toBeUndefined();
  });
});
