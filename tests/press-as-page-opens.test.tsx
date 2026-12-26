import { render as draw } from 'preact';
import { act } from '@testing-library/preact';
import { describe, expect, it } from 'vitest';
import { PhraseView } from '../src/app/components/vocab/PhraseView';
import type { SavedPhrase } from '../src/phrases/store';

describe("a saved phrase's page", () => {
  it('keeps the tab pressed the moment the page is drawn', async () => {
    const row: SavedPhrase = { language: 'es', id: 'volver a -ar', text: 'volver a + infinitive', words: ['volver', 'a', '-ar'], translation: null, sentence: null, book: null, level: 2, saved: '2026-12-01T10:00:00.000Z' };
    const place = document.body.appendChild(document.createElement('div'));
    const nothing = () => {};
    // Drawn without the test library, which runs the effects before it returns: a press can come before them.
    draw(<PhraseView row={row} form="volver a" onChoose={nothing} onOpenWord={nothing} onForget={null} onBack={nothing} book={null} chapterOf={null} onReadThere={nothing} />, place);
    place.querySelector<HTMLElement>('#vt-tab-similar')!.click();
    await act(() => new Promise((done) => setTimeout(done, 50)));
    expect(place.querySelector('#vt-tab-similar')!.getAttribute('aria-selected')).toBe('true');
    draw(null, place);
    place.remove();
  });
});
