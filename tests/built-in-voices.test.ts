import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { builtInVoice, earlierVoice, hasBuiltInVoices, languagesWithVoices, voiceLeftOut, voiceSites } from '../src/voice/voice-table';
import { prepareText, readStyle, speakerOf } from '../src/voice/supertonic';
import table from '../src/voice/voices.json';

const voice = vi.hoisted(() => ({
  stored: false,
  /** The language is read with the voice it had before. */
  earlier: false,
  soundOf: vi.fn(async (_text: string, _lang: string) => ({ samples: new Float32Array(4), sampleRate: 22050 })),
  readyVoice: vi.fn(async (_lang: string, _onProgress?: (fraction: number, bytes?: { received: number; total: number }) => void) => {}),
  stopPlaying: vi.fn(),
  play: vi.fn(async () => {}),
  sayAhead: vi.fn(),
  unlockAudio: vi.fn(),
  stopVoiceDownload: vi.fn(),
}));
vi.mock('../src/voice/built-in-voice', () => ({
  soundOf: voice.soundOf,
  readyVoice: voice.readyVoice,
  sayAhead: voice.sayAhead,
  stopVoiceDownload: voice.stopVoiceDownload,
  voiceStored: async () => voice.stored,
  usesEarlierVoice: () => voice.earlier,
  voiceInUse: (lang: string) => (voice.earlier ? earlierVoice(lang) : builtInVoice(lang)),
  voiceDownloadMb: (v: { downloadMb: number }) => v.downloadMb + 34,
}));
vi.mock('../src/voice/play-sound', () => ({ play: voice.play, stopPlaying: voice.stopPlaying, unlockAudio: voice.unlockAudio }));

const { listen, listenAhead, readOpenedAloud } = await import('../src/app/listen');
const { lightVisit } = await import('../src/app/crash-guard');
const { actionToast, toasts } = await import('../src/app/state');
const { offerNewerVoiceAgain } = await import('../src/app/voice-download');
const { listenVoiceChoice, readsAloud } = await import('../src/sound/settings');

const SITES = 'https://voices.example/one,https://voices.example/two/';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  actionToast.value = null;
  toasts.value = [];
  listenVoiceChoice.value = 'device';
  readsAloud.value = false;
  voice.stored = false;
  voice.earlier = false;
  for (const lang of languagesWithVoices()) offerNewerVoiceAgain(lang);
});

