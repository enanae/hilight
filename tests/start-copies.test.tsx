/**
 * Copies of your words on the start page (stories KW6, KW7): a line where the reader already looks says when a copy
 * was last saved, and an empty start offers to bring words back.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Header } from '../src/app/components/Header';
import { StartScreen, daysAgo } from '../src/app/components/StartScreen';
import { backupMade, countChanges } from '../src/app/backup-reminder';
import { BACKUP_REMINDER_KEY } from '../src/app/backup-tally';
import { openCopyFile } from '../src/app/copies';
import { shelf } from '../src/app/shelf';
import { language, learningAsked, modal } from '../src/app/state';
import type { ShelfBook } from '../src/vocab/db';

vi.mock('../src/app/book-language', () => ({ changeLanguage: vi.fn(async () => {}) }));
vi.mock('../src/app/open-book', () => ({ openBookFile: vi.fn(async () => {}), openShelfBook: vi.fn(async () => {}), removeFromShelf: vi.fn(async () => {}) }));
const saveCopy = vi.fn(async () => {});
vi.mock('../src/app/backup', () => ({ saveCopy }));
vi.mock('../src/app/copies', async (actual) => ({ ...(await actual<typeof import('../src/app/copies')>()), openCopyFile: vi.fn(async () => true) }));

const book: ShelfBook = { id: 'a', name: 'a.epub', title: 'Niebla', author: 'Someone', language: 'es', sectionIndex: 2, scrollFraction: 0.5, openedAt: 1 };

beforeEach(() => {
  localStorage.removeItem(BACKUP_REMINDER_KEY);
  language.value = 'es';
  modal.value = null;
  vi.clearAllMocks();
});
afterEach(cleanup);

describe('the start page line (story KW6)', () => {
  beforeEach(() => {
    learningAsked.value = true;
    shelf.value = [book];
  });

  it('says when no backup was made, with Back up now beside it (story GS2)', async () => {
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    const card = screen.getByRole('region', { name: 'Backups' });
    expect(card.textContent).toContain('With a backup, you can get your words back if this computer is lost or breaks.');
    fireEvent.click(screen.getByRole('button', { name: 'Back up now' }));
    await vi.waitFor(() => expect(saveCopy).toHaveBeenCalled());
  });

  it('says when the last backup was made and how many words changed since', () => {
    backupMade(Date.now() - 9 * 86_400_000);
    countChanges(46, () => true, () => {});
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.getByRole('region', { name: 'Backups' }).textContent).toContain('Your last backup was 9 days ago. Since then, 46 words have changed.');
  });

  it('warns of the seven days in Safari: in ink for a few words, in red with the alert sign from 100', () => {
    vi.stubGlobal('navigator', { ...navigator, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', maxTouchPoints: 5 });
    countChanges(12, () => true, () => {});
    const few = render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(few.container.querySelector('.start-copies-text')?.textContent).toBe('Make a backup before you go more than a week without opening HiLight, so that you don’t lose your words.');
    expect(few.container.querySelector('.start-copies-risk')).toBeNull();
    few.unmount();
    countChanges(100, () => true, () => {});
    const many = render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(many.container.querySelector('.start-copies-risk')?.textContent).toBe('Make a backup before you go more than a week without opening HiLight, so that you don’t lose your words.');
    vi.unstubAllGlobals();
  });

  it('gives no warning where the browser does not delete the words, and opens the Backups page for the rest', () => {
    countChanges(4_000, () => true, () => {});
    const { container } = render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(container.querySelector('.start-copies-risk')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open Backups' }));
    expect(modal.value).toBe('copies');
  });

  it('counts days by the calendar', () => {
    const now = new Date(2026, 11, 7, 9).getTime();
    expect(daysAgo(new Date(2026, 11, 7, 1).getTime(), now)).toBe('today');
    expect(daysAgo(new Date(2026, 11, 6, 23).getTime(), now)).toBe('yesterday');
    expect(daysAgo(new Date(2026, 10, 28, 12).getTime(), now)).toBe('9 days ago');
  });
});

describe('an empty start (story KW7)', () => {
  beforeEach(() => {
    learningAsked.value = false;
    shelf.value = [];
  });

  it('has Restore from backup in the header, and opens the file the reader picks', async () => {
    const { container } = render(<Header />);
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    const chooser = vi.spyOn(input, 'click').mockImplementation(() => {});
    fireEvent.click(screen.getByRole('button', { name: 'Restore from backup' }));
    expect(chooser).toHaveBeenCalled();
    const file = new File(['{}'], 'copy.json');
    fireEvent.change(input, { target: { files: [file] } });
    await vi.waitFor(() => expect(openCopyFile).toHaveBeenCalledWith(file, expect.any(Function)));
  });

  it('has no Restore from backup in the header once there is a book on the shelf', () => {
    shelf.value = [book];
    render(<Header />);
    expect(screen.queryByRole('button', { name: 'Restore from backup' })).toBeNull();
  });
});
