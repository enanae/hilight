/**
 * What a tap, a click, a hold and a drag on the page do to a word (code health week, 23 Dec 2026): the answers
 * actions.ts gives the reader, written down as they are before that code moves to files of its own. The gestures
 * themselves are told apart in reader/gestures.ts (gestures.test.ts); whole screens are checked in e2e/.
 */
import { signal, type Signal } from '@preact/signals';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Book, Level, LookupResult } from '../src/types';

type Options = Parameters<typeof import('../src/reader/reader').createReader>[0];
const { heard, lookupWord } = vi.hoisted(() => ({
  heard: { options: undefined as unknown, set: [] as { word: string | undefined; level: number }[] },
  lookupWord: vi.fn(),
}));
vi.mock('../src/dictionary/lookup', () => ({ lookupWord }));
vi.mock('../src/reader/reader', () => ({
  createReader: (options: unknown) => {
    heard.options = options;
    return {
      book: signal<Book | null>(null),
      busy: signal(false),
      marking: signal(false),
      sectionIndex: signal(0),
      partLabel: signal('Capítulo 1'),
      wordBeside: vi.fn(() => null),
      stepsStartAt: () => {},
      close: vi.fn(),
      setLanguage: vi.fn(),
      levelAfter: (span: HTMLElement) => ((Number(span.dataset.level) || 0) === 0 ? 1 : 2),
      setLevel: async (span: HTMLElement, level: Level) => {
        heard.set.push({ word: span.dataset.word, level });
        span.dataset.level = String(level);
      },
    };
  },
}));

const { RING_CANCELLED } = await import('../src/app/taps');
const { defineWord, extendSelection } = await import('../src/app/open-word');
const { markWith } = await import('../src/app/word-mode');
const { openCardInVocabulary, openPhraseInVocabulary } = await import('../src/app/word-in-vocabulary');
const { pressedWordSpan } = await import('../src/app/pressed-word');
const { reader } = await import('../src/app/book-reader');
await import('../src/app/actions');
const { definition, language, lastLooked, modal, panel, vocabularySeek, wordSplitting } = await import('../src/app/state');
const { gestureScheme } = await import('../src/app/gesture-scheme');
const { clickChangesLevel, levelRing } = await import('../src/app/level-ring');
const { closePhrase, openPhrase, phrase, shownPhrase } = await import('../src/app/phrase-selection');
const { fixStep, wordTab } = await import('../src/app/panel-state');
const { waitingMarks } = await import('../src/vocab/quick-marks');
const { lastEncounter } = await import('../src/app/encounters');
const { wasOpenedByTap } = await import('../src/app/opened-by-tap');
const { shownTip } = await import('../src/app/tips');
const { pageSaid, resetSaid } = await import('../src/app/announce');

const page = heard.options as Required<Options>;
const FINGER = true;
const MOUSE = false;

const book = { title: 'Cuentos', author: 'Autora', language: 'es', toc: [], sectionCount: 1 } as unknown as Book;

/** A page with a heading and a sentence, both holding "casa", and Marta's name. */
function showPage(): void {
  const word = (key: string, text = key, more = '') => `<span class="hl-word" data-word="${key}" ${more}>${text}</span>`;
  document.body.innerHTML =
    `<h2>${word('casa', 'Casa')}</h2>` +
    `<p>${word('la', 'La')} ${word('casa')} ${word('de')} ${word('marta', 'Marta', 'data-name=""')} ${word('era')} ${word('muy')} ${word('grande')}.</p>`;
}
const spans = (key: string) => [...document.querySelectorAll<HTMLElement>(`[data-word="${key}"]`)];
const inText = (key: string) => spans(key).at(-1)!;
const opened = () => definition.value?.word ?? null;

/** Mark the open word Learning with the panel going on, to the word `key`. */
function markAndMoveOnTo(key: string): void {
  vi.mocked(reader.wordBeside).mockReturnValueOnce(inText(key));
  markWith(1, true, 'button');
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  localStorage.clear();
  lookupWord.mockReset();
  lookupWord.mockResolvedValue({ ok: false, reason: 'not-found' } satisfies LookupResult);
  heard.set.length = 0;
  closePhrase();
  definition.value = null;
  panel.value = null;
  vocabularySeek.value = null;
  levelRing.value = null;
  gestureScheme.value = 'hold-menu';
  clickChangesLevel.value = true;
  shownTip.value = null;
  resetSaid();
  language.value = 'es';
  (reader.book as Signal<Book | null>).value = book;
  showPage();
});

