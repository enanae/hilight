/** The offer of the sentence translation for better definitions (Ane, 11 Dec): once per language, at a chapter end. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const support = vi.hoisted(() => ({ value: { kind: 'ask', downloadMb: 17, memoryMb: 60 } as unknown }));
const translate = vi.hoisted(() => vi.fn(async (_text: string, _from: string, _to: string, onProgress?: (p: number) => void) => {
  onProgress?.(0.5);
  onProgress?.(1);
  return '1';
}));
vi.mock('../src/translate/translator', async (original) => ({
  ...(await original<typeof import('../src/translate/translator')>()),
  translationSupport: async () => support.value,
  translate,
}));
vi.mock('../src/phrases/fill-in', () => ({ fillInAfterDownload: async () => 0 }));

const { downloadAccepted, downloadDeclined, downloadUnasked, wordLookedUp } = await import('../src/app/translation-invite');
const { answer, putAway, waitingRequests } = await import('../src/app/requests');
const { placedMessage, retryInPlace } = await import('../src/app/state');
const { TranslationDownloadError } = await import('../src/translate/files');

const shown = () => waitingRequests.value.find((request) => request.id === 'translation') ?? null;

beforeEach(() => {
  localStorage.clear();
  waitingRequests.value = [];
  placedMessage.value = null;
  support.value = { kind: 'ask', downloadMb: 17, memoryMb: 60 };
  translate.mockClear();
});

describe('the offer of the translation for better definitions', () => {
  it('asks at the next chapter end once a word is looked up, naming the language and the size', async () => {
    await wordLookedUp('nb');
    expect(shown()).toMatchObject({ message: 'Download offline translation for Norwegian?', label: 'Download', atRisk: false });
    expect(shown()!.detail).toBe('HiLight then picks the definition that fits the sentence each word is in. The download is 17 MB.');
  });

  it('leaves out the size when the browser downloads it itself', async () => {
    support.value = 'download';
    await wordLookedUp('nb');
    expect(shown()!.detail).toBe('HiLight then picks the definition that fits the sentence each word is in.');
  });

  it('does not ask when the translation is on this device already, or when there is none to download', async () => {
    support.value = 'ready';
    await wordLookedUp('nb');
    expect(shown()).toBeNull();
    support.value = 'none';
    await wordLookedUp('nb');
    expect(shown()).toBeNull();
  });

  it('takes the ask back when the translation arrived another way before the chapter end', async () => {
    await wordLookedUp('nb');
    support.value = 'ready';
    await wordLookedUp('nb');
    expect(shown()).toBeNull();
  });

  it('is taken back, and not made again, once the reader downloads the translation under a sentence', async () => {
    await wordLookedUp('nb');
    downloadAccepted('nb');
    expect(shown()).toBeNull();
    await wordLookedUp('nb');
    expect(shown()).toBeNull();
  });

  it('is offered again by a card that translates unasked when a download the reader accepted never came, but not after a no', async () => {
    const nextVisit = async () => {
      vi.resetModules();
      return (await import('../src/app/translation-invite')).downloadUnasked;
    };
    downloadAccepted('nb');
    downloadDeclined('es');
    expect(downloadUnasked('nb')).toBe('start');
    const asked = await nextVisit();
    expect([asked('nb'), asked('es')]).toEqual(['offer', 'leave out']);
    localStorage.setItem('hilight-translation-invite', '["da"]');
    expect(asked('da'), 'kept as a list until 29 Dec 2026').toBe('leave out');
  });

  it('Not now: it never asks again for that language, but does for another', async () => {
    await wordLookedUp('nb');
    putAway(shown()!);
    await wordLookedUp('nb');
    expect(shown()).toBeNull();
    await wordLookedUp('es');
    expect(shown()?.message).toBe('Download offline translation for Spanish?');
  });

  it('Download fetches the translation, says so at the card, and never asks again', async () => {
    await wordLookedUp('nb');
    answer(shown()!, { place: 'request', key: 'translation' });
    await vi.waitFor(() => expect(placedMessage.value?.message).toContain('is downloaded'));
    expect(translate).toHaveBeenCalledOnce();
    expect(placedMessage.value).toMatchObject({ place: 'request', key: 'translation' });
    await wordLookedUp('nb');
    expect(shown()).toBeNull();
  });

  it('a download cut off says so at the card with Try again, which fetches it again (launch checklist 2.6)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    translate.mockRejectedValueOnce(new TranslationDownloadError('interrupted', 'cut'));
    await wordLookedUp('nb');
    answer(shown()!, { place: 'request', key: 'translation' });
    await vi.waitFor(() => expect(placedMessage.value?.error).toBe(true));
    const failed = placedMessage.value!;
    expect(failed).toMatchObject({ place: 'request', key: 'translation', message: 'The download stopped before it finished. Try again.' });
    expect(failed.retry).toBeTypeOf('function');
    retryInPlace(failed);
    await vi.waitFor(() => expect(placedMessage.value?.message).toContain('is downloaded'));
    expect(translate).toHaveBeenCalledTimes(2);
  });
});
