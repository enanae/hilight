import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/dictionary/lookup', () => ({ lookupWord: vi.fn() }));
vi.mock('../src/dictionary/fetch-ahead-page', () => ({ mayLookAhead: () => true, printedAt: () => null, fetchAheadKey: (l: string, w: string) => `${l}\n${w}` }));

const { nextStops } = await import('../src/app/next-words-ahead');

/** A shadow root holding the words, each as markup like `<span class="hl-word" ...>`. */
function page(html: string): ShadowRoot {
  const host = document.createElement('div');
  document.body.append(host);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<p>${html}</p>`;
  return root;
}

const word = (text: string, attributes = 'data-level="0"') => `<span class="hl-word" data-word="${text}" ${attributes}>${text}</span> `;

describe('nextStops', () => {
  it('gives the next two words Next word stops at, passing over names, grammar words, known words and repeats', () => {
    const root = page(
      word('tingi') +
        word('bodde') +
        word('Tingi', 'data-name=""') +
        word('og', 'data-grammar=""') +
        word('sammen', 'data-level="2"') +
        word('bodde') +
        word('med') +
        word('bestemoren'),
    );
    const from = root.querySelectorAll<HTMLElement>('.hl-word')[1]!;
    expect(nextStops(from, 'not-known').map((s) => s.dataset.word)).toEqual(['med', 'bestemoren']);
  });

  it('stops at known words too when the mode does', () => {
    const root = page(word('bodde') + word('sammen', 'data-level="2"') + word('med'));
    const from = root.querySelector<HTMLElement>('.hl-word')!;
    expect(nextStops(from, 'every').map((s) => s.dataset.word)).toEqual(['sammen', 'med']);
  });

  it('goes on into the next paragraph, and skips a word piece cut by markup', () => {
    const root = page(word('bodde') + '<b>' + word('kuene') + '</b><span class="hl-word" data-word="kuene" data-cont="">ne</span>');
    root.append(Object.assign(document.createElement('p'), { innerHTML: word('soldatene') }));
    const from = root.querySelector<HTMLElement>('.hl-word')!;
    expect(nextStops(from, 'not-known').map((s) => s.dataset.word)).toEqual(['kuene', 'soldatene']);
  });
});
