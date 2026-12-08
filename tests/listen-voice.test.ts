import { describe, expect, it } from 'vitest';
import { listenVoice } from '../src/app/components/word-panel/PanelHead';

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
});
