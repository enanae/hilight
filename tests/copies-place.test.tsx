/**
 * Copies of your words (stories KW3, KW4, KW5): saving and opening copies in a place of their own, what a copy would
 * do shown before anything changes, and the changes to many words at once with an Undo that lasts.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CopiesPlace, gapText, settingsChangeText } from '../src/app/components/CopiesPlace';
import { copyWordCount } from '../src/app/components/copies/UpdateCopies';
import { whenText } from '../src/app/day-text';
import { NEWER_BACKUP, NOT_A_BACKUP } from '../src/app/backup';
import { copyQuestion } from '../src/app/copies';
import { language, modal, placedMessage, toasts } from '../src/app/state';
import { listChanges, forgetChange, recordChange } from '../src/vocab/changes';
import { vocabulary } from '../src/vocab/vocabulary';

function fileInput(): HTMLInputElement {
  return document.querySelector('.backup-open-input') as HTMLInputElement;
}

function choose(contents: string, name = 'b.json'): void {
  fireEvent.change(fileInput(), {
    target: {
      files: [new File([contents], name, { type: 'application/json' })],
    },
  });
}

/** Catches the copy the place downloads: its file name and its text. */
function catchDownload(): {
  name: () => string;
  text: () => Promise<string>;
  done: () => boolean;
  restore(): void;
} {
  let blob: Blob | null = null;
  let name = '';
  URL.createObjectURL = vi.fn((b: Blob | MediaSource) => {
    blob = b as Blob;
    return 'blob:backup';
  });
  URL.revokeObjectURL = vi.fn();
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    name = this.download;
  });
  return {
    name: () => name,
    text: () => (blob as unknown as Blob).text(),
    done: () => click.mock.calls.length > 0,
    restore: () => click.mockRestore(),
  };
}

/** What the place says under its buttons: its message, without its Undo. */
function said(): string | undefined {
  expect(toasts.value).toEqual([]);
  return document.querySelector('.data-row-message .placed-message-text')?.textContent ?? undefined;
}

const copy = (words: unknown[], extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    app: 'hilight',
    backup: 1,
    created: '',
    words,
    settings: {},
    ...extra,
  });

beforeEach(async () => {
  language.value = 'es';
  await vocabulary.set(
    'es',
    vocabulary.saved('es').map((w) => ({ word: w.word, level: 0 })),
  );
  for (const change of await listChanges()) await forgetChange(change.id);
  toasts.value = [];
  placedMessage.value = null;
  copyQuestion.value = null;
  modal.value = 'copies';
});

afterEach(() => cleanup());

