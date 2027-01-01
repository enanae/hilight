/** "Paste a text": the way in from Home, the Paste button, and the button that opens the text. */
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PastePlace } from '../src/app/components/PastePlace';
import { StartScreen } from '../src/app/components/StartScreen';
import { rememberPosition } from '../src/app/remembered-places';
import { shelf } from '../src/app/shelf';
import { language, learningAsked, modal } from '../src/app/state';

const openBookFile = vi.hoisted(() => vi.fn(async (..._args: unknown[]) => {}));
vi.mock('../src/app/later-actions', () => ({ openBookFile, fetchWordLists: () => {}, openShelfBook: async () => {}, changeLanguage: async () => {} }));

const start = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Start reading' });

beforeEach(() => {
  language.value = 'nb';
  modal.value = null;
  vi.clearAllMocks();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('is opened from the list of recent books', () => {
  learningAsked.value = true;
  shelf.value = [{ id: 'a', name: 'a.epub', title: 'Sult', author: 'Someone', language: 'nb', sectionIndex: 0, scrollFraction: 0, openedAt: 1 }];
  render(<StartScreen hidden={false} onBrowse={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'Paste a text' }));
  expect(modal.value).toBe('paste');
});

it('keeps a text when it is closed, opens it, and is then empty', async () => {
  const first = render(<PastePlace />);
  expect(start().disabled).toBe(true);
  fireEvent.input(screen.getByLabelText('Your text'), { target: { value: 'Hei du.' } });
  first.unmount();
  render(<PastePlace />);
  fireEvent.click(start());
  await vi.waitFor(() => expect(openBookFile).toHaveBeenCalledOnce());
  const [file, code, from] = openBookFile.mock.calls[0]! as [File, undefined, string];
  expect([file.name, code, from]).toEqual(['Hei du..epub', undefined, 'pasted']);
  await vi.waitFor(() => expect(start().disabled).toBe(true));
});

it('gives a text another title than one that has left the shelf, whose place is still kept', async () => {
  shelf.value = [];
  rememberPosition('Noticias\n', { sectionIndex: 0, scrollFraction: 1 });
  render(<PastePlace />);
  fireEvent.input(screen.getByLabelText('Your text'), { target: { value: 'Noticias\n\nHoy llueve.' } });
  fireEvent.click(start());
  await vi.waitFor(() => expect(openBookFile).toHaveBeenCalledOnce());
  expect((openBookFile.mock.calls[0]![0] as File).name).toBe('Noticias (2).epub');
  await vi.waitFor(() => expect(start().disabled).toBe(true));
});

it('takes the copied text with Paste, where the browser allows it', async () => {
  vi.stubGlobal('navigator', { ...navigator, clipboard: { readText: async () => 'Kjære venn' } });
  render(<PastePlace />);
  fireEvent.click(screen.getByRole('button', { name: 'Paste' }));
  await vi.waitFor(() => expect(start().disabled).toBe(false));
  expect(screen.getByLabelText<HTMLTextAreaElement>('Your text').value).toBe('Kjære venn');
});
