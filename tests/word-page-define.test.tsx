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
import { forgetPick, pickedSense, pickSense } from '../src/app/sense-picks';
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

/** A word with a long list: eight definitions as a verb, one as a noun. */
const PASAR: DictionaryEntry = {
  word: 'pasar',
  phonetic: '',
  definitions: [
    ...['to pass', 'to happen', 'to spend (time)', 'to go through', 'to come in', 'to cross', 'to hand', 'to overtake'].map((text) => ({ partOfSpeech: 'Verb', text })),
    { partOfSpeech: 'Noun', text: 'a pass' },
  ],
} as DictionaryEntry;

vi.mock('../src/dictionary/lookup', () => ({
  lookupWord: vi.fn(async (_language: string, word: string) =>
    word === 'bajo' ? { ok: true, entry: BAJO } : word === 'pasar' ? { ok: true, entry: PASAR } : { ok: false, reason: 'not-found' },
  ),
  fetchLemmas: vi.fn(async () => new Map()),
}));
// bajo's own history is the adjective's (Latin bassus); bajar's is its own (Old Spanish baxar).
vi.mock('../src/dictionary/word-history', async (actual) => ({
  drawnAsCharacters: (await actual<typeof import('../src/dictionary/word-history')>()).drawnAsCharacters,
  keptHistory: () => undefined,
  fetchWordHistory: async (_language: string, word: string) =>
    word === 'bajo'
      ? { kind: 'found', groups: [{ history: { first: 'From Latin bassus.', more: false, steps: [{ language: 'Latin', word: 'bassus' }], parts: [] }, partsOfSpeech: ['Adjective', 'Preposition'] }] }
      : word === 'bajar'
        ? { kind: 'found', groups: [{ history: { first: 'From Old Spanish baxar.', more: false, steps: [{ language: 'Old Spanish', word: 'baxar' }], parts: [] }, partsOfSpeech: ['Verb'] }] }
        : { kind: 'none' },
}));

function page(shownDefinition?: string, word = 'bajo') {
  return render(
    <WordSheet
      group={{ key: word, words: [{ word, level: 1 as const }] }}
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

beforeEach(() => {
  forgetPick('es', 'bajo');
  forgetPick('es', 'pasar');
});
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

  it('puts the word type text uses most first, and keeps the order of those it does not know', () => {
    const used = (owner: string, kind: string) => (owner !== 'bajo' ? Infinity : kind === 'preposition' ? 0 : kind === 'adjective' ? 1 : Infinity);
    expect(defineGroups(BAJO, 'bajo', undefined, used).map((g) => g.kind)).toEqual(['preposition', 'adjective', 'verb']);
  });
});

describe('the Define tab', () => {
  it('opens first, with every definition, the most used word type first and outlined, and says what form of bajar bajo is', async () => {
    page();
    expect(screen.getAllByRole('tab')[0]?.textContent).toBe('Define');
    // Spanish text uses bajo as a preposition most (src/dictionary/word-types/es.txt), then as an adjective.
    await waitFor(() => expect(chosenRow()).toBe('under'));
    expect([...document.querySelectorAll('.vt-define-kind')].map((h) => h.textContent)).toEqual(['Preposition', 'Adjective']);
    expect(document.querySelector('.vt-define-other')?.textContent).toBe('bajar');
    expect(document.querySelector('.vt-define-line')?.textContent).toBe('bajo is the first-person singular present indicative of bajar');
    expect(headLine()).toBe('under · preposition');
    expect(document.querySelector('.vt-changed')).toBeNull();
  });

  it('a choice that changes the definition fades a fill over the line under the word and the tabs that follow it', async () => {
    page();
    await waitFor(() => expect(chosenRow()).toBe('under'));
    await screen.findByRole('tab', { name: 'Origin' });
    fireEvent.click(screen.getByRole('button', { name: 'under' }));
    expect(document.querySelector('.vt-changed')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'to go down' }));
    expect(document.querySelector('.vt-word-def .vt-changed')).not.toBeNull();
    await screen.findByRole('tab', { name: 'Origin' });
    const changedTabs = [...document.querySelectorAll('[role="tab"]')].filter((tab) => tab.querySelector('.vt-changed')).map((tab) => tab.textContent);
    expect(changedTabs).toEqual(['Forms', 'Origin']);
  });

  it('a long group shows five definitions and the chosen one further down, with "Show 2 more"', async () => {
    pickSense('es', 'pasar', 'to overtake');
    page(undefined, 'pasar');
    await waitFor(() => expect(chosenRow()).toBe('to overtake'));
    const verbs = () => [...document.querySelectorAll('.vt-define-group')][0]!.querySelectorAll('.meanings-pick');
    expect([...verbs()].map((row) => row.textContent)).toEqual(['to pass', 'to happen', 'to spend (time)', 'to go through', 'to come in', 'to overtake']);
    fireEvent.click(screen.getByRole('button', { name: 'Show 2 more' }));
    expect(verbs()).toHaveLength(8);
    expect(screen.queryByRole('button', { name: /^Show \d+ more$/ })).toBeNull();
  });

  it('a definition chosen there is the word\'s pick everywhere, and sets the line under the word and the History tab', async () => {
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'to go down' }));
    expect(pickedSense('es', 'bajo')).toBe('to go down');
    expect(chosenRow()).toBe('to go down');
    expect(headLine()).toBe('to go down · verb · bajar');
    fireEvent.click(await screen.findByRole('tab', { name: 'Origin' }));
    await waitFor(() => expect([...document.querySelectorAll('.vt-history-word')].map((w) => w.textContent)).toEqual(['baxar', 'bajar']));
    fireEvent.click(screen.getByRole('tab', { name: 'Define' }));
    fireEvent.click(screen.getByRole('button', { name: 'under' }));
    fireEvent.click(await screen.findByRole('tab', { name: 'Origin' }));
    await waitFor(() => expect([...document.querySelectorAll('.vt-history-word')].map((w) => w.textContent)).toEqual(['bassus', 'bajo']));
  });

  it('a definition of the dictionary word, chosen on a form, is the dictionary word\'s pick too, and one of the form\'s own is not', async () => {
    page();
    fireEvent.click(await screen.findByRole('button', { name: 'to go down' }));
    expect(pickedSense('es', 'bajar')).toBe('to go down');
    fireEvent.click(screen.getByRole('button', { name: 'under' }));
    expect(pickedSense('es', 'bajar')).toBe('to go down');
    pickSense('es', 'bajar', 'to lower');
    fireEvent.click(screen.getByRole('button', { name: 'to go down' }));
    expect(pickedSense('es', 'bajar')).toBe('to go down');
  });

  it('opens on the definition a link was drawn with, closest in words ("under" for "underneath"), without saving it', async () => {
    page('underneath');
    await waitFor(() => expect(chosenRow()).toBe('under'));
    expect(headLine()).toBe('under · preposition');
    expect(pickedSense('es', 'bajo')).toBeNull();
  });
});
