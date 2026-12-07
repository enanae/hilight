/**
 * Copies of your words on the start page (stories KW6, KW7): a line where the reader already looks says when a copy
 * was last saved, and an empty start offers to bring words back.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StartScreen, daysAgo } from '../src/app/components/StartScreen';
import { BACKUP_REMINDER_KEY, backupMade, countChanges } from '../src/app/backup-reminder';
import { openCopyFile } from '../src/app/copies';
import { shelf } from '../src/app/shelf';
import { language, learningAsked, modal } from '../src/app/state';
import type { ShelfBook } from '../src/vocab/db';

vi.mock('../src/app/actions', () => ({
  changeLanguage: vi.fn(async () => {}),
  openBookFile: vi.fn(async () => {}),
  openShelfBook: vi.fn(async () => {}),
  removeFromShelf: vi.fn(async () => {}),
}));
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

  it('says when no copy was saved, and opens Copies of your words', () => {
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    const line = screen.getByRole('button', { name: /^Copies of your words/ });
    expect(line.textContent).toContain('No copy saved yet. Your words are only on this computer.');
    fireEvent.click(line);
    expect(modal.value).toBe('copies');
  });

  it('says when the last copy was saved and how many words changed since', () => {
    backupMade(Date.now() - 9 * 86_400_000);
    countChanges(46, () => true, () => {});
    render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.getByRole('button', { name: /^Copies of your words/ }).textContent).toContain('Last copy saved 9 days ago. 46 words changed since.');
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

  it('offers to bring words back beside starting fresh, and says they are kept on this device only', () => {
    const { container } = render(<StartScreen hidden={false} onBrowse={() => {}} />);
    expect(screen.getByRole('heading', { name: 'Used HiLight before?' })).toBeTruthy();
    expect(container.textContent).toContain('HiLight has no account.');
    const input = container.querySelector<HTMLInputElement>('.start-back input[type="file"]')!;
    const chooser = vi.spyOn(input, 'click').mockImplementation(() => {});
    fireEvent.click(screen.getByRole('button', { name: 'Bring my words back' }));
    expect(chooser).toHaveBeenCalled();
    const file = new File(['{}'], 'copy.json');
    fireEvent.change(input, { target: { files: [file] } });
    expect(openCopyFile).toHaveBeenCalledWith(file, expect.any(Function));
  });
});