describe('Backups', () => {
  it('saves a copy with every language, named by device and day, and says when it was saved', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    await vocabulary.set('fr', [{ word: 'chat', level: 2 }]);
    const download = catchDownload();
    render(<CopiesPlace />);
    fireEvent.click(screen.getByRole('button', { name: 'Back up now' }));
    await waitFor(() => expect(download.done()).toBe(true));
    download.restore();
    expect(download.name()).toMatch(/^HiLight words, .+, \d{1,2} \w{3} \d{4}, \d{2}\.\d{2}\.json$/);
    const file = JSON.parse(await download.text()) as {
      words: { language: string; word: string }[];
    };
    expect(file.words.map((w) => `${w.language}:${w.word}`).sort()).toEqual(['es:casa', 'fr:chat']);
    await waitFor(() => expect(said()).toMatch(/\.json holds \d+ words?.* \(\d+ KB\)\.$/));
    expect(document.querySelector('.copies-last')?.textContent).toMatch(/^Your last backup was on \w{3} \d{1,2} \w{3}, \d\d:\d\d\. All your words, phrases and notes are in it\.$/);
  });

  it('shows what a copy would do before anything changes, and Cancel changes nothing', async () => {
    const now = Date.now();
    await vocabulary.set('es', [
      { word: 'casa', level: 1 },
      { word: 'perro', level: 2 },
    ]);
    render(<CopiesPlace />);
    choose(
      copy(
        [
          { language: 'es', word: 'gato', level: 2 },
          { language: 'es', word: 'casa', level: 2, changed: now + 60_000 },
          {
            language: 'es',
            word: 'perro',
            level: 1,
            changed: now - 86_400_000,
          },
        ],
        {
          created: new Date(now - 3 * 86_400_000).toISOString(),
          device: 'iPad',
        },
      ),
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add from this backup' })).toBeTruthy());
    const rows = [...document.querySelectorAll('.copies-row')].map((r) => `${r.querySelector('dt')!.textContent}: ${r.querySelector('dd')!.textContent}`);
    expect(rows).toEqual([
      // The year is said when it is not this one, as in the first days of January.
      expect.stringMatching(/^Saved on an iPad: \w{3},? \d{1,2} \w{3}( \d{4})?, \d\d:\d\d$/),
      'Words in it: 3',
      'Words on this computer: 2',
      'New words from the backup: 1',
      'Newer in the backup, so they take its level: 1',
      'Changed here since the backup, so they stay as they are: 1',
      'Known: 1 → 3',
    ]);
    expect(screen.getByText('Saved 3 days before your last change here.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Restore from backup' })).toBeTruthy());
    expect(vocabulary.level('es', 'gato')).toBe(0);
    expect(vocabulary.level('es', 'casa')).toBe(1);
  });

  it('lists words with another level, and the reader picks which level each keeps (KW10)', async () => {
    const now = Date.now();
    await vocabulary.set('es', [{ word: 'casa', level: 1 }, { word: 'luna', level: 2 }]);
    render(<CopiesPlace />);
    choose(
      copy([
        { language: 'es', word: 'casa', level: 2, changed: now + 60_000 },
        { language: 'es', word: 'luna', level: 1, changed: now - 86_400_000 },
      ]),
    );
    await screen.findByRole('button', { name: 'Add from this backup' });
    expect(screen.getByText('2 words have another level in the backup · Spanish')).toBeTruthy();
    const pressed = () => [...document.querySelectorAll('.copies-clash')].map((c) => `${c.querySelector('.copies-clash-word')!.textContent}:${c.querySelector('[aria-pressed="true"] .cell-detail')!.textContent}`);
    expect(pressed()).toEqual([expect.stringMatching(/^casa:In the backup/), expect.stringMatching(/^luna:On this computer/)]);
    // The reader keeps luna from the backup too: the counts above follow.
    const luna = document.querySelectorAll('.copies-clash')[1]!;
    fireEvent.click(luna.querySelector('[aria-pressed="false"]')!);
    expect(screen.getByText('2 words will get the backup’s level.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add from this backup' }));
    await waitFor(() => expect(vocabulary.level('es', 'luna')).toBe(1));
    expect(vocabulary.level('es', 'casa')).toBe(2);
  });

  it('replaces one language’s words only after asking with numbers, and Undo brings them back (KW9)', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }, { word: 'sol', level: 2 }]);
    await vocabulary.set('fr', [{ word: 'chat', level: 2 }]);
    render(<CopiesPlace />);
    choose(
      copy(
        [
          { language: 'es', word: 'casa', level: 3 },
          { language: 'es', word: 'gato', level: 1 },
          { language: 'fr', word: 'chien', level: 1 },
        ],
        { created: new Date(Date.UTC(2026, 9, 13, 8)).toISOString() },
      ),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Replace my words with this backup…' }));
    // Two languages in the backup: which one first.
    fireEvent.click(await screen.findByRole('button', { name: 'Spanish' }));
    expect(screen.getByText('Replace your Spanish words with the backup from 13 Oct?')).toBeTruthy();
    expect(document.querySelector('.copies-replace-facts')?.textContent).toMatch(/^1 word will change level\. 1 word from the backup will be added\. 1 word you added after the backup was saved will be removed\. Known: \d+ → \d+\.$/);
    expect(screen.getByText(/Your French words are not touched\./)).toBeTruthy();
    // Replace changes word levels only, all of which Undo brings back: nothing is said of phrases or books (D-057).
    expect(document.querySelector('.copies .try-hint')?.textContent).not.toMatch(/Phrases|books/);
    fireEvent.click(screen.getByRole('button', { name: 'Replace with 13 Oct' }));
    await waitFor(() => expect(said()).toBe('Your Spanish words now match the backup. You can undo this under Recent changes.'));
    expect([vocabulary.level('es', 'casa'), vocabulary.level('es', 'gato'), vocabulary.level('es', 'sol')]).toEqual([3, 1, 0]);
    expect([vocabulary.level('fr', 'chat'), vocabulary.level('fr', 'chien')]).toEqual([2, 0]);
    expect(await screen.findByText('Words replaced with the 13 Oct backup')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Undo 3' }));
    await waitFor(() => expect(vocabulary.level('es', 'sol')).toBe(2));
    expect([vocabulary.level('es', 'casa'), vocabulary.level('es', 'gato')]).toEqual([1, 0]);
    await vocabulary.set('fr', [{ word: 'chat', level: 0 }]);
  });

  it('Replace and its Undo leave every word as it was, dates too, and the count of words changed since the last backup (R22)', async () => {
    // The counting is wired up where the reader is made.
    await import('../src/app/actions');
    const { backupMade } = await import('../src/app/backup-reminder');
    const { changesSinceBackup } = await import('../src/app/backup-tally');
    const { putBack } = await import('../src/vocab/put-back');
    const OLD = Date.UTC(2026, 10, 2, 9);
    // Words set weeks ago, then a backup.
    await putBack(vocabulary, 'es', [
      { word: 'casa', level: 1, changed: OLD },
      { word: 'sol', level: 2, changed: OLD + 1000 },
      { word: 'mar', level: 3 },
    ]);
    backupMade();
    // One word changed since.
    await vocabulary.set('es', [{ word: 'luz', level: 1 }]);
    const datesBefore = ['casa', 'sol', 'mar', 'luz'].map((w) => vocabulary.changedAt('es', w));
    expect(changesSinceBackup()).toBe(1);
    render(<CopiesPlace />);
    choose(copy([{ language: 'es', word: 'casa', level: 3, changed: OLD - 5000 }, { language: 'es', word: 'gato', level: 1, changed: OLD - 4000 }], { created: new Date(OLD - 1000).toISOString() }));
    fireEvent.click(await screen.findByRole('button', { name: 'Replace my words with this backup…' }));
    fireEvent.click(await screen.findByRole('button', { name: /^Replace with / }));
    // casa, gato, sol and mar differ from the backup; luz, added since, is gone as in the backup.
    await waitFor(() => expect(changesSinceBackup()).toBe(4));
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    fireEvent.click(await screen.findByRole('button', { name: /^Undo \d/ }));
    await waitFor(() => expect(changesSinceBackup()).toBe(1));
    expect(['casa', 'sol', 'mar', 'luz', 'gato'].map((w) => vocabulary.level('es', w))).toEqual([1, 2, 3, 1, 0]);
    // Not today's date: the words keep the dates they had, so they win no "newest change" they should not.
    expect(['casa', 'sol', 'mar', 'luz'].map((w) => vocabulary.changedAt('es', w))).toEqual(datesBefore);
    expect(vocabulary.changedAt('es', 'casa')).toBe(OLD);
    expect(vocabulary.changedAt('es', 'mar')).toBeUndefined();
    expect(changesSinceBackup()).toBe(1);
  });

  it('adds from a copy, keeps the change in Changes, and its Undo asks with numbers', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    render(<CopiesPlace />);
    choose(
      copy([
        { language: 'es', word: 'gato', level: 2 },
        { language: 'es', word: 'luna', level: 1 },
        { language: 'es', word: 'casa', level: 2 },
      ]),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Add from this backup' }));
    // Said in short, with the whole account behind Details (nightly clutter review, 16 Dec).
    await waitFor(() => expect(said()).toBe('Added from the backup: 2 words.'));
    expect(placedMessage.value?.detail).toBe('Added from the backup: 2 words in 1 language. 1 word you changed here after this backup was made stays as it is.');
    expect(vocabulary.level('es', 'gato')).toBe(2);
    expect(vocabulary.level('es', 'casa')).toBe(1);
    expect(await screen.findByText('Added from a backup')).toBeTruthy();
    expect(document.querySelector('.copies-change .try-hint')?.textContent).toMatch(/^Today, \d\d:\d\d · Spanish · 2 added$/);

    // The reader changes one of them since: it stays.
    await vocabulary.set('es', [{ word: 'luna', level: 2 }]);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Undo 2 words? You have changed 1 of them since then, so it stays as it is.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Undo 1' }));
    await waitFor(() => expect(vocabulary.level('es', 'gato')).toBe(0));
    expect(vocabulary.level('es', 'luna')).toBe(2);
    await waitFor(() => expect(screen.queryByText('Added from a backup')).toBeNull());
    expect(await listChanges()).toEqual([]);
  });

  it('lists the newest changes first, three at a time', async () => {
    for (const word of ['a', 'b', 'c', 'd']) {
      await vocabulary.set('es', [{ word, level: 2 }]);
      await recordChange('es', { kind: 'rest-of-chapter', book: 'Marianela' }, [{ word, level: 0 }], () => 2);
    }
    render(<CopiesPlace />);
    await waitFor(() => expect(document.querySelectorAll('.copies-change')).toHaveLength(3));
    fireEvent.click(screen.getByRole('button', { name: 'See all 4' }));
    expect(document.querySelectorAll('.copies-change')).toHaveLength(4);
    expect(document.querySelector('.copies-change')?.textContent).toContain('Rest of a chapter marked Known');
    expect(document.querySelector('.copies-change')?.textContent).toContain('1 word · Marianela');
  });

  it('makes keeping the words the main answer when nothing in the copy is newer', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    render(<CopiesPlace />);
    choose(copy([{ language: 'es', word: 'casa', level: 2, changed: Date.now() - 86_400_000 }]));
    expect(await screen.findByText('Nothing in this backup is newer than your words here.')).toBeTruthy();
    const main = document.querySelector('.copies-actions .btn-primary')!;
    expect(main.textContent).toBe('Keep my words as they are');
    fireEvent.click(main);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Restore from backup' })).toBeTruthy());
    expect(vocabulary.level('es', 'casa')).toBe(1);
  });

  it('keeps Add as the main answer when the copy has phrases that are not here, and says so (promise D-052)', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    render(<CopiesPlace />);
    const phrase = { language: 'es', id: 'de vez en cuando', text: 'de vez en cuando', words: ['de', 'vez', 'en', 'cuando'], translation: null, sentence: null, book: null, level: 2, saved: '2026-12-01T00:00:00.000Z' };
    choose(copy([{ language: 'es', word: 'casa', level: 2, changed: Date.now() - 86_400_000 }], { phrases: [phrase] }));
    expect(await screen.findByText('No word in this backup is newer than your words here, but it has 1 phrase that is not here.')).toBeTruthy();
    expect(document.querySelector('.copies-actions .btn-primary')!.textContent).toBe('Add from this backup');
  });

  it('shows the words of a change at their levels now', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 2 }, { word: 'gato', level: 1 }]);
    await recordChange('es', { kind: 'read-past', book: 'Marianela' }, [{ word: 'casa', level: 0 }, { word: 'gato', level: 0 }], () => 2);
    render(<CopiesPlace />);
    fireEvent.click(await screen.findByRole('button', { name: 'Show words' }));
    const words = [...document.querySelectorAll('.copies-change-words .diary-words > *')].map((w) => w.textContent);
    expect(words).toEqual(['casa', 'gato']);
    expect(screen.getByRole('button', { name: 'Hide words' }).getAttribute('aria-expanded')).toBe('true');
  });

  it('shows the words added from a backup in groups, new apart from changed, each with its level (R22, stefan-3)', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 2 }, { word: 'sol', level: 2 }, { word: 'gato', level: 1 }]);
    await recordChange('es', { kind: 'copy', savedAt: Date.UTC(2026, 11, 9, 20) }, [{ word: 'sol', level: 0 }, { word: 'casa', level: 1 }, { word: 'gato', level: 0 }], (w) => vocabulary.level('es', w));
    render(<CopiesPlace />);
    fireEvent.click(await screen.findByRole('button', { name: 'Show words' }));
    const heads = [...document.querySelectorAll('.copies-change-words h4')].map((h) => h.textContent);
    expect(heads).toEqual(['New words (2)', 'Newer level from the backup (1)']);
    const rows = [...document.querySelectorAll('.copies-change-words li')].map((li) => li.textContent);
    expect(rows).toEqual(['gatoLearning', 'solKnown', 'casaKnown, was Learning']);
  });

  it('opens an older word list too', async () => {
    render(<CopiesPlace />);
    choose(JSON.stringify([{ language: 'es', word: 'gato', level: 2 }, { language: 'es', word: 'luna', level: 1 }, { nope: true }]));
    // Called what it is, not a backup.
    expect(await screen.findByText('Restore this word list?')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Add from this word list' }));
    await waitFor(() => expect(said()).toBe('Imported 2 words.'));
  });

  it('refuses a backup from a newer version before offering anything (edge paths, rare 3)', async () => {
    render(<CopiesPlace />);
    choose(JSON.stringify({ app: 'hilight', backup: 2, words: [{ language: 'es', word: 'gato', level: 2 }] }));
    await waitFor(() => expect(said()).toBe(NEWER_BACKUP));
    expect(screen.queryByRole('button', { name: /Add from this/ })).toBeNull();
  });

  it('says a backup cut short is incomplete, not another kind of file (edge paths, rare 4)', async () => {
    render(<CopiesPlace />);
    const whole = JSON.stringify({ app: 'hilight', backup: 1, words: [{ language: 'es', word: 'gato', level: 2 }] });
    choose(whole.slice(0, 40));
    await waitFor(() => expect(said()).toBe('That backup file is incomplete or was changed after it was saved, so nothing was restored. Try another copy of it.'));
  });

  it('offers nothing to add from a file with no words it can read (edge paths, rare 6)', async () => {
    render(<CopiesPlace />);
    choose(JSON.stringify([{ language: 'es', word: 'gato', level: 99 }, { nope: true }]));
    await waitFor(() => expect(said()).toBe('That word list holds no words that HiLight can read, so nothing was added.'));
    expect(screen.queryByRole('button', { name: /Add from this/ })).toBeNull();
  });

  it('reports a file that is not a copy', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<CopiesPlace />);
    choose('not json', 'vocab.json');
    await waitFor(() => expect(said()).toBe(NOT_A_BACKUP));
  });
});

