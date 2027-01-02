/** Settings' Data tab and the pages one step in from Backup: what they say about the reader's own words, notes and backups. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { backupMade } from '../src/app/backup-reminder';
import { BACKUP_REMINDER_KEY } from '../src/app/backup-tally';
import { backupNotes } from '../src/app/backup-settings';
import { SettingsBook } from '../src/app/components/settings/SettingsBook';
import { requestSettingsPlace, type SettingsPage } from '../src/app/settings-book';
import { language } from '../src/app/state';
import { notes } from '../src/notes/notes';
import { vocabulary } from '../src/vocab/vocabulary';

const at = (page: SettingsPage) => {
  requestSettingsPlace({ page });
  render(<SettingsBook />);
};
const row = (name: string) => screen.getByText(name).closest('.fact-row')!.textContent;

beforeEach(async () => {
  localStorage.removeItem(BACKUP_REMINDER_KEY);
  language.value = 'es';
  backupNotes.value = true;
  await vocabulary.set('es', [{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }]);
  await notes.set('es', 'casa', '');
});
afterEach(cleanup);

describe('Data', () => {
  it('says how many words are only here before the first backup, and when the last one was after it', async () => {
    at('data');
    expect(screen.getByText('You have not backed up yet.')).toBeTruthy();
    expect(await screen.findByText('Your 2 words are saved only on this computer.')).toBeTruthy();
    cleanup();
    backupMade(new Date(2025, 11, 16).getTime());
    at('data');
    expect(screen.getByText('Your last backup was on Tuesday 16 December 2025.')).toBeTruthy();
  });

  it('has nothing to back up without words', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 0 }, { word: 'perro', level: 0 }]);
    at('data');
    expect(await screen.findByText('You have no words to back up yet.')).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Back up now' }).disabled).toBe(true);
  });

  it('promises notes only where there are some and backups include them', async () => {
    at('data');
    expect(row('Move to another device')).toContain('Send your words and books to it');
    cleanup();
    await notes.set('es', 'casa', 'a house');
    at('data');
    await waitFor(() => expect(row('Move to another device')).toContain('Send your words, notes and books to it'));
    backupNotes.value = false;
    await waitFor(() => expect(row('Move to another device')).toContain('Send your words and books to it'));
    expect(row('Backup options')).toContain('Notes not included');
    cleanup();
    at('move');
    expect(await screen.findByText('Your note is left out. To include it, go to “Backup options”.')).toBeTruthy();
  });

  it('goes back from a page two steps in to the page it was opened from, then to Data', async () => {
    at('data');
    fireEvent.click(screen.getByText('Storage'));
    fireEvent.click(await screen.findByText('HiLight and your words'));
    fireEvent.click(await screen.findByRole('button', { name: 'Storage on this computer' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }));
    expect(await screen.findByText('Backup options')).toBeTruthy();
  });
});
