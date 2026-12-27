import { afterEach, describe, expect, it, vi } from 'vitest';
import { listenVoice } from '../src/sound/speech';

const voice = (name: string, lang: string, localService: boolean, isDefault = false) => ({ name, lang, localService, default: isDefault, voiceURI: name }) as SpeechSynthesisVoice;

describe('the voice Listen uses', () => {
  it('is one on the device when the browser also has an online one', () => {
    const voices = [voice('Google Deutsch', 'de-DE', false, true), voice('Anna', 'de-DE', true)];
    expect(listenVoice('de', voices)?.name).toBe('Anna');
  });

  it('is the online one when that is all there is, so Settings can say so', () => {
    expect(listenVoice('de', [voice('Google Deutsch', 'de-DE', false), voice('Samantha', 'en-US', true)])?.localService).toBe(false);
  });

  it('matches the language whatever the region or separator, and is null without one', () => {
    expect(listenVoice('nb', [voice('Nora', 'nb_NO', true)])?.name).toBe('Nora');
    expect(listenVoice('fi', [voice('Nora', 'nb-NO', true)])).toBeNull();
  });

  it('is a natural one, though the Mac lists its machine voices first', () => {
    const mac = [voice('Albert', 'en-US', true), voice('Eddy (Spanish (Spain))', 'es-ES', true), voice('Eddy (Spanish (Mexico))', 'es-MX', true), voice('Mónica', 'es-ES', true), voice('Paulina', 'es-MX', true), voice('Samantha', 'en-US', true)];
    expect(listenVoice('es', mac)?.name).toBe('Mónica');
    expect(listenVoice('en', mac)?.name).toBe('Samantha');
    expect(listenVoice('es', mac.slice(0, 3))?.name).toBe('Eddy (Spanish (Spain))');
  });

  it("is one of the language's own region, unless the device has another as its default", () => {
    const french = [voice('Amélie', 'fr-CA', true), voice('Thomas', 'fr-FR', true)];
    expect(listenVoice('fr', french)?.name).toBe('Thomas');
    expect(listenVoice('fr-CA', french)?.name).toBe('Amélie');
    expect(listenVoice('fr', [voice('Amélie', 'fr-CA', true, true), french[1]!])?.name).toBe('Amélie');
    const chinese = [voice('Sinji', 'zh-HK', true), voice('Meijia', 'zh-TW', true), voice('Tingting', 'zh_CN', true)];
    expect(listenVoice('zh', chinese)?.name).toBe('Tingting');
    expect(listenVoice('zh-TW', chinese)?.name).toBe('Meijia');
  });

  it('is the better recording of two of the same region', () => {
    expect(listenVoice('de', [voice('Anna', 'de-DE', true), voice('Anna (Enhanced)', 'de-DE', true)])?.name).toBe('Anna (Enhanced)');
  });
});

describe("the wait for the browser's list of voices", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  /** A browser whose list is empty until it says that the voices have come. */
  async function browserListingLate() {
    const voices: SpeechSynthesisVoice[] = [];
    const heard = new Set<() => void>();
    vi.stubGlobal('SpeechSynthesisUtterance', class {});
    vi.stubGlobal('speechSynthesis', { getVoices: () => voices, addEventListener: (_: string, hear: () => void) => heard.add(hear), removeEventListener: (_: string, hear: () => void) => heard.delete(hear) });
    vi.resetModules();
    const speech = await import('../src/sound/speech');
    const list = () => {
      voices.push(voice('Majed', 'ar-001', true));
      heard.forEach((hear) => hear());
    };
    return { speech, list };
  }

  it('ends when the list comes, and there is none after', async () => {
    const { speech, list } = await browserListingLate();
    const wait = speech.voicesToCome();
    expect(wait).not.toBeNull();
    list();
    await wait;
    expect(speech.listenVoice('ar')?.name).toBe('Majed');
    expect(speech.voicesToCome()).toBeNull();
  });

  it('ends after a second in a browser that has no voices, once', async () => {
    vi.useFakeTimers();
    const { speech } = await browserListingLate();
    const wait = speech.voicesToCome();
    await vi.advanceTimersByTimeAsync(1000);
    await wait;
    expect(speech.voicesToCome()).toBeNull();
  });
});
