import { act, cleanup, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DefinitionPopup } from '../src/app/components/DefinitionPopup';
import { DICTIONARY_UNREACHABLE, OFFLINE_MESSAGE } from '../src/app/components/word-panel/use-offline-notice';
import { WordSheet } from '../src/app/components/vocab/WordSheet';
import { definition, language, toasts } from '../src/app/state';
import { forgetRemembered, isDefinitionCached } from '../src/dictionary/definition-memory';
import { noteRequest, resetNetworkState } from '../src/dictionary/network';
import type { DictionaryEntry } from '../src/types';
import { putDefinition } from '../src/vocab/db';
import { loadWordTypes } from '../src/dictionary/word-types';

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
  it('say "Looking up…" on the low line, which names the word at once', () => {
    const popup = open();
    expect(popup.querySelector('.word-panel-low-word')?.textContent).toBe('casa');
    const line = popup.querySelector('.word-panel-low-gloss')!;
    expect(line.textContent).toBe('Looking up…');
    // Shown only after a wait worth showing (motion round 8).
    expect(line.classList.contains('hl-wait-words')).toBe(true);
  });

  it('are not shown for an entry this session has already read from the cache', async () => {
    await putDefinition('es', 'casa', 'wiktionary:12', ENTRY);
    expect(await isDefinitionCached('es', 'casa')).toBe(true);
    const popup = open();
    expect(popup.querySelector('.hl-ph-line')).toBeNull();
    expect(popup.textContent).toContain('house');
  });

  it('are a quiet line in a word\'s entry, which is skipped for a remembered entry', async () => {
    const props = { language: 'es', book: null, splitting: 0, note: null, chapterOf: null, onReadThere: () => {}, family: null, backLabel: 'Back to list', onBack: () => {}, onOpenWord: () => {} };
    const { container, unmount } = render(<WordSheet {...props} group={{ key: 'nube', words: [{ word: 'nube', level: 0 }] }} />);
    expect(container.querySelector('.vb-entry-meaning')?.textContent).toContain('Looking up the definition…');
    unmount();
    await putDefinition('es', 'casa', 'wiktionary:12', ENTRY);
    await isDefinitionCached('es', 'casa');
    // The line also waits for the language's word types (WordHead's `ready`), loaded once a session: on a busy machine
    // the file was not in yet when the page opened, and the line still said "Looking up the definition…" (deploys of
    // 12 and 14 Dec). The case here is a remembered entry, so the file is in first.
    await loadWordTypes('es');
    const shown = render(<WordSheet {...props} group={{ key: 'casa', words: [{ word: 'casa', level: 0 }] }} />);
    expect(shown.container.textContent).not.toContain('Looking up the definition…');
    expect(shown.container.querySelector('.vb-entry-meaning')?.textContent).toContain('house');
  });

});

describe('a slow lookup', () => {
  it('is said to a screen reader after 5 s; the line keeps saying "Looking up…"', () => {
    vi.useFakeTimers();
    const popup = open();
    act(() => void vi.advanceTimersByTime(4900));
    expect(popup.textContent).not.toContain('taking a while');
    act(() => void vi.advanceTimersByTime(200));
    expect(popup.textContent).toContain('HiLight is still waiting for the dictionary.');
    expect(popup.querySelector('.word-panel-low-gloss')?.textContent).toBe('Looking up…');
  });

  it('ends in "took too long" with Try again on the line', () => {
    const popup = open();
    act(() => {
      definition.value = { ...definition.value!, result: { ok: false, reason: 'timeout' } };
    });
    expect(popup.textContent).toContain('took too long');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});

describe('offline', () => {
  it('is said once per offline period, and the notice goes when the connection is back', () => {
    render(<DefinitionPopup />);
    act(() => noteRequest('unreachable'));
    act(() => noteRequest('unreachable'));
    act(() => noteRequest('unreachable'));
    // The device has a connection: only the dictionary is known to be out of reach.
    expect(toasts.value.map((t) => t.message)).toEqual([DICTIONARY_UNREACHABLE]);
    act(() => noteRequest('answered'));
    expect(toasts.value).toHaveLength(0);
    // A new offline period says it again, once.
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event('offline')));
    act(() => noteRequest('unreachable'));
    expect(toasts.value.map((t) => t.message)).toEqual([OFFLINE_MESSAGE]);
    onLine.mockRestore();
    act(() => void window.dispatchEvent(new Event('online')));
    expect(toasts.value).toHaveLength(0);
  });
});
