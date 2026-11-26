import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SentenceTranslation } from '../src/app/components/SentenceTranslation';
import { language } from '../src/app/state';
import { highlightWords } from '../src/reader/highlighter';

const route = vi.hoisted(() => ({
  translationSupport: vi.fn(async (): Promise<unknown> => ({ kind: 'ask', downloadMb: 42.1, memoryMb: 196 })),
  translate: vi.fn(async (_text: string, _from: string, _to: string, onProgress?: (p: number) => void) => {
    onProgress?.(0.5);
    return 'The cat sleeps.';
  }),
  translationLink: () => 'https://translate.example/',
  targetLanguage: () => 'en',
}));
vi.mock('../src/translate/translator', () => route);

const span = vi.hoisted(() => ({ current: null as HTMLElement | null }));
vi.mock('../src/app/actions', () => ({ pressedWordSpan: () => span.current }));

function pressWord(): void {
  const root = document.createElement('div');
  root.innerHTML = '<p>El gato duerme.</p>';
  document.body.append(root);
  highlightWords(root, 'es', () => 0);
  span.current = root.querySelector<HTMLElement>('.hl-word');
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('SentenceTranslation before an on-device download', () => {
  it('asks first, with the size and memory, then translates after a yes', async () => {
    language.value = 'es';
    pressWord();
    render(<SentenceTranslation onResize={() => {}} />);
    fireEvent.click(screen.getByText('Translate sentence'));
    await screen.findByText(/Download size: 42.1 MB/);
    expect(screen.getByText(/about 196 MB of memory/)).toBeTruthy();
    expect(route.translate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Download and translate'));
    await screen.findByText('The cat sleeps.');
    expect(route.translate).toHaveBeenCalledWith('El gato duerme.', 'es', 'en', expect.any(Function));
  });

  it('offers the link instead after a no', async () => {
    language.value = 'es';
    pressWord();
    render(<SentenceTranslation onResize={() => {}} />);
    fireEvent.click(screen.getByText('Translate sentence'));
    fireEvent.click(await screen.findByText('No thanks'));
    await waitFor(() => expect(screen.getByText('Open the sentence in Google Translate')).toBeTruthy());
    expect(route.translate).not.toHaveBeenCalled();
  });
});