describe('a finger’s tap that gives the definition (the default)', () => {
  it('opens the word, and leaves its level alone', () => {
    page.onTapWord(inText('casa'), FINGER);
    expect(opened()).toBe('casa');
    expect(heard.set).toEqual([]);
    expect(wasOpenedByTap('es', 'casa')).toBe(true);
  });

  it('opens the word tapped next in its place', () => {
    page.onTapWord(inText('casa'), FINGER);
    page.onTapWord(inText('grande'), FINGER);
    expect(opened()).toBe('grande');
    expect(pressedWordSpan()).toBe(inText('grande'));
  });

  it('ends the Fix step: the tap asks for the word’s own card', () => {
    fixStep.value = true;
    wordTab.value = 'history';
    page.onTapWord(inText('casa'), FINGER);
    expect(fixStep.value).toBe(false);
    expect(wordTab.value).toBe('here');
  });

  it('just beside a word opens it too', () => {
    expect(page.onTapNear(inText('casa'))).toBe(true);
    expect(opened()).toBe('casa');
  });
});

describe('a finger’s tap that marks the word', () => {
  beforeEach(() => {
    gestureScheme.value = 'ring';
  });

  it('takes a word with no level to Learning, and notes the sentence it was tapped in', async () => {
    page.onTapWord(inText('casa'), FINGER);
    expect(heard.set).toEqual([{ word: 'casa', level: 1 }]);
    expect(opened()).toBeNull();
    await vi.waitFor(() => expect(waitingMarks('es', () => 1)).toHaveLength(1));
    expect(waitingMarks('es', () => 1)[0]).toMatchObject({ word: 'casa', level: 1, section: 0, sentence: 'La casa de Marta era muy grande.' });
    expect(lastEncounter('es', 'casa')?.sentence).toBe('La casa de Marta era muy grande.');
  });

  it('in a heading, notes the first sentence of the text that has the word instead', async () => {
    page.onTapWord(spans('casa')[0]!, FINGER);
    await vi.waitFor(() => expect(waitingMarks('es', () => 1)).toHaveLength(1));
    expect(waitingMarks('es', () => 1)[0]!.sentence).toBe('La casa de Marta era muy grande.');
  });

  it('takes a Learning word to Known, which is not noted as waiting for a level', async () => {
    inText('casa').dataset.level = '1';
    page.onTapWord(inText('casa'), FINGER);
    expect(heard.set).toEqual([{ word: 'casa', level: 2 }]);
    await Promise.resolve();
    expect(waitingMarks('es', () => 2)).toEqual([]);
  });

  it('opens a Known word’s definition', () => {
    inText('casa').dataset.level = '2';
    page.onTapWord(inText('casa'), FINGER);
    expect(heard.set).toEqual([]);
    expect(opened()).toBe('casa');
  });

  it('opens a name’s definition: a name has no level to change', () => {
    page.onTapWord(inText('marta'), FINGER);
    expect(heard.set).toEqual([]);
    expect(opened()).toBe('marta');
  });

  it('closes a definition open elsewhere, so that it never covers the word marked', () => {
    defineWord(inText('grande'));
    page.onTapWord(inText('casa'), FINGER);
    expect(opened()).toBeNull();
  });

  it('just beside a word is left to the reader', () => {
    expect(page.onTapNear(inText('casa'))).toBe(false);
    expect(opened()).toBeNull();
  });
});

describe('a mouse', () => {
  it('a click moves the word one level along', () => {
    page.onTapWord(inText('casa'), MOUSE);
    expect(heard.set).toEqual([{ word: 'casa', level: 1 }]);
    expect(opened()).toBeNull();
    expect(page.clickMovesOn()).toBe(true);
  });

  it('a click with a definition open moves the level and opens the word clicked', () => {
    defineWord(inText('grande'));
    page.onTapWord(inText('casa'), MOUSE);
    expect(heard.set).toEqual([{ word: 'casa', level: 1 }]);
    expect(opened()).toBe('casa');
  });

  it('a right-click opens the definition', () => {
    page.onDefine(inText('casa'), true);
    expect(opened()).toBe('casa');
    expect(heard.set).toEqual([]);
  });

  it('with the two swapped in Settings, a click opens the definition and a right-click changes the level', () => {
    clickChangesLevel.value = false;
    page.onTapWord(inText('casa'), MOUSE);
    expect(opened()).toBe('casa');
    page.onDefine(inText('grande'), true);
    expect(heard.set).toEqual([{ word: 'grande', level: 1 }]);
    expect(opened()).toBe('casa');
  });

  it('the first click that marks a word opens its card too, once, with the tip on definitions', () => {
    window.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'mouse' }));
    page.onTapWord(inText('casa'), MOUSE);
    expect(definition.value).toMatchObject({ word: 'casa', openedBy: 'tip' });
    expect(shownTip.value).not.toBeNull();
    definition.value = null;
    page.onTapWord(inText('grande'), MOUSE);
    expect(heard.set).toEqual([{ word: 'casa', level: 1 }, { word: 'grande', level: 1 }]);
    expect(opened()).toBeNull();
  });
});

