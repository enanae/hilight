/**
 * On an iPhone or iPad: a Safari tab warns, before the reader adds HiLight to
 * the Home Screen, that the Home Screen app starts empty; the empty Home
 * Screen app offers to bring the words in from Safari.
 */
import { IDBFactory } from 'fake-indexeddb';
import { cleanup, within, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changeLanguage, openShelfBook } from '../src/app/later-actions';
import { downloadBackup, restoreBackupFile } from '../src/app/backup';
import { HelpModal } from '../src/app/components/HelpModal';
import { COPY_ADDRESS, GO_TO_START, HomeScreenWelcome, OPEN_THE_FILE, useHomeScreenWelcome, welcomePutAway } from '../src/app/components/HomeScreenMove';
import { StartScreen } from '../src/app/components/StartScreen';
import { currentPlace, type HomeScreenPlace } from '../src/home-screen';
import { shelf } from '../src/app/shelf';
import { language } from '../src/app/state';
import { addShelfBooks, closeDatabases, putWords, type ShelfBook } from '../src/vocab/db';

vi.mock('../src/app/later-actions', () => ({
  changeLanguage: vi.fn(async () => {}),
  fetchWordLists: vi.fn(),
  openBookFile: vi.fn(async () => {}),
  openShelfBook: vi.fn(async () => {}),
  removeFromShelf: vi.fn(async () => {}),
}));

vi.mock('../src/app/backup', () => ({
  downloadBackup: vi.fn(async () => {}),
  restoreBackupFile: vi.fn(async () => true),
}));

vi.mock('../src/home-screen', async (original) => ({
  ...(await original<typeof import('../src/home-screen')>()),
  currentPlace: vi.fn(() => 'elsewhere'),
}));

const placed = (place: HomeScreenPlace) => vi.mocked(currentPlace).mockReturnValue(place);

const book: ShelfBook = { id: 'a', name: 'a.epub', title: 'Niebla', author: 'Unamuno', language: 'es', sectionIndex: 0, scrollFraction: 0, openedAt: 1 };

beforeEach(async () => {
  await closeDatabases();
  indexedDB = new IDBFactory();
  localStorage.clear();
  shelf.value = [];
  welcomePutAway.value = false;
  language.value = 'es';
  vi.clearAllMocks();
});

afterEach(cleanup);

describe('the Home Screen app on an iPhone, with nothing saved (story O6)', () => {
  function Welcome() {
    return useHomeScreenWelcome() === 'shown' ? <HomeScreenWelcome /> : <p>start page</p>;
  }

  it('welcomes the reader and offers the file from Safari first; once opened, the book read last there opens', async () => {
    placed('ios-home-screen');
    const { container } = render(<Welcome />);
    expect(await screen.findByRole('heading', { name: 'Welcome to HiLight on your Home Screen' })).toBeTruthy();
    const buttons = screen.getAllByRole('button').map((b) => b.textContent);
    expect(buttons).toEqual([COPY_ADDRESS, OPEN_THE_FILE, GO_TO_START]);
    expect(screen.getByText('Your words are still in Safari')).toBeTruthy();

    const older = { ...book, id: 'old', openedAt: 1 };
    const latest = { ...book, id: 'new', title: 'Marianela', openedAt: 5 };
    vi.mocked(restoreBackupFile).mockImplementation(async () => {
      await addShelfBooks([older, latest].map((b) => ({ ...b, bytes: new ArrayBuffer(1) })));
      return true;
    });
    const file = new File(['{}'], 'hilight-backup.json');
    const input = container.querySelector<HTMLInputElement>('.home-screen-welcome input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [file] });
    fireEvent.change(input);
    await waitFor(() => expect(restoreBackupFile).toHaveBeenCalledWith(file, changeLanguage));
    await waitFor(() => expect(openShelfBook).toHaveBeenCalledWith(expect.objectContaining({ id: 'new' })));
  });

  it('Go to the start page puts it away', async () => {
    placed('ios-home-screen');
    render(<Welcome />);
    fireEvent.click(await screen.findByRole('button', { name: GO_TO_START }));
    expect(await screen.findByText('start page')).toBeTruthy();
  });

  it('is not shown once words are saved, or in a Safari tab or on other devices', async () => {
    for (const place of ['ios-browser', 'elsewhere'] as const) {
      placed(place);
      render(<Welcome />);
      expect(screen.getByText('start page')).toBeTruthy();
      cleanup();
    }
    placed('ios-home-screen');
    await putWords([{ language: 'es', word: 'casa', level: 1 }]);
    render(<Welcome />);
    expect(await screen.findByText('start page')).toBeTruthy();
  });
});

describe('a Safari tab on an iPhone, for a returning reader', () => {
  it('says that words are kept on the Home Screen, that there are none there at first, and saves the words and books to a file', async () => {
    placed('ios-browser');
    shelf.value = [book];
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    const note = screen.getByRole('heading', { name: 'Adding HiLight to your Home Screen?' }).closest('section')!;
    expect(note.textContent).toContain('your words are kept even if you don’t open HiLight for a week. At first there are no words or books there');
    fireEvent.click(within(note).getByRole('button', { name: 'Back up now' }));
    await waitFor(() => expect(downloadBackup).toHaveBeenCalledWith({ withBooks: true }));
  });

  it('once put away, the note stays away', () => {
    placed('ios-browser');
    shelf.value = [book];
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Hide this note' }));
    expect(screen.queryByRole('heading', { name: 'Adding HiLight to your Home Screen?' })).toBeNull();
    cleanup();
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.queryByRole('heading', { name: 'Adding HiLight to your Home Screen?' })).toBeNull();
  });

  it('is not shown on other devices', () => {
    placed('elsewhere');
    shelf.value = [book];
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.queryByRole('heading', { name: 'Adding HiLight to your Home Screen?' })).toBeNull();
  });
});

describe('Help', () => {
  it('on an iPhone, explains the Home Screen and offers the right button for the place', () => {
    placed('ios-browser');
    render(<HelpModal />);
    expect(screen.getByRole('heading', { name: 'On the Home Screen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back up now' })).toBeTruthy();
    cleanup();
    placed('ios-home-screen');
    render(<HelpModal />);
    expect(screen.getByRole('button', { name: 'Choose the backup file' })).toBeTruthy();
  });

  it('in the Home Screen app, restores without switching the language, since a book may be open', async () => {
    placed('ios-home-screen');
    const { container } = render(<HelpModal />);
    const file = new File(['{}'], 'hilight-backup.json');
    const input = container.querySelector<HTMLInputElement>('.help-home-screen input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [file] });
    fireEvent.change(input);
    await waitFor(() => expect(restoreBackupFile).toHaveBeenCalledWith(file, undefined));
  });

  it('elsewhere, says nothing about it', () => {
    placed('elsewhere');
    render(<HelpModal />);
    expect(screen.queryByRole('heading', { name: 'On the Home Screen' })).toBeNull();
  });
});
