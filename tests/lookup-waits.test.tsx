import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DefinitionPopup, OFFLINE_MESSAGE } from '../src/app/components/DefinitionPopup';
import { WordSheet } from '../src/app/components/vocab/WordSheet';
import { definition, language, toasts } from '../src/app/state';
import { forgetRemembered, isDefinitionCached } from '../src/dictionary/definition-memory';
import { noteRequest, resetNetworkState } from '../src/dictionary/network';
import type { DictionaryEntry } from '../src/types';
import { putDefinition } from '../src/vocab/db';

const ENTRY: DictionaryEntry = {
  word: 'casa',
  phonetic: '',
  definitions: [
    { partOfSpeech: 'Noun', text: 'house' },
    { partOfSpeech: 'Noun', text: 'home' },
  ],
};

beforeEach(() => {
  definition.value = null;
  toasts.value = [];
  language.value = 'es';
  forgetRemembered();
  resetNetworkState();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function open(word = 'casa') {
  render(<DefinitionPopup />);
  act(() => {
    definition.value = { word, anchor: new DOMRect(20, 100, 40, 20), result: null };
  });
  return screen.getByRole('dialog');
}

describe('placeholders while a definition loads', () => {
  it('stand where the meaning will be, under the heading, which names the word at once, and tell a screen reader', () => {
    const popup = open();
    const placeholder = popup.querySelector('.hl-popup-loading.hl-placeholder')!;
    expect(placeholder).not.toBeNull();
    // The popup's heading is the word itself, shown before the entry arrives: no bar in its place.
    expect(popup.querySelector('.hl-popup-head .hl-popup-word')?.textContent).toBe('casa');
    expect(placeholder.querySelector('.hl-popup-word')).toBeNull();
    expect(placeholder.classList.contains('here-meaning')).toBe(true);
    expect(placeholder.querySelectorAll('.hl-ph-line')).toHaveLength(1);
    expect(placeholder.querySelector('.visually-hidden')?.textContent).toBe('Looking up…');
  });

  it('are not shown for an entry this session has already read from the cache', async () => {
    await putDefinition('es', 'casa', 'wiktionary:4', ENTRY);
    expect(await isDefinitionCached('es', 'casa')).toBe(true);
    const popup = open();
    expect(popup.querySelector('.hl-ph-line')).toBeNull();
    expect(popup.textContent).toContain('house');
  });

  it('are a quiet line in a word\'s entry, which is skipped for a remembered entry', async () => {
    const props = { language: 'es', book: null, splitting: 0, note: null, chapterOf: null, onReadThere: () => {}, family: null, steps: { previous: null, next: null, orderName: 'Recent', onStep: () => {} }, backLabel: 'Back to list', onBack: () => {}, onOpenWord: () => {} };
    const { container, unmount } = render(<WordSheet {...props} group={{ key: 'nube', words: [{ word: 'nube', level: 0 }] }} />);
    expect(container.querySelector('.vb-entry-meaning')?.textContent).toContain('Looking up the definition…');
    unmount();
    await putDefinition('es', 'casa', 'wiktionary:4', ENTRY);
    await isDefinitionCached('es', 'casa');
    const shown = render(<WordSheet {...props} group={{ key: 'casa', words: [{ word: 'casa', level: 0 }] }} />);
    expect(shown.container.textContent).not.toContain('Looking up the definition…');
    expect(shown.container.querySelector('.vb-entry-meaning')?.textContent).toContain('house');
  });

});

describe('a slow lookup', () => {
  it('says so after 5 s and offers to keep waiting or stop; Stop shows the slow-answer message with Try again', () => {
    vi.useFakeTimers();
    const popup = open();
    act(() => void vi.advanceTimersByTime(4900));
    expect(popup.textContent).not.toContain('slow to answer');
    act(() => void vi.advanceTimersByTime(200));
    expect(popup.textContent).toContain('The dictionary is taking a while to answer.');
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(definition.value?.result).toEqual({ ok: false, reason: 'timeout' });
    expect(popup.textContent).toContain('took too long');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('Keep waiting hides the message and keeps the placeholders', () => {
    vi.useFakeTimers();
    const popup = open();
    act(() => void vi.advanceTimersByTime(5000));
    fireEvent.click(screen.getByRole('button', { name: 'Keep waiting' }));
    expect(popup.textContent).not.toContain('slow to answer');
    expect(popup.querySelector('.hl-ph-line')).not.toBeNull();
    act(() => void vi.advanceTimersByTime(10_000));
    expect(popup.textContent).not.toContain('slow to answer');
  });
});

describe('offline', () => {
  it('is said once per offline period, and the notice goes when the connection is back', () => {
    render(<DefinitionPopup />);
    act(() => noteRequest('unreachable'));
    act(() => noteRequest('unreachable'));
    act(() => noteRequest('unreachable'));
    expect(toasts.value.filter((t) => t.message === OFFLINE_MESSAGE)).toHaveLength(1);
    act(() => noteRequest('answered'));
    expect(toasts.value.filter((t) => t.message === OFFLINE_MESSAGE)).toHaveLength(0);
    // A new offline period says it again, once.
    act(() => void window.dispatchEvent(new Event('offline')));
    act(() => noteRequest('unreachable'));
    expect(toasts.value.filter((t) => t.message === OFFLINE_MESSAGE)).toHaveLength(1);
    act(() => void window.dispatchEvent(new Event('online')));
    expect(toasts.value).toHaveLength(0);
  });
});