describe('the table of built-in voices', () => {
  it('is off without VITE_VOICES: no language has a voice', () => {
    vi.stubEnv('VITE_VOICES', '');
    expect(voiceSites()).toEqual([]);
    expect(hasBuiltInVoices()).toBe(false);
    expect(builtInVoice('nb')).toBeNull();
  });

  it('finds each voice on its own site, without the model card, whatever the region in the language code', () => {
    vi.stubEnv('VITE_VOICES', SITES);
    expect(voiceSites()).toEqual(['https://voices.example/one/', 'https://voices.example/two/']);
    const norwegian = builtInVoice('nb-NO')!;
    expect(norwegian.engine).toBe('piper');
    expect(norwegian.files.map((file) => file.url)).toEqual([
      'https://voices.example/one/no_NO-talesyntese-medium/no_NO-talesyntese-medium.onnx',
      'https://voices.example/one/no_NO-talesyntese-medium/no_NO-talesyntese-medium.onnx.json',
    ]);
    const korean = builtInVoice('ko')!;
    expect(korean.engine).toBe('supertonic');
    expect(korean.files.every((file) => file.url.startsWith('https://voices.example/two/supertonic-3/'))).toBe(true);
    expect(korean.files.some((file) => file.url.endsWith('LICENSE'))).toBe(false);
  });

  it('leaves Supertonic out on an iPhone or iPad, where it crashed the page; Piper stays', () => {
    vi.stubEnv('VITE_VOICES', SITES);
    vi.stubGlobal('navigator', { ...navigator, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', maxTouchPoints: 5 });
    expect(builtInVoice('ko')).toBeNull();
    expect(builtInVoice('ja')).toBeNull();
    expect(voiceLeftOut('ko')).toBe('supertonic');
    expect(builtInVoice('nb')?.engine).toBe('piper');
    expect(voiceLeftOut('nb')).toBeNull();
  });

  it.each([['es', 'es_ES-davefx-medium'], ['fi', 'fi_FI-harri-medium']])('reads %s with Supertonic, and with the smaller Piper voice on an iPhone, where a reader may have it already', (lang, piper) => {
    vi.stubEnv('VITE_VOICES', SITES);
    expect(builtInVoice(lang)?.engine).toBe('supertonic');
    vi.stubGlobal('navigator', { ...navigator, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', maxTouchPoints: 5 });
    expect(builtInVoice(lang)?.id).toBe(piper);
    expect(voiceLeftOut(lang)).toBeNull();
  });

  it('has no voice for a site that is not listed', () => {
    vi.stubEnv('VITE_VOICES', 'https://voices.example/one/');
    expect(builtInVoice('nb')).not.toBeNull();
    expect(builtInVoice('ko')).toBeNull();
  });

  it('holds only voices whose licence lets HiLight share them, each file sized and hashed, sites under 1 GB', () => {
    const voices = Object.values(table.voices) as { site: number; licence: string; files: { size: number; sha256: string }[] }[];
    const perSite = new Map<number, number>();
    for (const entry of voices) {
      expect(entry.licence).toMatch(/CC0|CC-BY 4\.0|Apache 2\.0|creativecommons\.org\/licenses\/by\/4\.0|OpenRAIL-M/);
      for (const file of entry.files) {
        expect(file.size).toBeGreaterThan(0);
        expect(file.size).toBeLessThan(100e6);
        expect(file.sha256).toMatch(/^[0-9a-f]{64}$/);
        perSite.set(entry.site, (perSite.get(entry.site) ?? 0) + file.size);
      }
    }
    for (const bytes of perSite.values()) expect(bytes).toBeLessThan(1e9);
    expect(languagesWithVoices()).not.toContain('zh');
  });
});

describe('Supertonic', () => {
  it('reads text as the model was trained to: plain marks, a stop at the end, in its language tags', () => {
    expect(prepareText('여우', 'ko')).toBe(`<ko>${'여우'.normalize('NFKD')}.</ko>`);
    expect(prepareText('“Ciao” — disse ', 'it')).toBe('<it>"Ciao" - disse.</it>');
    expect(prepareText('Fine!', 'it')).toBe('<it>Fine!</it>');
  });

  it('reads Finnish with the voice Ane chose, and every other language with the first', () => {
    vi.stubEnv('VITE_VOICES', SITES);
    expect(builtInVoice('fi')?.engine).toBe('supertonic');
    expect(speakerOf('fi-FI')).toBe(7);
    expect(speakerOf('ko')).toBe(0);
  });

  it('takes one voice of voice.bin: its two tables, after the six numbers that give their shapes', () => {
    const [voices, ttlRows, ttlColumns, dpRows, dpColumns] = [2, 2, 3, 1, 2];
    const ttl = ttlRows * ttlColumns;
    const dp = dpRows * dpColumns;
    const bytes = new ArrayBuffer(48 + voices * (ttl + dp) * 4);
    new BigInt64Array(bytes, 0, 6).set([voices, ttlRows, ttlColumns, voices, dpRows, dpColumns].map(BigInt));
    const numbers = new Float32Array(bytes, 48);
    numbers.forEach((_, i) => (numbers[i] = i));
    class Tensor {
      constructor(
        readonly type: string,
        readonly data: Float32Array,
        readonly dims: number[],
      ) {}
    }
    const style = readStyle({ Tensor } as never, bytes, 1) as unknown as { ttl: Tensor; dp: Tensor };
    expect([...style.ttl.data]).toEqual([6, 7, 8, 9, 10, 11]);
    expect(style.ttl.dims).toEqual([1, 2, 3]);
    expect([...style.dp.data]).toEqual([14, 15]);
    expect(() => readStyle({ Tensor } as never, bytes, 2)).toThrow();
  });
});

describe('Listen', () => {
  const spoken: string[] = [];
  const deviceVoice = (localService: boolean) => ({ name: 'Nora', lang: 'nb-NO', localService, default: true, voiceURI: 'Nora' });

  function deviceWith(voices: ReturnType<typeof deviceVoice>[]): void {
    spoken.length = 0;
    vi.stubGlobal('SpeechSynthesisUtterance', class {
      lang = '';
      voice: unknown = null;
      constructor(readonly text: string) {}
    });
    vi.stubGlobal('speechSynthesis', { getVoices: () => voices, cancel: () => {}, speak: (u: { text: string }) => spoken.push(u.text) });
  }

  beforeEach(() => vi.stubEnv('VITE_VOICES', SITES));

  it("uses the device's own voice when it has one and the reader did not choose HiLight's", async () => {
    deviceWith([deviceVoice(true)]);
    await listen('reven', 'nb');
    expect(spoken).toEqual(['reven']);
    expect(voice.soundOf).not.toHaveBeenCalled();
  });

  it("asks before the first download when the device has no voice of its own, an online one not counting", async () => {
    deviceWith([deviceVoice(false)]);
    await listen('reven', 'nb');
    expect(spoken).toEqual([]);
    expect(actionToast.value?.message).toBe('There is no Norwegian voice on this device. You can download the Piper Norwegian voice.');
    expect(actionToast.value?.detail).toMatch(/^\d+ MB\. It stays on this device and works offline\.$/);
    actionToast.value!.run();
    await vi.waitFor(() => expect(voice.play).toHaveBeenCalled());
    expect(voice.readyVoice).toHaveBeenCalledWith('nb', expect.any(Function));
    expect(voice.soundOf).toHaveBeenCalledWith('reven', 'nb');
  });

  it('says how far the download has got and that it happens once; Stop ends it without an error', async () => {
    deviceWith([deviceVoice(false)]);
    let stop: (error: Error) => void = () => {};
    let arrived: (bytes: number) => void = () => {};
    voice.readyVoice.mockImplementationOnce(async (_lang, onProgress) => {
      arrived = (received) => onProgress?.(received / 145e6, { received, total: 145e6 });
      await new Promise<void>((_resolve, reject) => (stop = reject));
    });
    await listen('reven', 'nb');
    // As the message line does (offers.ts): the offer goes, then its action runs.
    const offer = actionToast.value!;
    actionToast.value = null;
    offer.run();
    const shown = () => actionToast.value;
    // At once, before anything has arrived.
    expect(shown()?.message).toBe('Downloading the Piper Norwegian voice (0%)');
    arrived(61e6);
    expect(shown()?.message).toBe('Downloading the Piper Norwegian voice (40%)');
    expect(shown()?.detail).toBe('You download it only once, and it is kept on this device.');
    expect(shown()?.label).toBe('Stop');
    shown()!.run();
    expect(voice.stopVoiceDownload).toHaveBeenCalled();
    stop(new Error('aborted'));
    await vi.waitFor(() => expect(actionToast.value).toBeNull());
    expect(voice.play).not.toHaveBeenCalled();
    expect(toasts.value).toEqual([]);
  });

  it('says when the voice is ready, and reads the word asked for last', async () => {
    deviceWith([deviceVoice(false)]);
    let done: () => void = () => {};
    voice.readyVoice.mockImplementationOnce(async (_lang, onProgress) => {
      await new Promise<void>((resolve) => (done = resolve));
      onProgress?.(1, { received: 145e6, total: 145e6 });
    });
    await listen('reven', 'nb');
    actionToast.value!.run();
    // Put away with ×, the message comes back when Listen is pressed, and no second download is offered.
    const progress = actionToast.value!;
    actionToast.value = null;
    progress.dismissed!();
    await listen('ulv', 'nb');
    expect(actionToast.value).toMatchObject({ message: 'Downloading the Piper Norwegian voice (0%)' });
    done();
    await vi.waitFor(() => expect(voice.play).toHaveBeenCalledTimes(1));
    expect(voice.soundOf.mock.calls).toEqual([['ulv', 'nb']]);
    expect(actionToast.value).toBeNull();
    expect(toasts.value.at(-1)).toMatchObject({ message: 'The Piper Norwegian voice is ready.', answers: true });
  });

  it("goes on with the downloaded voice when the browser named one of the device's only after the question", async () => {
    const voices = [deviceVoice(false)];
    deviceWith(voices);
    await listen('reven', 'nb');
    voices.push(deviceVoice(true));
    actionToast.value!.run();
    await vi.waitFor(() => expect(voice.play).toHaveBeenCalledTimes(1));
    expect(listenVoiceChoice.value).toBe('hilight');
    voice.stored = true;
    await listen('ulv', 'nb');
    expect(voice.play).toHaveBeenCalledTimes(2);
    expect(spoken).toEqual([]);
  });

  it('reads only the newest of several quick presses', async () => {
    deviceWith([deviceVoice(false)]);
    voice.stored = true;
    await Promise.all([listen('reven', 'nb'), listen('ulv', 'nb'), listen('hare', 'nb')]);
    expect(voice.soundOf.mock.calls.map(([text]) => text)).toEqual(['hare']);
    expect(voice.play).toHaveBeenCalledTimes(1);
  });

  it('says so when neither the device nor HiLight has a voice for the language, but not each time a word opens', async () => {
    deviceWith([deviceVoice(true)]);
    readsAloud.value = true;
    readOpenedAloud('แมว', 'th');
    expect(toasts.value).toEqual([]);
    await listen('แมว', 'th');
    expect(toasts.value.at(-1)?.message).toBe("There is no Thai voice on this device, so the word can't be read aloud.");
    expect(spoken).toEqual([]);
  });

  it("reads with the device's voice, and says so, when the downloaded voice stopped working", async () => {
    deviceWith([deviceVoice(true)]);
    listenVoiceChoice.value = 'hilight';
    voice.stored = true;
    voice.soundOf.mockImplementationOnce(async () => {
      throw Object.assign(new Error('The voice stopped answering'), { name: 'VoiceStopped' });
    });
    await listen('ulv', 'nb');
    expect(spoken).toEqual(['ulv']);
    expect(toasts.value.at(-1)?.message).toBe("The Piper Norwegian voice stopped working, so the word was read with the voice on your device.");
    expect(voice.play).not.toHaveBeenCalled();
  });

  it('asks a voice that failed once more, and then reads with the voice of the device', async () => {
    deviceWith([deviceVoice(true)]);
    listenVoiceChoice.value = 'hilight';
    voice.stored = true;
    const fail = async () => {
      throw new Error('The voice was put to sleep');
    };
    voice.soundOf.mockImplementationOnce(fail);
    await listen('ulv', 'nb');
    expect(voice.play).toHaveBeenCalledTimes(1);
    expect(toasts.value).toEqual([]);
    voice.soundOf.mockImplementationOnce(fail).mockImplementationOnce(fail);
    await listen('hare', 'nb');
    expect(voice.play).toHaveBeenCalledTimes(1);
    expect(spoken).toEqual(['hare']);
  });

  it("goes back to the device's online voice, and does not ask again, when the reader says no", async () => {
    deviceWith([deviceVoice(false)]);
    await listen('reven', 'nb');
    actionToast.value!.dismissed!();
    expect(spoken).toEqual(['reven']);
    actionToast.value = null;
    await listen('hare', 'nb');
    expect(actionToast.value).toBeNull();
    expect(spoken).toEqual(['reven', 'hare']);
  });

  describe('for a reader who has the Piper voice that Supertonic replaced', () => {
    beforeEach(() => {
      deviceWith([]);
      voice.stored = true;
      voice.earlier = true;
    });
    /** Listen to a word, and what is offered then; the message is gone before the next word. */
    async function offeredAt(word: string, lang: string): Promise<string | null> {
      actionToast.value = null;
      await listen(word, lang);
      const shown = actionToast.peek() as { message: string } | null;
      expect(voice.soundOf).toHaveBeenLastCalledWith(word, lang);
      expect(voice.play).toHaveBeenCalled();
      return shown?.message ?? null;
    }

    it.each([['es', 'Spanish'], ['fi', 'Finnish']])('reads the word with it, and offers the newer voice once (%s)', async (lang, name) => {
      expect(await offeredAt('a', lang)).toBe(`The Supertonic ${name} voice is easier to understand than the Piper ${name} voice you have now.`);
      expect(await offeredAt('b', lang)).toBeNull();
    });

    it('never asks again after a no, until the voice is chosen in Settings', async () => {
      await listen('a', 'es');
      actionToast.value!.dismissed!();
      expect(localStorage.getItem('hilight-kept-voices')).toBe('es');
      expect(await offeredAt('b', 'es')).toBeNull();
      offerNewerVoiceAgain('es');
      expect(await offeredAt('c', 'es')).not.toBeNull();
    });

    it('asks nothing while the device is offline', async () => {
      vi.stubGlobal('navigator', { ...navigator, onLine: false });
      expect(await offeredAt('a', 'es')).toBeNull();
    });

    it('downloads the newer voice when the reader says yes', async () => {
      await listen('a', 'es');
      actionToast.value!.run();
      await vi.waitFor(() => expect(voice.readyVoice).toHaveBeenCalledWith('es', expect.any(Function)));
    });
  });

  it('asks again when the voice is chosen in Settings, also after No thanks', async () => {
    deviceWith([deviceVoice(true)]);
    listenVoiceChoice.value = 'hilight';
    await listen('reven', 'nb');
    actionToast.value!.dismissed!();
    actionToast.value = null;
    expect(spoken).toEqual(['reven']);
    await listen('hare', 'nb');
    expect(actionToast.value).toMatchObject({ message: 'To use the Piper Norwegian voice, download it once.' });
    expect(spoken).toEqual(['reven']);
  });

  it("says why the device's voice reads when HiLight closed unexpectedly before", async () => {
    deviceWith([deviceVoice(true)]);
    listenVoiceChoice.value = 'hilight';
    voice.stored = true;
    lightVisit.value = true;
    await listen('reven', 'nb');
    lightVisit.value = false;
    expect(spoken).toEqual(['reven']);
    expect(toasts.value.at(-1)?.message).toBe('HiLight closed unexpectedly last time.');
  });

  it("speaks at once with HiLight's voice once it is on the device and chosen in Settings", async () => {
    deviceWith([deviceVoice(true)]);
    listenVoiceChoice.value = 'hilight';
    voice.stored = true;
    await listen('ulv', 'da');
    expect(voice.soundOf).toHaveBeenCalledWith('ulv', 'da');
    expect(voice.play).toHaveBeenCalled();
    expect(spoken).toEqual([]);
  });

  it('makes the next words ahead only where HiLight reads the language', () => {
    deviceWith([{ ...deviceVoice(true), lang: 'fi-FI' }]);
    listenAhead(['a', 'b'], 'fi');
    expect(voice.sayAhead).not.toHaveBeenCalled();
    listenVoiceChoice.value = 'hilight';
    listenAhead(['a', 'b'], 'fi');
    expect(voice.sayAhead).toHaveBeenCalledWith(['a', 'b'], 'fi');
  });

  it('reads an opened word aloud only when the reader turned that on', async () => {
    deviceWith([{ ...deviceVoice(true), lang: 'sv-SE' }]);
    readOpenedAloud('räv', 'sv');
    expect(spoken).toEqual([]);
    readsAloud.value = true;
    readOpenedAloud('räv', 'sv');
    await vi.waitFor(() => expect(spoken).toEqual(['räv']));
  });

  it('makes the sound of an opened word ready, for a reader who may press Listen', () => {
    deviceWith([]);
    readOpenedAloud('kettu', 'fi');
    expect(voice.sayAhead).toHaveBeenCalledWith(['kettu'], 'fi');
    expect(voice.play).not.toHaveBeenCalled();
  });
});