describe('Move to another device', () => {
  const step = () => document.querySelector('.copies-move-steps li')?.textContent;
  const on = (userAgent: string, maxTouchPoints = 0) => vi.stubGlobal('navigator', { ...navigator, userAgent, maxTouchPoints });
  afterEach(() => vi.unstubAllGlobals());

  it('names the places an Android phone has, never AirDrop (R22 graham-5)', () => {
    on('Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', 5);
    render(<CopiesPlace />);
    expect(step()).toBe('Tap “Back up and send”, and send the file to your other device, for example with Quick Share or email.');
  });

  it('names AirDrop on an iPhone and a Mac', () => {
    on('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', 5);
    render(<CopiesPlace />);
    expect(step()).toMatch(/for example with AirDrop or email\.$/);
    cleanup();
    on('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15');
    render(<CopiesPlace />);
    expect(step()).toMatch(/for example with AirDrop or email\.$/);
  });

  it('names no brand on another computer', () => {
    on('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');
    render(<CopiesPlace />);
    expect(step()).toMatch(/for example with email or a USB stick\.$/);
  });
});

describe('dates in Copies', () => {
  const now = new Date(2026, 11, 7, 12).getTime();
  it("says when a change was in the reader's words", () => {
    expect(whenText(new Date(2026, 11, 7, 11, 2).getTime(), now)).toBe('Today, 11:02');
    expect(whenText(new Date(2026, 11, 6, 9).getTime(), now)).toBe('Yesterday');
    expect(whenText(new Date(2026, 11, 5, 9).getTime(), now)).toBe('5 Dec');
  });
  it('says how long before', () => {
    const day = 86_400_000;
    expect(gapText(3 * day)).toBe('3 days');
    expect(gapText(49 * day)).toBe('7 weeks');
    expect(gapText(150 * day)).toBe('5 months');
  });
});

