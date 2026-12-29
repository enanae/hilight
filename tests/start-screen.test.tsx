/**
 * The start screen (plan A6, D1, D6): a new reader is asked which language
 * they are learning and offered a starter book; a returning reader gets the
 * recent books first, and the practice that is due.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { changeLanguage, openBookFile, openShelfBook } from '../src/app/later-actions';
import { HomeBooks } from '../src/app/components/HomeBooks';
import { StartScreen } from '../src/app/components/StartScreen';
import { bookToContinue, languageInProgress } from '../src/app/last-book';
import { LANGUAGE_SCORES, LEAST_FIT, MOST_MISLEADING } from '../src/app/language-scores';
import { shelf } from '../src/app/shelf';
import { freeBooksUrl, openStarterBook, STARTER_FAILED, type StarterBook } from '../src/app/starter-books';
import { chooseLearningLanguage, guessLearningLanguage, language, learningAsked, learningChosenAt, learningLanguage, toasts, rememberPosition } from '../src/app/state';
import type { ShelfBook } from '../src/vocab/db';
import { writeStored } from '../src/storage';
import { phraseStore } from '../src/phrases/store';
import { loadPractice } from '../src/practice/store';
import { vocabulary } from '../src/vocab/vocabulary';

vi.mock('../src/app/later-actions', () => ({
  changeLanguage: vi.fn(async () => {}),
  fetchWordLists: vi.fn(),
  openBookFile: vi.fn(async () => {}),
  openShelfBook: vi.fn(async () => {}),
}));

const book = (id: string, title: string): ShelfBook => ({
  id,
  name: `${id}.epub`,
  title,
  author: 'Someone',
  language: 'es',
  sectionIndex: 2,
  scrollFraction: 0.5,
  openedAt: 1,
});

beforeEach(() => {
  localStorage.removeItem('hilight-book-text-lengths');
  shelf.value = [];
  language.value = 'es';
  learningLanguage.value = 'es';
  learningAsked.value = false;
  toasts.value = [];
  vi.clearAllMocks();
});

afterEach(cleanup);

describe('guessing the language a new reader is learning', () => {
  it('takes the first language listed after the reader’s own', () => {
    expect(guessLearningLanguage(['en-GB', 'en', 'es-ES', 'fr'])).toBe('es');
  });

  it('never guesses the reader’s own language when it is the only one: English, or Spanish for an English reader', () => {
    expect(guessLearningLanguage(['nb-NO'])).toBe('en');
    expect(guessLearningLanguage(['en-US', 'en'])).toBe('es');
    expect(guessLearningLanguage(['en-GB', 'xx'])).toBe('es');
    expect(guessLearningLanguage(['xx'])).toBe('en');
    expect(guessLearningLanguage([])).toBe('en');
  });

  it('skips languages HiLight has no entry for', () => {
    expect(guessLearningLanguage(['en-US', 'xx', 'no'])).toBe('nb');
  });
});

describe('a new reader', () => {
  it('is told what HiLight does and asked which language they are learning', () => {
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.getByRole('heading', { name: 'Read books in the language you are learning' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Language you are learning: / }).closest('p')?.textContent).toMatch(/^I am learning /);
    expect(screen.queryByRole('heading', { name: 'Keep reading' })).toBeNull();
  });

  it('answers the question by choosing a language, which is asked no more', () => {
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /^Language you are learning: / }));
    expect(screen.getByRole('menu', { name: 'Which language are you learning?' })).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'French' }));
    expect(changeLanguage).toHaveBeenCalledWith('fr');
    // At once, not when the switch is done: it waits for the reading app on a slow connection (27 Dec 2026).
    expect(screen.getByRole('button', { name: 'Language you are learning: French' })).toBeTruthy();
    expect(learningAsked.value).toBe(true);
  });

  it('sees which languages are in beta in the menu, and one line under the question when such a language is chosen (Must 4.9)', () => {
    // No language is in beta today: one is put there for this test.
    const measured = LANGUAGE_SCORES.en;
    onTestFinished(() => void Object.assign(LANGUAGE_SCORES, { en: measured }));
    Object.assign(LANGUAGE_SCORES, { en: { fit: LEAST_FIT - 1, misleading: MOST_MISLEADING, measured: '2026-12-17' } });
    language.value = 'en';
    learningLanguage.value = 'en';
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.getByText('Still in beta, so some definitions may be wrong.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Language you are learning: / }));
    const options = screen.getAllByRole('menuitemradio').map((option) => option.textContent);
    expect(options).toContain('English Beta');
    expect(options).toContain('Arabic');
    expect(options).toContain('Turkish');
    expect(options).toContain('Spanish');
  });

  it('is not told about beta in a language that passed its check', () => {
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.queryByText(/in beta/)).toBeNull();
  });

  it('is pointed to free books in the chosen language', () => {
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.getByRole('link', { name: 'Project Gutenberg' }).getAttribute('href')).toBe(freeBooksUrl('es'));
    expect(freeBooksUrl('nb')).toBe('https://www.gutenberg.org/browse/languages/no');
    // No link to a list Gutenberg has next to nothing in (D-069).
    expect(freeBooksUrl('ko')).toBeNull();
  });

  it('can still open their own epub, and reach what HiLight sends and the two ways to write', () => {
    const browse = vi.fn();
    render(<StartScreen hidden={false} onBrowse={browse} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open a book' }));
    expect(browse).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Privacy' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Send feedback' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Report a problem' })).toBeTruthy();
    // Without books there are no tiles, so the links are the way to saved words and practice.
    expect(screen.getByRole('button', { name: 'Vocabulary' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Practice' })).toBeTruthy();
  });

  it('is told where the idea comes from', () => {
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.getByRole('link', { name: 'Vocab Tracker' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'LingQ' })).toBeTruthy();
  });
});

describe('a returning reader', () => {
  beforeEach(() => {
    learningAsked.value = true;
    shelf.value = [book('a', 'Niebla'), book('b', 'Marianela')];
  });

  it('shows the books, the one read last first, with Continue reading at the foot, in place of the introduction (SP4, GS2)', () => {
    const { container } = render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(Array.from(container.querySelectorAll('.home .start-book-title'), (title) => title.textContent)).toEqual(['Niebla', 'Marianela']);
    expect(screen.getByRole('heading', { name: 'Recent books' })).toBeTruthy();
    expect(container.querySelector('.start-band .home-go')?.textContent).toBe('Continue readingNiebla');
    expect(screen.getByRole('button', { name: 'Open a book' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Read books in the language you are learning' })).toBeNull();
  });

  it('goes on with the book read last with one tap, and reopens another from its row', () => {
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue reading' }));
    expect(openShelfBook).toHaveBeenCalledWith(shelf.value[0]);
    fireEvent.click(screen.getByRole('button', { name: /^Marianela/ }));
    expect(openShelfBook).toHaveBeenCalledWith(shelf.value[1]);
  });

  it('offers the next book, once, when the last one is finished, and the finished one from its row', () => {
    const finished = { ...book('done', 'Platero'), openedAt: 9, story: 1, progress: 1 };
    shelf.value = [finished, book('m', 'Marianela')];
    const onBrowse = vi.fn();
    const { container } = render(<StartScreen hidden={false} onBrowse={onBrowse} />);
    expect(screen.queryByRole('button', { name: 'Continue reading' })).toBeNull();
    const open = screen.getByRole('button', { name: 'Open a book' });
    expect(container.querySelector('.start-band')?.contains(open)).toBe(true);
    fireEvent.click(open);
    expect(onBrowse).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: /^Platero/ }));
    expect(openShelfBook).toHaveBeenCalledWith(finished);
  });

  it('keeps the language picked under "I am learning", and Continue reading opens its last book (R22 hana-3)', () => {
    const norwegian = { ...book('n', 'Fiskeren'), language: 'nb', openedAt: 2_000, story: 0.3, progress: 0.3 };
    const french = { ...book('f', 'Le poisson'), language: 'fr', openedAt: 1_000, story: 0.2, progress: 0.2 };
    shelf.value = [norwegian, french];
    language.value = 'fr';
    learningLanguage.value = 'fr';
    // French was picked after the Norwegian book was last opened.
    chooseLearningLanguage(3_000);
    expect(languageInProgress(shelf.value, learningChosenAt.value)).toBeNull();
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(changeLanguage).not.toHaveBeenCalled();
    expect(learningLanguage.value).toBe('fr');
    fireEvent.click(screen.getByRole('button', { name: 'Continue reading' }));
    expect(openShelfBook).toHaveBeenCalledWith(french);
    // A book read after the pick is followed again.
    expect(languageInProgress([{ ...norwegian, openedAt: 4_000 }, french], learningChosenAt.value)).toBe('nb');
    // With no book in the language, the book read last, unless the language was picked after it was opened.
    expect(bookToContinue([norwegian], 'de', 0)).toBe(norwegian);
    expect(bookToContinue([norwegian], 'de', 3_000)).toBeNull();
    chooseLearningLanguage(0);
  });

  it('goes on with the book open before a pasted text that is read to its end', () => {
    const novel = { ...book('n', 'Niebla'), openedAt: 1_000, story: 0.3 };
    const text = { ...book('t', 'Hola Marta'), openedAt: 2_000, story: 0.3, pasted: true as const };
    const read = { ...text, story: 1 };
    expect(bookToContinue([text, novel], 'es', 0)).toBe(text);
    expect(bookToContinue([read, novel], 'es', 0)).toBe(novel);
    expect(bookToContinue([read], 'es', 0)).toBe(read);
  });

  it('goes on with the book open last when it was closed at its first page, whatever language the page is about (Ane, 25 Dec 2026)', () => {
    const finnish = { ...book('f', 'Seitsemän veljestä'), language: 'fi', openedAt: 2_000, story: 0 };
    const chinese = { ...book('z', '默读'), language: 'zh', openedAt: 1_000, story: 0.3 };
    shelf.value = [finnish, chinese];
    language.value = 'zh';
    learningLanguage.value = 'zh';
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue reading' }));
    expect(openShelfBook).toHaveBeenCalledWith(finnish);
    // A book only opened does not change what the reader is learning.
    expect(learningLanguage.value).toBe('zh');
  });

  it('has one door each to Vocabulary and Practice: one row, and one for the words to practise, beside the words of today (DD1)', () => {
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.getAllByRole('button', { name: 'Practice' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Choose words to practise' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /^Vocabulary/ })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Privacy' })).toBeTruthy();
  });

  it('counts the phrases in the round under Practice also when they are read after the words', async () => {
    await loadPractice();
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    onTestFinished(async () => {
      await vocabulary.set('es', [{ word: 'casa', level: 0 }]);
      await phraseStore.remove('es', 'de vez');
    });
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    await screen.findByRole('button', { name: 'Practise 1 word' });
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));
    await act(async () => void (await phraseStore.put({ language: 'es', id: 'de vez', text: 'de vez', words: ['de', 'vez'], translation: 'x', sentence: null, book: null, level: 1, saved: '2026-11-01T00:00:00Z' })));
    expect(screen.getByRole('button', { name: 'Practise 1 word and 1 phrase' })).toBeTruthy();
  });

  it('is still pointed to free books in their language', () => {
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.getByRole('link', { name: 'Project Gutenberg' }).getAttribute('href')).toBe(freeBooksUrl('es'));
  });

  it('makes no guess from the count of its parts when its text was never measured (R21: 51% there, 44% in the book)', () => {
    shelf.value = [{ ...book('a', 'Niebla'), sectionCount: 11 }];
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.queryByText(/% read/)).toBeNull();
  });

  it('counts how far as the book does, from the place kept and the text measured, whatever was kept before (R21)', () => {
    // Eleven parts; the first two hold no text, the rest 1,000 characters each. Part 3 of 11 by files would be 22%.
    writeStored('hilight-book-text-lengths', JSON.stringify([{ book: 'a', lengths: [0, 0, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000] }]));
    // An old share kept from another place does not count: the place does.
    shelf.value = [{ ...book('a', 'Niebla'), sectionCount: 11, sectionIndex: 4, scrollFraction: 0.5, story: 0.9 }];
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    // 2,500 of 9,000 characters: 27%.
    expect(screen.getAllByText('27% read').length).toBeGreaterThan(0);
  });

  it('gives the same share of the story as the footline did, not the share of the parts', () => {
    // Part 3 of 7 by files, but the first two files are a cover and a title page: no text read yet.
    shelf.value = [{ ...book('a', 'Niebla'), sectionCount: 7, progress: 0, story: 0 }];
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.getAllByText('0% read').length).toBeGreaterThan(0);
  });

  it('never says a share of the whole file, front matter counted, for a book kept before its story was', () => {
    shelf.value = [{ ...book('a', 'Niebla'), sectionCount: 7, progress: 0.12 }];
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.queryByText(/% read/)).toBeNull();
  });

  it('is offered the starter book only while it is not one of their books', () => {
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.getByRole('button', { name: 'Start with this book' })).toBeTruthy();
    cleanup();
    shelf.value = [...shelf.value, { ...book('c', 'Ratón Pérez'), name: 'es.epub' }];
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Start with this book' })).toBeNull();
  });

  it('shows the text of the page where the reader stopped, or the start of its sentence for a book last read in an earlier version', () => {
    shelf.value = [{ ...book('a', 'Niebla'), pageText: 'Al aparecer Augusto a la puerta de su casa' }];
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.getByText('Al aparecer Augusto a la puerta de su casa')).toBeTruthy();
    cleanup();
    shelf.value = [book('Marianela\nGaldós', 'Marianela')];
    rememberPosition('Marianela\nGaldós', { sectionIndex: 2, scrollFraction: 0.5 }, { sentence: 'Se puso el sol.' });
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.getByText('Se puso el sol.')).toBeTruthy();
  });

  it('can take a book off the list', () => {
    render(<HomeBooks />);
    fireEvent.click(screen.getByRole('button', { name: 'More about Marianela' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove from recent books' }));
    expect(shelf.value.map((b) => b.id)).not.toContain('b');
  });
});

describe('opening a starter book', () => {
  const starter: StarterBook = { language: 'es', title: 'Leyendas', author: 'Bécquer', file: 'es.epub' };

  it('opens the copy on the shelf when there is one, where it was left', async () => {
    shelf.value = [{ ...book('Leyendas\nBécquer', 'Leyendas'), name: 'es.epub' }];
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    await openStarterBook(starter);
    expect(openShelfBook).toHaveBeenCalledWith(shelf.value[0]);
    expect(fetch).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('fetches the file shipped with the app and opens it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('epub bytes')));
    await openStarterBook(starter);
    const [file, lang] = vi.mocked(openBookFile).mock.calls[0]!;
    expect(lang).toBe('es');
    expect(file.name).toBe('es.epub');
    expect(await file.text()).toBe('epub bytes');
    vi.unstubAllGlobals();
  });

  it('says so when the file cannot be fetched', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))));
    await openStarterBook(starter);
    expect(openBookFile).not.toHaveBeenCalled();
    expect(toasts.value.map((t) => t.message)).toContain(STARTER_FAILED);
    vi.unstubAllGlobals();
  });
});
