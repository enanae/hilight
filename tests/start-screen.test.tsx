/**
 * The start screen (plan A6, D1, D6): a new reader is asked which language
 * they are learning and offered a starter book; a returning reader gets the
 * recent books first, and the practice that is due.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changeLanguage, openBookFile, openShelfBook, removeFromShelf } from '../src/app/actions';
import { StartScreen } from '../src/app/components/StartScreen';
import { shelf } from '../src/app/shelf';
import { freeBooksUrl, openStarterBook, shelfName, STARTER_FAILED, starterBook, type StarterBook } from '../src/app/starter-books';
import { guessLearningLanguage, language, learningAsked, toasts } from '../src/app/state';
import type { ShelfBook } from '../src/vocab/db';

vi.mock('../src/app/actions', () => ({
  changeLanguage: vi.fn(async () => {}),
  openBookFile: vi.fn(async () => {}),
  openShelfBook: vi.fn(async () => {}),
  removeFromShelf: vi.fn(async () => {}),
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
  shelf.value = [];
  language.value = 'es';
  learningAsked.value = false;
  toasts.value = [];
  vi.clearAllMocks();
});

afterEach(cleanup);

describe('guessing the language a new reader is learning', () => {
  it('takes the first language listed after the reader’s own', () => {
    expect(guessLearningLanguage(['en-GB', 'en', 'es-ES', 'fr'])).toBe('es');
  });

  it('takes the reader’s own language when it is the only one, and English when none is known', () => {
    expect(guessLearningLanguage(['nb-NO'])).toBe('nb');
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
    expect(screen.getByLabelText('Which language are you learning?')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Keep reading' })).toBeNull();
  });

  it('answers the question by choosing a language, which is asked no more', () => {
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    fireEvent.change(screen.getByLabelText('Which language are you learning?'), { target: { value: 'fr' } });
    expect(changeLanguage).toHaveBeenCalledWith('fr');
    expect(learningAsked.value).toBe(true);
    expect(screen.getByLabelText('Language you are learning')).toBeTruthy();
  });

  it('is pointed to free books in the chosen language', () => {
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.getByRole('link', { name: 'Project Gutenberg' }).getAttribute('href')).toBe(freeBooksUrl('es'));
    expect(freeBooksUrl('nb')).toBe('https://www.gutenberg.org/browse/languages/no');
  });

  it('can still open their own epub, and reach what HiLight sends and the feedback page', () => {
    const browse = vi.fn();
    render(<StartScreen hidden={false} onBrowse={browse} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open an epub' }));
    expect(browse).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Privacy & data' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Send feedback' })).toBeTruthy();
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

  it('gets the book read last first, then the other recent books, in place of the introduction', () => {
    const { container } = render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(Array.from(container.querySelectorAll('.start-book-title'), (title) => title.textContent)).toEqual(['Niebla', 'Marianela']);
    expect(screen.getByRole('heading', { name: 'Keep reading' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Read books in the language you are learning' })).toBeNull();
  });

  it('goes on with the book read last with one tap, and reopens another from its row', () => {
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(openShelfBook).toHaveBeenCalledWith(shelf.value[0]);
    fireEvent.click(screen.getByRole('button', { name: /^Marianela/ }));
    expect(openShelfBook).toHaveBeenCalledWith(shelf.value[1]);
  });

  it('is still pointed to free books in their language', () => {
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.getByRole('link', { name: 'Project Gutenberg' }).getAttribute('href')).toBe(freeBooksUrl('es'));
  });

  it('shows how far into the book read last they are, when its number of parts is known', () => {
    shelf.value = [{ ...book('a', 'Niebla'), sectionCount: 11 }];
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.getByText('Part 3 of 11')).toBeTruthy();
  });

  it('is offered the starter book only while it is not one of their books', () => {
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.getByRole('button', { name: 'Start with this book' })).toBeTruthy();
    cleanup();
    shelf.value = [...shelf.value, { ...book('c', 'Ratón Pérez'), name: shelfName(starterBook('es')!) }];
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Start with this book' })).toBeNull();
  });

  it('can take a book off the list', () => {
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Marianela from recent books' }));
    expect(removeFromShelf).toHaveBeenCalledWith('b');
  });
});

describe('opening a starter book', () => {
  const starter: StarterBook = { language: 'es', title: 'Leyendas', author: 'Bécquer', file: 'es.epub' };

  it('opens the copy on the shelf when there is one, where it was left', async () => {
    shelf.value = [{ ...book('Leyendas\nBécquer', 'Leyendas'), name: shelfName(starter) }];
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    await openStarterBook(starter);
    expect(openShelfBook).toHaveBeenCalledWith(shelf.value[0]);
    expect(fetch).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('fetches the file shipped with the app and opens it at its start', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('epub bytes')));
    await openStarterBook(starter);
    const [file, lang, options] = vi.mocked(openBookFile).mock.calls[0]!;
    expect(lang).toBe('es');
    expect(file.name).toBe(shelfName(starter));
    expect(options).toEqual({ fromStart: true });
    expect(await file.text()).toBe('epub bytes');
    vi.unstubAllGlobals();
  });

  it('fetches this edition when the shelf holds an older one, and opens it at its start', async () => {
    shelf.value = [{ ...book('Leyendas\nBécquer', 'Leyendas'), name: 'es.epub' }];
    vi.stubGlobal('fetch', vi.fn(async () => new Response('epub bytes')));
    await openStarterBook(starter);
    expect(openShelfBook).not.toHaveBeenCalled();
    expect(vi.mocked(openBookFile).mock.calls[0]![2]).toEqual({ fromStart: true });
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
