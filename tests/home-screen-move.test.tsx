/**
 * On an iPhone or iPad: a Safari tab warns, before the reader adds HiLight to
 * the Home Screen, that the Home Screen app starts empty; the empty Home
 * Screen app offers to bring the words in from Safari.
 */
import { IDBFactory } from 'fake-indexeddb';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changeLanguage } from '../src/app/actions';
import { downloadBackup, restoreBackupFile } from '../src/app/backup';
import { HelpModal } from '../src/app/components/HelpModal';
import { StartScreen } from '../src/app/components/StartScreen';
import { currentPlace, type HomeScreenPlace } from '../src/app/home-screen';
import { shelf } from '../src/app/shelf';
import { language } from '../src/app/state';
import { closeDatabases, putWords, type ShelfBook } from '../src/vocab/db';

vi.mock('../src/app/actions', () => ({
  changeLanguage: vi.fn(async () => {}),
  openBookFile: vi.fn(async () => {}),
  openShelfBook: vi.fn(async () => {}),
  removeFromShelf: vi.fn(async () => {}),
  reader: { book: { value: null } },
}));

vi.mock('../src/app/backup', () => ({
  downloadBackup: vi.fn(async () => {}),
  restoreBackupFile: vi.fn(async () => {}),
}));

vi.mock('../src/app/home-screen', async (original) => ({
  ...(await original<typeof import('../src/app/home-screen')>()),
  currentPlace: vi.fn(() => 'elsewhere'),
}));

const placed = (place: HomeScreenPlace) => vi.mocked(currentPlace).mockReturnValue(place);

const book: ShelfBook = { id: 'a', name: 'a.epub', title: 'Niebla', author: 'Unamuno', language: 'es', sectionIndex: 0, scrollFraction: 0, openedAt: 1 };

beforeEach(async () => {
  await closeDatabases();
  indexedDB = new IDBFactory();
  localStorage.clear();
  shelf.value = [];
  language.value = 'es';
  vi.clearAllMocks();
});

afterEach(cleanup);

describe('the Home Screen app on an iPhone, with nothing saved', () => {
  it('says why it is empty and restores the file the reader chooses, switching to its language at once', async () => {
    placed('ios-home-screen');
    const { container } = render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(await screen.findByRole('heading', { name: 'Bring your words from Safari' })).toBeTruthy();
    expect(screen.getByText(/In Safari, open HiLight and tap Save words and books/)).toBeTruthy();

    const file = new File(['{}'], 'hilight-backup.json');
    const input = container.querySelector<HTMLInputElement>('.home-screen-move input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [file] });
    fireEvent.click(screen.getByRole('button', { name: 'Choose the backup file' }));
    fireEvent.change(input);
    await waitFor(() => expect(restoreBackupFile).toHaveBeenCalledWith(file, changeLanguage));
  });

  it('goes once words are saved', async () => {
    placed('ios-home-screen');
    await putWords([{ language: 'es', word: 'casa', level: 1 }]);
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('heading', { name: 'Bring your words from Safari' })).toBeNull();
  });

  it('is not shown in a Safari tab or on other devices', async () => {
    for (const place of ['ios-browser', 'elsewhere'] as const) {
      placed(place);
      render(<StartScreen hidden={false} onBrowse={() => {}} />);
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(screen.queryByRole('heading', { name: 'Bring your words from Safari' })).toBeNull();
      cleanup();
    }
  });
});

describe('a Safari tab on an iPhone, for a returning reader', () => {
  it('warns that the Home Screen app starts empty and saves the words and books to a file', async () => {
    placed('ios-browser');
    shelf.value = [book];
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.getByRole('heading', { name: 'Adding HiLight to your Home Screen?' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save words and books' }));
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
    expect(screen.getByRole('button', { name: 'Save words and books' })).toBeTruthy();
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