describe('a mouse with Vocabulary open beside the page', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    panel.value = 'vocab';
  });

  it('a click finds the word in the list, and still moves its level', () => {
    page.onTapWord(inText('casa'), MOUSE);
    expect(heard.set).toEqual([{ word: 'casa', level: 1 }]);
    // The same click marks the word: the list looks for it once the mark is there.
    expect(vocabularySeek.value).toEqual({ language: 'es', word: 'casa', page: true, marking: true });
    expect(opened()).toBeNull();
    expect(inText('casa').classList.contains('hl-pressed')).toBe(true);
  });

  it('a click on a name only finds it', () => {
    page.onTapWord(inText('marta'), MOUSE);
    expect(heard.set).toEqual([]);
    expect(vocabularySeek.value?.word).toBe('marta');
  });

  it('a right-click finds the word and opens no card; its outline goes when Vocabulary closes', () => {
    page.onDefine(inText('casa'), true);
    expect(vocabularySeek.value?.word).toBe('casa');
    expect(opened()).toBeNull();
    panel.value = null;
    expect(inText('casa').classList.contains('hl-pressed')).toBe(false);
  });
});

describe('the levels shown while a finger holds a word', () => {
  /** The middle of a cell of the strip, by its place in the row. */
  function cell(index: number): { x: number; y: number } {
    const { box } = levelRing.value!.layout;
    return { x: box.left + ((index + 0.5) * (box.right - box.left)) / 3, y: (box.top + box.bottom) / 2 };
  }
  const hold = (key: string) => {
    inText(key).getBoundingClientRect = () => ({ left: 400, top: 400, right: 450, bottom: 420, width: 50, height: 20 }) as DOMRect;
    page.onRingStart(inText(key), 425, 410);
  };

  it('lifting on a level gives the word that level', async () => {
    hold('casa');
    expect(levelRing.value).toMatchObject({ current: 0, count: 3 });
    const at = cell(2);
    page.onRingMove(at.x, at.y);
    expect(levelRing.value?.hover).toBe(2);
    page.onRingEnd(at);
    expect(heard.set).toEqual([{ word: 'casa', level: 2 }]);
    expect(levelRing.value).toBeNull();
  });

  it('lifting away from the levels changes nothing, and says so', () => {
    hold('casa');
    page.onRingEnd({ x: 5, y: 5 });
    expect(heard.set).toEqual([]);
    expect(inText('casa').classList.contains('hl-unchanged')).toBe(true);
    expect(pageSaid.value).toContain(RING_CANCELLED);
  });

  it('a hold the browser broke off changes nothing, and says nothing', () => {
    hold('casa');
    page.onRingEnd(null);
    expect(heard.set).toEqual([]);
    expect(inText('casa').classList.contains('hl-unchanged')).toBe(false);
  });
});

describe('a word of a saved phrase drawn on the page', () => {
  beforeEach(() => {
    const drawn = document.createElement('span');
    drawn.className = 'hl-chunk';
    Object.assign(drawn.dataset, { chunk: '1', phrase: 'muy grande' });
    inText('muy').before(drawn);
    drawn.append(inText('muy'), ' ', inText('grande'));
  });

  it('a tap opens the phrase, with the word tapped offered on its own', () => {
    page.onTapWord(inText('grande'), FINGER);
    expect(shownPhrase()).toMatchObject({ text: 'muy grande', savedId: 'muy grande', pressed: inText('grande') });
    expect(opened()).toBeNull();
  });

  it('a word opened just after the panel moved on to the phrase is one the reader looked up', () => {
    defineWord(inText('era'));
    markAndMoveOnTo('muy');
    expect(shownPhrase()?.text).toBe('muy grande');
    page.onTapWord(inText('casa'), FINGER);
    expect(definition.value).toMatchObject({ word: 'casa', openedBy: 'reader' });
    expect(lastLooked.value?.word).toBe('casa');
  });

  it('with Vocabulary beside the page, a right-click finds the phrase, all of it outlined', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    panel.value = 'vocab';
    page.onDefine(inText('grande'), true);
    expect(vocabularySeek.value).toEqual({ language: 'es', word: 'grande', phraseId: 'muy grande' });
    expect(['muy', 'grande'].map((key) => inText(key).classList.contains('hl-pressed'))).toEqual([true, true]);
  });
});

