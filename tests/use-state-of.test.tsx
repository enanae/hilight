import { render as draw } from 'preact';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { useStateOf } from '../src/app/components/use-state-of';
import { PhraseView } from '../src/app/components/vocab/PhraseView';
import type { SavedPhrase } from '../src/phrases/store';

afterEach(cleanup);

function Count({ word }: { word: string }) {
  const [count, setCount] = useStateOf([word], 0);
  return <button onClick={() => { setCount((now) => now + 1); setCount((now) => now + 1); }}>{`${word} ${count}`}</button>;
}

describe('a choice that belongs to one word', () => {
  it('is kept while the word is, and starts again with another word, also on coming back', () => {
    const { rerender } = render(<Count word="casa" />);
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByRole('button').textContent).toBe('casa 2');
    rerender(<Count word="casa" />);
    expect(screen.getByRole('button').textContent).toBe('casa 2');
    rerender(<Count word="mesa" />);
    expect(screen.getByRole('button').textContent).toBe('mesa 0');
    rerender(<Count word="casa" />);
    expect(screen.getByRole('button').textContent).toBe('casa 0');
  });
});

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
