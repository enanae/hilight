import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhraseTranslation } from '../src/app/components/PhraseTranslation';
import { language } from '../src/app/state';
import { downloadUnasked } from '../src/app/translation-invite';

const route = vi.hoisted(() => ({
  translationSupport: vi.fn(async (): Promise<unknown> => ({ kind: 'ask', downloadMb: 42.1, memoryMb: 196 })),
  translate: vi.fn(async (_text: string, _from: string, _to: string, onProgress?: (p: number) => void) => {
    onProgress?.(0.5);
    return 'The cat sleeps.';
  }),
  translationLink: () => 'https://translate.example/',
  targetLanguage: () => 'en',
  TranslationDownloadError: class TranslationDownloadError extends Error {},
  stopTranslationDownload: vi.fn(async () => {}),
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
    await screen.findByText(/The download is 42.1 MB/);
    expect(screen.getByText(/about 196 MB of memory/)).toBeTruthy();
    expect(route.translate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Download and translate'));
    await screen.findByText('The cat sleeps.');
    expect(route.translate).toHaveBeenCalledWith('El gato duerme.', 'es', 'en', expect.any(Function));
  });

  it('starts the download at once when the reader already pressed Download (A-009)', async () => {
    language.value = 'es';
    render(<PhraseTranslation text="El gato duerme." noun="sentence" onResize={() => {}} needsDownload="start" />);
    await screen.findByText('The cat sleeps.');
    expect(screen.queryByText('Download and translate')).toBeNull();
    expect(route.translate).toHaveBeenCalledWith('El gato duerme.', 'es', 'en', expect.any(Function));
  });

  it('offers the link instead after a no', async () => {
    language.value = 'es';
    render(<PhraseTranslation text="El gato duerme." noun="sentence" onResize={() => {}} />);
    fireEvent.click(await screen.findByText('No thanks'));
    await waitFor(() => expect(screen.getByText('Open the sentence in Google Translate')).toBeTruthy());
    expect(screen.queryByText(/cannot translate/)).toBeNull();
    expect(route.translate).not.toHaveBeenCalled();
  });

  it('is not offered again by a card that translates unasked, after a no', async () => {
    localStorage.clear();
    language.value = 'nb';
    const card = () => render(<PhraseTranslation text="El gato duerme." noun="sentence" onResize={() => {}} needsDownload={downloadUnasked('nb')} />);
    card();
    fireEvent.click(await screen.findByText('Translate the sentence'));
    fireEvent.click(await screen.findByText('No thanks'));
    cleanup();
    const { container } = card();
    await waitFor(() => expect(container.textContent).toBe(''));
    route.translationSupport.mockResolvedValueOnce('ready');
    cleanup();
    card();
    await screen.findByText('The cat sleeps.');
  });
});

describe('PhraseTranslation when it cannot translate here', () => {
  it('says why a download failed, and Try again tries again', async () => {
    language.value = 'nb';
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
      // A-017: named for what it does, opening the share sheet.
      expect(screen.queryByText('Share the sentence with another app') !== null).toBe(coarse);
      cleanup();
    }
  });
});