describe('the word opened', () => {
  /** The block of the page keeps its element and gets new words. */
  const splitAnew = (made: (html: string) => string) => {
    const block = inText('casa').closest('p')!;
    block.innerHTML = made(block.innerHTML.replaceAll('hl-pressed', ''));
  };

  it('goes to its Vocabulary page and, when Vocabulary closes, comes back to the same word', async () => {
    defineWord(inText('casa'));
    openCardInVocabulary();
    expect(opened()).toBeNull();
    expect(panel.value).toBe('vocab');
    expect(vocabularySeek.value).toMatchObject({ language: 'es', word: 'casa', page: true });
    panel.value = null;
    await vi.waitFor(() => expect(opened()).toBe('casa'));
  });

  it('and its panel is there again although the words of the page were split anew meanwhile', async () => {
    defineWord(inText('casa'));
    openCardInVocabulary();
    splitAnew((html) => html.replace('data-word="casa"', 'data-word="casar"'));
    panel.value = null;
    await vi.waitFor(() => expect(opened()).toBe('casar'));
    expect(pressedWordSpan()).toBe(inText('casar'));
  });

  it('a phrase comes back too, on the words that stand there now', async () => {
    openPhrase(inText('era'), inText('grande'));
    openPhraseInVocabulary('era muy grande', 'era muy grande');
    splitAnew((html) => html);
    panel.value = null;
    await vi.waitFor(() => expect(shownPhrase()?.words).toEqual([inText('era'), inText('muy'), inText('grande')]));
    expect(shownPhrase()?.anchor).toBe(inText('era'));
  });

  it('stays closed when Vocabulary closes for another place', async () => {
    defineWord(inText('casa'));
    openCardInVocabulary();
    modal.value = 'diary';
    panel.value = null;
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(opened()).toBeNull();
    modal.value = null;
  });

  it('a phrase goes to its Vocabulary page, and is saved by that no more than before', () => {
    openPhrase(inText('era'), inText('grande'));
    openPhraseInVocabulary('era muy grande', 'era muy grande');
    expect(shownPhrase()).toBeNull();
    expect(vocabularySeek.value).toEqual({ language: 'es', word: 'era muy grande', phraseId: 'era muy grande', page: true });
  });

  it('is not said to be looked up when the panel moved on to it by itself, but its sentence is kept', () => {
    defineWord(inText('la'));
    markAndMoveOnTo('casa');
    expect(definition.value).toMatchObject({ word: 'casa', openedBy: 'move-on' });
    expect(lastEncounter('es', 'casa')?.sentence).toBe('La casa de Marta era muy grande.');
    expect(lastLooked.value?.word).toBe('la');
    page.onTapWord(inText('grande'), FINGER);
    expect(definition.value?.openedBy).toBe('reader');
  });

  it('stays open, on its new piece of text, when the page is split into words again', () => {
    defineWord(inText('casa'));
    const before = inText('casa');
    vi.mocked(reader.setLanguage).mockImplementationOnce(() => {
      splitAnew((html) => html);
    });
    wordSplitting.value = { count: wordSplitting.value.count + 1, language: 'es' };
    expect(opened()).toBe('casa');
    expect(pressedWordSpan()).toBe(inText('casa'));
    expect(pressedWordSpan()).not.toBe(before);
    expect(lookupWord).toHaveBeenCalledOnce();
  });
});

describe('a drag across words', () => {
  it('opens the phrase when it ends', async () => {
    page.onSelect(inText('era'), inText('grande'), false);
    expect(shownPhrase()).toBeNull();
    page.onSelect(inText('era'), inText('grande'), true);
    await vi.waitFor(() => expect(shownPhrase()?.text).toBe('era muy grande'));
  });

  it('that a second drag follows at once opens only the second', async () => {
    page.onSelect(inText('la'), inText('casa'), true);
    page.onSelect(inText('era'), inText('muy'), true);
    await vi.waitFor(() => expect(shownPhrase()).not.toBeNull());
    expect(shownPhrase()?.text).toBe('era muy');
  });

  it('broken off opens nothing', async () => {
    page.onSelect(inText('era'), inText('grande'), true);
    page.onSelectCancel();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(phrase.value).toBeNull();
  });

  it('Shift and a click make a phrase from the open word, and back to the word when only it is left', () => {
    expect(extendSelection(inText('grande'))).toBe(false);
    defineWord(inText('era'));
    expect(page.onExtend(inText('grande'))).toBe(true);
    expect(shownPhrase()?.text).toBe('era muy grande');
    expect(extendSelection(inText('era'))).toBe(true);
    expect(shownPhrase()).toBeNull();
    expect(opened()).toBe('era');
  });
});
