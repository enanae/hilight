import { assumedLine } from '../src/app/assumed-line';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { changeLanguage } from '../src/app/book-language';
import { closeBook, openBookFile, UNSAFE_BOOK } from '../src/app/open-book';
import '../src/app/actions';
import { chooseBookLanguage } from '../src/app/choose-book-language';
import {
  bookKey,
  language,
  panel,
  rememberBookLanguage,
  rememberedLanguage,
  rememberedPosition,
  rememberPosition,
  toasts,
  actionToast,
} from '../src/app/state';
import { openEpub } from '../src/epub/epub';
import { UnsafeArchiveError } from '../src/epub/zip';
import { bookText, languageOfScript } from '../src/text/script';
import type { Book } from '../src/types';
import { vocabulary } from '../src/vocab/vocabulary';

const { openBook, openedAt, position } = await vi.hoisted(async () => {
  const { signal } = await import('@preact/signals');
  return {
    openBook: signal<Book | null>(null),
    /** Where the last book was opened (open's third argument). */
    openedAt: { value: undefined as unknown },
    /** Where the reader is, as reader.position() gives it. */
    position: { value: { sectionIndex: 0, scrollFraction: 0 } },
  };
});

vi.mock('../src/epub/epub', async (importOriginal) => ({ ...(await importOriginal<typeof import('../src/epub/epub')>()), openEpub: vi.fn() }));
vi.mock('../src/reader/reader', async () => {
  const { signal } = await import('@preact/signals');
  return {
    createReader: () => ({
      book: openBook,
      busy: signal(false),
      open: vi.fn(async (book: Book, _language: string, at?: unknown) => {
        openBook.value = book;
        openedAt.value = at;
      }),
      position: () => position.value,
      headedFor: () => null,
      progress: signal(null),
      close: () => void (openBook.value = null),
      setLanguage: vi.fn(),
      whenMarked: vi.fn(async () => {}),
      showLead: vi.fn(() => () => {}),
    }),
  };
});

const HANGUL = '옛날 옛적에 호랑이가 살았습니다. 어느 날 호랑이는 배가 고팠어요.';
const JAPANESE = '昔々、ある村におじいさんとおばあさんが住んでいました。';
const CHINESE = '很久以前，在一个小村庄里住着一位老人和他的孙子。';
const ARABIC = 'كان يا ما كان في قديم الزمان رجل يعيش في قرية صغيرة';
const RUSSIAN = 'Жили-были старик со старухой у самого синего моря';
const ENGLISH = 'Once upon a time there lived an old man in a small village';

function fakeBook(fields: Partial<Book> & { sections: string[][] }): Book {
  const { sections, ...rest } = fields;
  return {
    title: 'Stories',
    author: 'Someone',
    language: null,
    toc: [],
    sectionCount: sections.length,
    textBlocks: async (i: number) => sections[i] ?? [],
    section: async () => ({ index: 0, html: '', css: '' }),
    resolve: () => null,
    close: () => {},
    ...rest,
  };
}

const epubFile = () => new File(['x'], 'book.epub');

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  localStorage.clear();
  toasts.value = [];
  openBook.value = null;
  openedAt.value = undefined;
  position.value = { sectionIndex: 0, scrollFraction: 0 };
  language.value = 'en';
});

describe('languageOfScript', () => {
  it('names the language of a non-Latin script', () => {
    expect(languageOfScript(HANGUL)).toBe('ko');
    expect(languageOfScript(ARABIC)).toBe('ar');
    expect(languageOfScript(RUSSIAN)).toBe('ru');
    expect(languageOfScript('กาลครั้งหนึ่งนานมาแล้ว')).toBe('th');
    expect(languageOfScript('एक समय की बात है')).toBe('hi');
  });

  it('tells Japanese from Chinese by kana, even where Han characters outnumber it', () => {
    expect(languageOfScript(CHINESE)).toBe('zh');
    expect(languageOfScript(JAPANESE)).toBe('ja');
    expect(languageOfScript('日本国憲法第九条は戦争の放棄を定めている。')).toBe('ja');
  });

  it('gives null for Latin script and for a mix without a clear majority', () => {
    expect(languageOfScript(ENGLISH)).toBeNull();
    expect(languageOfScript('abcdefghij 가나다라마바사아자차')).toBeNull();
    expect(languageOfScript('')).toBeNull();
  });
});

describe('bookText', () => {
  it('gives the book\'s text its language, and its direction when it runs right to left', () => {
    expect(bookText('ar')).toEqual({ lang: 'ar', dir: 'rtl' });
    expect(bookText('he-IL')).toEqual({ lang: 'he-IL', dir: 'rtl' });
    expect(bookText('es')).toEqual({ lang: 'es' });
  });
});