describe('what Add changes besides words (D-054)', () => {
  it('names the settings that change to the backup\'s, in one short line before Add', async () => {
    localStorage.setItem('hilight-theme', 'sepia');
    render(<CopiesPlace />);
    choose(copy([{ language: 'es', word: 'casa', level: 2 }], { settings: { theme: 'dark', lineSpacing: 'loose' } }));
    await screen.findByRole('button', { name: 'Add from this backup' });
    expect(document.querySelector('.copies-settings-change')?.textContent).toBe("These settings are different in the backup: line spacing and colours.");
    localStorage.removeItem('hilight-theme');
  });

  it('leaves the settings here as they are when the reader keeps them, and adds the words', async () => {
    localStorage.setItem('hilight-theme', 'sepia');
    render(<CopiesPlace />);
    choose(copy([{ language: 'es', word: 'mesa', level: 2 }], { settings: { theme: 'dark', lineSpacing: 'loose', markUnknown: 'off' } }));
    fireEvent.click(await screen.findByRole('button', { name: 'Keep my settings' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add from this backup' }));
    await waitFor(() => expect(vocabulary.level('es', 'mesa')).toBe(2));
    await screen.findByRole('button', { name: 'Back up now' });
    expect(localStorage.getItem('hilight-theme')).toBe('sepia');
    expect(localStorage.getItem('hilight-line-spacing')).not.toBe('loose');
    expect(localStorage.getItem('hilight-mark-unknown')).not.toBe('off');
    localStorage.removeItem('hilight-theme');
  });

  it('says nothing of settings when none would change', async () => {
    render(<CopiesPlace />);
    choose(copy([{ language: 'es', word: 'casa', level: 2 }]));
    await screen.findByRole('button', { name: 'Add from this backup' });
    expect(document.querySelector('.copies-settings-change')).toBeNull();
  });

  it('counts the rest past three names', () => {
    expect(settingsChangeText(['text size', 'colours'])).toBe("These settings are different in the backup: text size and colours.");
    expect(settingsChangeText(['a', 'b', 'c', 'd', 'e'])).toBe("These settings are different in the backup: a, b, c and 2 more.");
  });
});

describe('Before each update (N-home-01)', () => {
  it('counts a kept copy\'s words as Vocabulary does: each word once, rows at level 0 and other codes left out', async () => {
    await vocabulary.load('es');
    const rows = [
      { language: 'es', word: 'casa', level: 1 },
      { language: 'es', word: 'perro', level: 2 },
      { language: 'es', word: 'olvidada', level: 0 },
      { language: 'xx', word: 'other', level: 1 },
      { language: 'es', word: 7, level: 1 },
    ];
    expect(copyWordCount(rows)).toBe(2);
  });
});