describe('PhraseTranslation while files are fetched', () => {
  it('says how many megabytes have arrived of how many', async () => {
    language.value = 'es';
    route.translationSupport.mockResolvedValueOnce('download');
    let finish: (text: string) => void = () => {};
    route.translate.mockImplementationOnce((_text: string, _from: string, _to: string, onProgress?: (p: number, b?: { received: number; total: number }) => void) => {
      onProgress?.(0.08, { received: 3_200_000, total: 41_000_000 });
      return new Promise<string>((resolve) => (finish = resolve));
    });
    render(<PhraseTranslation text="El gato duerme." noun="sentence" onResize={() => {}} />);
    await screen.findByText(/Downloading the Spanish to English translation: 3\.2 of 41 MB/);
    finish('The cat sleeps.');
    await screen.findByText('The cat sleeps.');
  });

  it('stops after 6 seconds with nothing received, and offers Try again and the link', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      language.value = 'es';
      route.translationSupport.mockResolvedValueOnce('download');
      route.translate.mockImplementationOnce(() => new Promise<string>(() => {}));
      render(<PhraseTranslation text="El gato duerme." noun="sentence" onResize={() => {}} />);
      await screen.findByText(/translation: 0%/);
      await vi.advanceTimersByTimeAsync(5_000);
      expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
      await vi.advanceTimersByTimeAsync(1_500);
      await screen.findByText('Could not reach the server that holds the translation files. Check your connection and try again.');
      expect(route.stopTranslationDownload).toHaveBeenCalled();
      expect(screen.getByText('Open the sentence in Google Translate')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      await screen.findByText('The cat sleeps.');
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops waiting for a translation that never comes, with the files in place, and says so (R17)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      language.value = 'es';
      route.translationSupport.mockResolvedValueOnce('ready');
      route.translate.mockImplementationOnce(() => new Promise<string>(() => {}));
      render(<PhraseTranslation text="El gato duerme." noun="sentence" onResize={() => {}} />);
      await screen.findByText('Translating…');
      await vi.advanceTimersByTimeAsync(19_000);
      expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
      await vi.advanceTimersByTimeAsync(1_500);
      await screen.findByText('Translating took too long, so HiLight stopped. Try again, or use Google Translate.');
      expect(route.stopTranslationDownload).not.toHaveBeenCalled();
      route.translationSupport.mockResolvedValueOnce('ready');
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      await screen.findByText('The cat sleeps.');
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops waiting when finding out whether the device can translate never ends (R17)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      language.value = 'es';
      route.translationSupport.mockImplementationOnce(() => new Promise(() => {}));
      render(<PhraseTranslation text="El gato duerme." noun="sentence" onResize={() => {}} />);
      await screen.findByText('Translating…');
      await vi.advanceTimersByTimeAsync(20_500);
      await screen.findByText('Translating took too long, so HiLight stopped. Try again, or use Google Translate.');
      route.translationSupport.mockResolvedValueOnce('ready');
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      await screen.findByText('The cat sleeps.');
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not stop a download whose bytes are arriving', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      language.value = 'es';
      route.translationSupport.mockResolvedValueOnce('download');
      let finish: (text: string) => void = () => {};
      route.translate.mockImplementationOnce((_text: string, _from: string, _to: string, onProgress?: (p: number, b?: { received: number; total: number }) => void) => {
        setTimeout(() => onProgress?.(0.01, { received: 400_000, total: 41_000_000 }), 3_000);
        setTimeout(() => onProgress?.(0.01, { received: 450_000, total: 41_000_000 }), 15_000);
        return new Promise<string>((resolve) => (finish = resolve));
      });
      render(<PhraseTranslation text="El gato duerme." noun="sentence" onResize={() => {}} />);
      await vi.advanceTimersByTimeAsync(20_000);
      expect(route.stopTranslationDownload).not.toHaveBeenCalled();
      expect(screen.getByText(/0\.5 of 41 MB/)).toBeTruthy();
      finish('The cat sleeps.');
      await screen.findByText('The cat sleeps.');
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops a download that received nothing more for 15 seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      language.value = 'es';
      route.translationSupport.mockResolvedValueOnce('download');
      route.translate.mockImplementationOnce((_text: string, _from: string, _to: string, onProgress?: (p: number, b?: { received: number; total: number }) => void) => {
        setTimeout(() => onProgress?.(0.01, { received: 400_000, total: 41_000_000 }), 1_000);
        return new Promise<string>(() => {});
      });
      render(<PhraseTranslation text="El gato duerme." noun="sentence" onResize={() => {}} />);
      await vi.advanceTimersByTimeAsync(15_500);
      expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
      await vi.advanceTimersByTimeAsync(1_000);
      expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('under a word, says why and what to do, with Try again and Google Translate', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      language.value = 'es';
      route.translationSupport.mockResolvedValueOnce('download');
      route.translate.mockImplementationOnce(() => new Promise<string>(() => {}));
      render(<PhraseTranslation text="El gato duerme." noun="sentence" onResize={() => {}} compact />);
      await vi.advanceTimersByTimeAsync(6_500);
      expect(await screen.findByText(/^Could not reach the server .* Check your connection and try again\.$/)).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
      expect(screen.getByText('Google Translate')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });
});
