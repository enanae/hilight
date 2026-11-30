import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhraseTranslation } from '../src/app/components/PhraseTranslation';
import { language } from '../src/app/state';

const route = vi.hoisted(() => ({
  translationSupport: vi.fn(async (): Promise<unknown> => ({ kind: 'ask', downloadMb: 42.1, memoryMb: 196 })),
  translate: vi.fn(async (_text: string, _from: string, _to: string, onProgress?: (p: number) => void) => {
    onProgress?.(0.5);
    return 'The cat sleeps.';
  }),
  translationLink: () => 'https://translate.example/',
  targetLanguage: () => 'en',
  TranslationDownloadError: class TranslationDownloadError extends Error {},
}));
vi.mock('../src/translate/translator', () => route);


afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe('PhraseTranslation before an on-device download', () => {
  it('asks first, with the size and memory, then translates after a yes', async () => {
    language.value = 'es';
    render(<PhraseTranslation text="El gato duerme." noun="sentence" onResize={() => {}} />);
    await screen.findByText(/Download size: 42.1 MB/);
    expect(screen.getByText(/about 196 MB of memory/)).toBeTruthy();
    expect(route.translate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Download and translate'));
    await screen.findByText('The cat sleeps.');
    expect(route.translate).toHaveBeenCalledWith('El gato duerme.', 'es', 'en', expect.any(Function));
  });

  it('offers the link instead after a no', async () => {
    language.value = 'es';
    render(<PhraseTranslation text="El gato duerme." noun="sentence" onResize={() => {}} />);
    fireEvent.click(await screen.findByText('No thanks'));
    await waitFor(() => expect(screen.getByText('Open the sentence in Google Translate')).toBeTruthy());
    expect(route.translate).not.toHaveBeenCalled();
  });
});

describe('PhraseTranslation when it cannot translate here', () => {
  it('says why a download failed, and Try again tries again', async () => {
    language.value = 'es';
    route.translationSupport.mockResolvedValueOnce('download');
    route.translate.mockRejectedValueOnce(new route.TranslationDownloadError('The download stopped.'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<PhraseTranslation text="El gato duerme." noun="sentence" onResize={() => {}} />);
    await screen.findByText('The download stopped.');
    expect(screen.getByText('Open the sentence in Google Translate')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText('The cat sleeps.');
  });

  it('offers to send the text to an app only on a touch device with a share sheet, not on a desktop browser', async () => {
    language.value = 'es';
    vi.stubGlobal('navigator', { ...navigator, share: vi.fn(async () => {}) });
    for (const coarse of [false, true]) {
      route.translationSupport.mockResolvedValueOnce('none');
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: coarse && query === '(pointer: coarse)', media: query, addEventListener() {}, removeEventListener() {} }));
      render(<PhraseTranslation text="El gato duerme." noun="sentence" onResize={() => {}} />);
      await screen.findByText('Open the sentence in Google Translate');
      expect(screen.queryByText('Send it to an app on this phone') !== null).toBe(coarse);
      cleanup();
    }
  });
});