describe('chooseBookLanguage', () => {
  const choose = (input: Partial<Parameters<typeof chooseBookLanguage>[0]>) =>
    chooseBookLanguage({ remembered: null, tag: null, sample: '', current: 'fr', ...input });

  it('prefers the remembered choice over everything else', () => {
    expect(choose({ remembered: 'ko', tag: 'en', sample: CHINESE })).toEqual({ language: 'ko', source: 'remembered' });
  });

  it('takes the script language when the tag names another language or none', () => {
    expect(choose({ tag: 'en', sample: HANGUL })).toEqual({ language: 'ko', source: 'script' });
    expect(choose({ tag: 'und', sample: CHINESE })).toEqual({ language: 'zh', source: 'script' });
    expect(choose({ tag: null, sample: RUSSIAN })).toEqual({ language: 'ru', source: 'script' });
  });

  it('takes the tag when the script agrees with it or names no language', () => {
    expect(choose({ tag: 'ko', sample: HANGUL })).toEqual({ language: 'ko', source: 'tag' });
    expect(choose({ tag: 'es', sample: ENGLISH })).toEqual({ language: 'es', source: 'tag' });
    expect(choose({ tag: 'no', sample: ENGLISH })).toEqual({ language: 'nb', source: 'tag' });
  });

  it('takes the language the common words plainly point to, in the Latin alphabet, over a tag that names another (story O2)', () => {
    const spanish = 'Era una noche de invierno y el viento soplaba en la calle. La niña miraba por la ventana, y su madre le decía que no tuviera miedo, porque el ratón pasaba por la casa como cada año. '.repeat(3);
    expect(choose({ tag: 'en', sample: spanish })).toEqual({ language: 'es', source: 'words' });
    expect(choose({ tag: null, sample: spanish })).toEqual({ language: 'es', source: 'words' });
    expect(choose({ tag: 'es', sample: spanish })).toEqual({ language: 'es', source: 'tag' });
  });

  it('keeps the current language when neither tag nor script names one', () => {
    expect(choose({ tag: 'und', sample: ENGLISH })).toEqual({ language: 'fr', source: 'current' });
  });
});

describe('a short text in another language than the one being learned (heuristic walkthrough, 28 Dec 2026)', () => {
  const choose = (sample: string, current: string) => chooseBookLanguage({ remembered: null, tag: null, sample, current });
  const english = 'The weather was cold and she walked home slowly through the empty streets of the town.';

  it('is opened in English when it reads as English', () => {
    expect(choose(english, 'es')).toEqual({ language: 'en', source: 'words' });
    expect(choose(english, 'ja')).toEqual({ language: 'en', source: 'words' });
  });

  it('is said to be unlike the language when no word of it could be looked up', () => {
    expect(choose('La niña abrió la puerta.', 'ja')).toEqual({ language: 'ja', source: 'unlike' });
    expect(choose('La niña abrió la puerta.', 'es')).toEqual({ language: 'es', source: 'current' });
    expect(choose('', 'ja')).toEqual({ language: 'ja', source: 'current' });
  });
});

describe('remembered book languages', () => {
  it('keeps a language per title and author', () => {
    const key = bookKey({ title: 'Stories', author: 'Someone' })!;
    rememberBookLanguage(key, 'ko');
    expect(rememberedLanguage(key)).toBe('ko');
    expect(rememberedLanguage(bookKey({ title: 'Stories', author: 'Someone else' })!)).toBeNull();
    expect(bookKey({ title: ' ', author: 'Someone' })).toBeNull();
  });

  it('keeps only the 200 most recently used books', () => {
    for (let i = 0; i < 201; i++) rememberBookLanguage(`book ${i}`, 'ko');
    expect(rememberedLanguage('book 0')).toBeNull();
    expect(rememberedLanguage('book 1')).toBe('ko');
    rememberBookLanguage('book 1', 'ja');
    rememberBookLanguage('book 201', 'ko');
    expect(rememberedLanguage('book 1')).toBe('ja');
    expect(rememberedLanguage('book 2')).toBeNull();
  });
});

