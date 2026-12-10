/**
 * The Vocabulary word page's Define tab, its first (Ane, 10 Dec, option A of "Show all definitions on the word page"):
 * every definition, grouped by word type and by the dictionary word it belongs to; the one chosen sets the line under
 * the word and the History tab, and is saved as the word's pick everywhere. A link opens the page on its definition
 * without saving it.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WordSheet } from '../src/app/components/vocab/WordSheet';
import { defineGroups } from '../src/app/components/vocab/define-groups';
import { forgetPick, pickedSense } from '../src/app/sense-picks';
import type { DictionaryEntry } from '../src/types';

const BAJO: DictionaryEntry = {
  word: 'bajo',
  phonetic: '',
  lemma: 'bajar',
  definitions: [
    { partOfSpeech: 'Adjective', text: 'short (of little height)' },
    { partOfSpeech: 'Adjective', text: 'low, ground' },
    { partOfSpeech: 'Preposition', text: 'under' },
    { partOfSpeech: 'Verb', text: 'first-person singular present indicative of bajar', formOf: true, lemma: 'bajar' },
  ],
  lemmaDefinitions: [
    { partOfSpeech: 'Verb', text: 'to go down' },
    { partOfSpeech: 'Verb', text: 'to lower' },
  ],
} as DictionaryEntry;

vi.mock('../src/dictionary/lookup', () => ({
  lookupWord: vi.fn(async (_language: string, word: string) => (word === 'bajo' ? { ok: true, entry: BAJO } : { ok: false, reason: 'not-found' })),
  fetchLemmas: vi.fn(async () => new Map()),
}));
// bajo's own history is the adjective's (Latin bassus); bajar's is its own (Old Spanish baxar).
vi.mock('../src/dictionary/word-history', () => ({
  keptHistory: () => undefined,
  fetchWordHistory: async (_language: string, word: string) =>
    word === 'bajo'
      ? { kind: 'found', groups: [{ history: { first: 'From Latin bassus.', more: false, steps: [{ language: 'Latin', word: 'bassus' }], parts: [] }, partsOfSpeech: ['Adjective', 'Preposition'] }] }
      : word === 'bajar'
        ? { kind: 'found', groups: [{ history: { first: 'From Old Spanish baxar.', more: false, steps: [{ language: 'Old Spanish', word: 'baxar' }], parts: [] }, partsOfSpeech: ['Verb'] }] }
        : { kind: 'none' },
}));

function page(shownDefinition?: string) {
  return render(
    <WordSheet
      group={{ key: 'bajo', words: [{ word: 'bajo', level: 1 as const }] }}
      language="es"
      book={null}
      splitting={0}
      chapterOf={null}
      onReadThere={() => {}}
      family={null}
      backLabel="Back to list"
      onBack={() => {}}
      onOpenWord={() => {}}
      shownDefinition={shownDefinition}
    />,
  );
}

const headLine = () => document.querySelector('.vt-word-def')?.textContent?.replace(/\s+/g, ' ').trim();
const chosenRow = () => document.querySelector('.vt-define .meanings-pick[aria-pressed="true"]')?.textContent;

beforeEach(() => forgetPick('es', 'bajo'));
afterEach(cleanup);

describe('the groups of definitions', () => {
  it('groups the word\'s own definitions by word type, and the word it is a form of under its name', () => {
    const groups = defineGroups(BAJO, 'bajo');
    expect(groups.map((g) => [g.own ? '' : g.word, g.kind, g.senses.map((s) => s.text)])).toEqual([
      ['', 'adjective', ['short (of little height)', 'low, ground']],
      ['', 'preposition', ['under']],
      ['bajar', 'verb', ['to go down', 'to lower']],
    ]);
  });
});

describe('the Define tab', () => {
  it('opens first, with every definition, the first outlined, and says what form of bajar bajo is', async () => {
    page();
    expect(screen.getAllByRole('tab')[0]?.textContent).toBe('Define');
    await waitFor(() => expect(chosenRow()).toBe('short (of little height)'));
    expect([...document.querySelectorAll('.vt-define-kind')].map((h) => h.textContent)).toEqual(['Adjective', 'Preposition']);
    expect(document.querySelector('.vt-define-other')?.textContent).toBe('bajar');
    expect(document.querySelector('.vt-define-line')?.textContent).toBe('bajo is the first-person singular present indicative of bajar');
    expect(headLine()).toBe('short · adjective');
  });

  it('a definition chosen there is the word\'s pick everywhere, and sets the line under the word and the History tab', async () => {
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'to go down' }));
    expect(pickedSense('es', 'bajo')).toBe('to go down');
    expect(chosenRow()).toBe('to go down');
    expect(headLine()).toBe('to go down · verb · bajar');
    fireEvent.click(await screen.findByRole('tab', { name: 'History' }));
    await waitFor(() => expect([...document.querySelectorAll('.vt-history-word')].map((w) => w.textContent)).toEqual(['baxar', 'bajar']));
    fireEvent.click(screen.getByRole('tab', { name: 'Define' }));
    fireEvent.click(screen.getByRole('button', { name: 'under' }));
    fireEvent.click(await screen.findByRole('tab', { name: 'History' }));
    await waitFor(() => expect([...document.querySelectorAll('.vt-history-word')].map((w) => w.textContent)).toEqual(['bassus', 'bajo']));
  });

  it('opens on the definition a link was drawn with, closest in words ("under" for "underneath"), without saving it', async () => {
    page('underneath');
    await waitFor(() => expect(chosenRow()).toBe('under'));
    expect(headLine()).toBe('under · preposition');
    expect(pickedSense('es', 'bajo')).toBeNull();
  });
});
