/**
 * Safari on an iPhone lets a page speak only once the reader has pressed something, and a finger that slides over a
 * phrase is no press: the page's sound is readied in the visit's first press, for a reader who has words read aloud.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { thisDevice } from '../src/device-kind';
import { readySoundInFirstPress } from '../src/app/listen';
import { readsAloud } from '../src/sound/settings';

vi.mock('../src/device-kind', async (original) => ({ ...(await original<typeof import('../src/device-kind')>()), thisDevice: vi.fn() }));

describe('the first press of a visit', () => {
  const speak = vi.fn();
  const spanish = { name: 'Mónica', lang: 'es-ES', localService: true, default: true, voiceURI: 'Mónica' };

  beforeEach(() => {
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
    vi.stubGlobal('speechSynthesis', { getVoices: () => [spanish], speaking: false, pending: false, cancel: () => {}, speak, addEventListener: () => {} });
  });
  afterEach(() => {
    readsAloud.value = true;
    // Used up, so that no test leaves a listener to the next.
    document.body.click();
    readsAloud.value = false;
    speak.mockReset();
    vi.unstubAllGlobals();
  });

  it('lets the page speak, once', () => {
    vi.mocked(thisDevice).mockReturnValue('iPhone');
    readsAloud.value = true;
    readySoundInFirstPress();
    document.body.click();
    document.body.click();
    expect(speak.mock.calls.map(([utterance]) => utterance.text)).toEqual(['']);
  });

  it('waits until the reader has words read aloud', () => {
    vi.mocked(thisDevice).mockReturnValue('iPhone');
    readySoundInFirstPress();
    document.body.click();
    expect(speak).not.toHaveBeenCalled();
    readsAloud.value = true;
    document.body.click();
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('does nothing on a computer, where any press will do', () => {
    vi.mocked(thisDevice).mockReturnValue('Mac');
    readsAloud.value = true;
    readySoundInFirstPress();
    document.body.click();
    expect(speak).not.toHaveBeenCalled();
  });
});
