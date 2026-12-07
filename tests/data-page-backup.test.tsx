/**
 * Back up and Open a backup, side by side on Settings' Data page (story DD4). They were in the word list's More menu.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataPage } from '../src/app/components/settings/DataPage';
import { language, placedMessage, toasts } from '../src/app/state';
import { vocabulary } from '../src/vocab/vocabulary';

function fileInput(): HTMLInputElement {
  return document.querySelector('.backup-open-input') as HTMLInputElement;
}

function choose(contents: string, name = 'b.json'): void {
  fireEvent.change(fileInput(), { target: { files: [new File([contents], name, { type: 'application/json' })] } });
}

/** Catches the backup the page downloads: its file name and its text. */
function catchDownload(): { name: () => string; text: () => Promise<string>; done: () => boolean; restore(): void } {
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
  return { name: () => name, text: () => (blob as unknown as Blob).text(), done: () => click.mock.calls.length > 0, restore: () => click.mockRestore() };
}

beforeEach(async () => {
  language.value = 'es';
  await vocabulary.set('es', vocabulary.saved('es').map((w) => ({ word: w.word, level: 0 })));
  toasts.value = [];
  placedMessage.value = null;
});

afterEach(() => cleanup());

describe('the backup row on the Data page', () => {
  it('has Back up and Open a backup side by side', () => {
    render(<DataPage />);
    const row = screen.getByRole('button', { name: 'Back up' }).closest('.data-row')!;
    expect(row.contains(screen.getByRole('button', { name: 'Open a backup' }))).toBe(true);
    expect(row.textContent).not.toContain("word list's More menu");
  });

  it('writes one file with the words of every language, named by date, and says what it holds', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    await vocabulary.set('fr', [{ word: 'chat', level: 2 }]);
    const download = catchDownload();
    render(<DataPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Back up' }));
    await waitFor(() => expect(download.done()).toBe(true));
    download.restore();
    expect(download.name()).toMatch(/^HiLight words, .+, \d{1,2} \w{3} \d{4}\.json$/);
    const file = JSON.parse(await download.text()) as { app: string; words: { language: string; word: string }[] };
    expect(file.app).toBe('hilight');
    expect(file.words.map((w) => `${w.language}:${w.word}`).sort()).toEqual(['es:casa', 'fr:chat']);
    await waitFor(() => expect(shownUnderButtons()).toMatch(/^HiLight words, .+, \d{1,2} \w{3} \d{4}\.json holds \d+ words?, \d+ phrases? and \d+ notes?\.$/));
  });

  it('Open a backup asks for a file', () => {
    render(<DataPage />);
    const chooser = vi.spyOn(fileInput(), 'click').mockImplementation(() => {});
    fireEvent.click(screen.getByRole('button', { name: 'Open a backup' }));
    expect(chooser).toHaveBeenCalled();
  });

  it('restores a backup', async () => {
    render(<DataPage />);
    choose(JSON.stringify({ app: 'hilight', backup: 1, created: '', words: [{ language: 'es', word: 'gato', level: 2 }], settings: {} }));
    await waitFor(() => expect(shownUnderButtons()).toBe('Restored 1 word in 1 language.'));
    expect(vocabulary.level('es', 'gato')).toBe(2);
  });

  it('says how many words a word list stored', async () => {
    render(<DataPage />);
    choose(JSON.stringify([{ language: 'es', word: 'gato', level: 2 }, { language: 'es', word: 'luna', level: 1 }, { nope: true }]));
    await waitFor(() => expect(shownUnderButtons()).toBe('Imported 2 words.'));
    placedMessage.value = null;
    choose('[]');
    await waitFor(() => expect(shownUnderButtons()).toBe('No new words were found in that file.'));
  });

  it('reports a file that is not a backup', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<DataPage />);
    choose('not json', 'vocab.json');
    await waitFor(() => expect(shownUnderButtons()).toBe('That file is not a HiLight backup or word list.'));
  });
});

/** What the backup row says under its buttons (MA4, MA7): its message, without its Undo. */
function shownUnderButtons(): string | undefined {
  expect(toasts.value).toEqual([]);
  return document.querySelector('.data-row-message .placed-message-text')?.textContent ?? undefined;
}
