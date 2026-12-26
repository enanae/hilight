import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import type { LookupResult } from '../src/types';

// Pattern panel round (17 Dec 2026): a pattern is one card, filled in with the sentence, not a row for each word.
const lookupWord = vi.fn(async (_language: string, word: string): Promise<LookupResult> =>
  word === 'mantener' ? { ok: true, entry: { word, definitions: [{ partOfSpeech: 'verb', text: 'to keep, to maintain' }] } as never } : { ok: false, reason: 'not-found' },
);
vi.mock('../src/dictionary/lookup', () => ({ lookupWord: (language: string, word: string) => lookupWord(language, word) }));

const { PatternCard } = await import('../src/app/components/word-panel/PatternCard');

describe("a grammar pattern's card", () => {
  afterEach(cleanup);

  it("shows the pattern's words around this sentence's words, without a row for each of them", () => {
    const pieces = [{ own: '趁' }, { gap: '河馬從水裡出來吃草', before: '', after: '的時候', slots: [{ word: '河馬' }, { word: '草' }] }, { own: '的時候' }];
    const { container } = render(<PatternCard name="趁……的時候" pieces={pieces} definition="while …, taking the chance when …" lang="zh" level={null} />);
    expect(container.querySelector('.pattern-card-words')?.textContent).toBe('趁河馬從水裡出來吃草的時候');
    // No translator here, and the gap has many words: the definition as it is, and the name the words already say.
    expect(container.querySelector('.pattern-card-definition')?.textContent).toBe('while …, taking the chance when …');
    expect(container.querySelector('.pattern-card-name')).toBeNull();
    expect(container.querySelector('button')).toBeNull();
  });

  it("fills a one-word gap with that word's own definition, and names the pattern as the dictionary does", async () => {
    const pieces = [{ own: 'tratando de' }, { gap: 'mantener', before: 'tratando de ', after: ' la calma', slots: [{ word: 'mantener' }] }];
    const { container } = render(<PatternCard name="tratar de + infinitive" pieces={pieces} definition="try to" lang="es" level={null} />);
    expect(await screen.findByText('keep')).toBeTruthy();
    expect(container.querySelector('.pattern-card-definition')?.textContent).toBe('try to keep');
    expect(container.querySelector('.pattern-card-name')?.textContent).toBe('tratar de + infinitive');
  });

  it("is the button that opens the pattern, and its own words wear the pattern's level once saved", () => {
    const open = vi.fn();
    const pieces = [{ own: '要' }, { gap: '下雨', before: '', after: '', slots: [] }, { own: '了' }];
    const { container } = render(<PatternCard name="要……了" pieces={pieces} definition="about to" lang="zh" level={2} onOpen={open} />);
    expect([...container.querySelectorAll('.level-mark')].map((mark) => mark.textContent)).toEqual(['要', '了']);
    fireEvent.click(container.querySelector('button')!);
    expect(open).toHaveBeenCalledOnce();
  });
});

describe("a pattern's card where the device translates", () => {
  afterEach(cleanup);

  it("fills the gap with its part of the sentence's translation", async () => {
    vi.resetModules();
    vi.doMock('../src/translate/translator', async (original) => ({
      ...(await original<object>()),
      translationSupport: async () => 'ready',
      translateWord: async () => ({ words: ['the', 'hippo', 'comes', 'out'], sentence: '', run: 'the hippo comes out' }),
      knownWordTranslation: (_b: string, gap: string) => (gap === '河馬出來' ? { words: ['the', 'hippo', 'comes', 'out'], sentence: '', run: 'the hippo comes out' } : undefined),
    }));
    const { PatternCard: Card } = await import('../src/app/components/word-panel/PatternCard');
    const pieces = [{ own: '趁' }, { gap: '河馬出來', before: '趁', after: '的時候', slots: [{ word: '河馬' }, { word: '出來' }] }, { own: '的時候' }];
    const { container } = render(<Card name="趁……的時候" pieces={pieces} definition="while …, taking the chance when …" lang="zh" level={null} />);
    expect(container.querySelector('.pattern-card-definition')?.textContent).toBe('while the hippo comes out');
    expect(container.querySelector('.pattern-card-definition .pattern-card-gap')?.textContent).toBe('the hippo comes out');
    expect(container.querySelector('.pattern-card-rest')?.textContent).toBe('taking the chance when …');
    vi.doUnmock('../src/translate/translator');
  });
});