describe('opening a book', () => {
  it('reads a book tagged English but written in Hangul as Korean, and says so', async () => {
    // Answered before, so that the word list question does not wait before the first page (story O3).
    localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'no' }));
    const sections = [[], ['Introduction'], [HANGUL], [HANGUL, HANGUL], [HANGUL], [HANGUL]];
    vi.mocked(openEpub).mockResolvedValue(fakeBook({ language: 'en', sections }));
    await openBookFile(epubFile());
    expect(language.value).toBe('ko');
    // A line in the book says it, with Change (stories O2 and MA5); nothing over the page.
    expect(assumedLine.value).toEqual(expect.objectContaining({ message: expect.stringMatching(/^Opened the book in Korean\b/), detail: expect.stringMatching(/The file is marked as English, but the text looks like Korean\.$/) }));
    expect(actionToast.value).toBeNull();
  });

  it('remembers a language chosen while the book is open, and uses it when the book is opened again', async () => {
    localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'no' }));
    vi.mocked(openEpub).mockResolvedValue(fakeBook({ language: 'en', sections: [[ENGLISH]] }));
    await openBookFile(epubFile());
    expect(language.value).toBe('en');
    await changeLanguage('ko');

    language.value = 'fr';
    await openBookFile(epubFile());
    expect(language.value).toBe('ko');
    expect(toasts.value).toEqual([]);
  });

  it('says a book that would unpack to too much is unsafe, and leaves it closed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(openEpub).mockRejectedValue(new UnsafeArchiveError('a.xhtml would unpack from 5 to 2000000000 bytes'));
    await openBookFile(epubFile());
    expect(openBook.value).toBeNull();
    expect(toasts.value).toEqual([expect.objectContaining({ kind: 'error', message: UNSAFE_BOOK })]);
  });

  it('stays on the language chosen last when the words of the one before take longer to read (25 Dec 2026)', async () => {
    let frenchIsRead = () => {};
    vi.spyOn(vocabulary, 'load').mockImplementationOnce(() => new Promise((resolve) => (frenchIsRead = resolve)));
    const french = changeLanguage('fr');
    await changeLanguage('de');
    frenchIsRead();
    await french;
    expect(language.value).toBe('de');
  });

  it('does not take the language of a book left before its words were read', async () => {
    language.value = 'es';
    let wordsAreRead = () => {};
    const load = vi.spyOn(vocabulary, 'load').mockImplementationOnce(() => new Promise((resolve) => (wordsAreRead = resolve)));
    vi.mocked(openEpub).mockResolvedValue(fakeBook({ language: 'en', sections: [[ENGLISH]] }));
    const opened = openBookFile(epubFile());
    await vi.waitFor(() => expect(load).toHaveBeenCalled());
    closeBook();
    wordsAreRead();
    await opened;
    expect(language.value).toBe('es');
  });

  it('does not remember a language changed while no book is open', async () => {
    await changeLanguage('ko');
    expect(localStorage.getItem('hilight-book-languages')).toBeNull();
  });
});

describe('the place in each book', () => {
  it('opens a book read before where it was left, and a book without a title at its start', async () => {
    vi.mocked(openEpub).mockResolvedValue(fakeBook({ language: 'en', sections: [[ENGLISH], [ENGLISH], [ENGLISH]] }));
    await openBookFile(epubFile());
    expect(openedAt.value).toBeUndefined();
    position.value = { sectionIndex: 2, scrollFraction: 0.4 };
    // Opening another book keeps the place in this one.
    vi.mocked(openEpub).mockResolvedValue(fakeBook({ title: 'Other', language: 'en', sections: [[ENGLISH]] }));
    await openBookFile(epubFile());
    position.value = { sectionIndex: 0, scrollFraction: 0 };
    vi.mocked(openEpub).mockResolvedValue(fakeBook({ language: 'en', sections: [[ENGLISH], [ENGLISH], [ENGLISH]] }));
    await openBookFile(epubFile());
    expect(openedAt.value).toEqual({ sectionIndex: 2, scrollFraction: 0.4 });

    vi.mocked(openEpub).mockResolvedValue(fakeBook({ title: '', language: 'en', sections: [[ENGLISH], [ENGLISH], [ENGLISH]] }));
    position.value = { sectionIndex: 1, scrollFraction: 0.5 };
    closeBook();
    await openBookFile(epubFile());
    expect(openedAt.value).toBeUndefined();
    expect(localStorage.getItem('hilight-book-positions')).not.toContain('"book":""');
  });

  it('keeps the place on closing, and ignores a place beyond the end of the book', async () => {
    vi.mocked(openEpub).mockResolvedValue(fakeBook({ language: 'en', sections: [[ENGLISH], [ENGLISH]] }));
    await openBookFile(epubFile());
    position.value = { sectionIndex: 1, scrollFraction: 0.25 };
    closeBook();
    await openBookFile(epubFile());
    expect(openedAt.value).toEqual({ sectionIndex: 1, scrollFraction: 0.25 });
    closeBook();
    vi.mocked(openEpub).mockResolvedValue(fakeBook({ language: 'en', sections: [[ENGLISH]] }));
    await openBookFile(epubFile());
    expect(openedAt.value).toBeUndefined();
  });

  it('keeps only the 200 books read most recently', () => {
    for (let i = 0; i < 201; i++) rememberPosition(`book ${i}`, { sectionIndex: i, scrollFraction: 0 });
    expect(rememberedPosition('book 0')).toBeNull();
    expect(rememberedPosition('book 200')).toEqual({ sectionIndex: 200, scrollFraction: 0 });
  });

  it('stores a fraction past the end as 1 and ignores a stored one outside 0 to 1', () => {
    rememberPosition('Libro', { sectionIndex: 2, scrollFraction: 1.0000001 });
    expect(rememberedPosition('Libro')).toEqual({ sectionIndex: 2, scrollFraction: 1 });
    localStorage.setItem('hilight-book-positions', JSON.stringify([{ book: 'Libro', sectionIndex: 2, scrollFraction: 1.5 }]));
    expect(rememberedPosition('Libro')).toBeNull();
  });
});

describe('opening a book with the vocabulary panel open', () => {
  it('closes the panel', async () => {
    vi.mocked(openEpub).mockResolvedValue(fakeBook({ language: 'en', sections: [[ENGLISH]] }));
    panel.value = 'vocab';
    await openBookFile(epubFile());
    expect(panel.value).toBeNull();
  });
});
