/** What a backup holds is the reader's choice in Settings (story KW15): notes and reading times can stay on the device. */
import { afterEach, describe, expect, it } from 'vitest';
import { makeBackup } from '../src/app/backup';
import { backupNotes, backupTimes } from '../src/app/backup-settings';
import { notes } from '../src/notes/notes';

afterEach(async () => {
  backupNotes.value = true;
  backupTimes.value = true;
  await notes.set('es', 'casa', '');
});

describe('what a backup holds', () => {
  it('holds notes unless the reader turned them off', async () => {
    await notes.load('es');
    await notes.set('es', 'casa', 'a house');
    expect((await makeBackup()).notes?.map((n) => n.word)).toContain('casa');
    backupNotes.value = false;
    expect((await makeBackup()).notes).toEqual([]);
  });

  it('holds the reading log’s times unless the reader turned them off', async () => {
    localStorage.setItem('hilight-diary', JSON.stringify([{ language: 'es', book: 'b', start: 1, end: 2, words: [] }]));
    backupTimes.value = false;
    expect((await makeBackup()).settings).not.toHaveProperty('diary');
  });
});
