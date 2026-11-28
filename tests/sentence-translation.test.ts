import { afterEach, describe, expect, it, vi } from 'vitest';
import { markSentence, sentenceAround } from '../src/app/sentence';
import { highlightWords } from '../src/reader/highlighter';
import { targetLanguage, translate, translatedCount, translationLink, translationSupport } from '../src/translate/translator';

function page(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.replaceChildren(root);
  highlightWords(root, 'es', () => 0);
  return root;
}
const word = (root: HTMLElement, text: string) => [...root.querySelectorAll<HTMLElement>('.hl-word')].find((s) => s.textContent === text)!;

afterEach(() => {
  vi.unstubAllGlobals();
  markSentence(null);
});

describe('sentenceAround', () => {
  it('finds the sentence a word is in, across markup, and its word spans', () => {
    const root = page('<p>El gato duerme. La casa es <em>muy</em> grande, creo. Adiós.</p><p>Otra cosa.</p>');
    const found = sentenceAround(word(root, 'muy'), 'es')!;
    expect(found.text).toBe('La casa es muy grande, creo.');
    expect(found.spans.map((s) => s.textContent)).toEqual(['La', 'casa', 'es', 'muy', 'grande', 'creo']);
  });

  it('stays inside the word\'s own paragraph', () => {
    const root = page('<p>El gato duerme</p><p>Otra cosa.</p>');
    expect(sentenceAround(word(root, 'gato'), 'es')!.text).toBe('El gato duerme');
  });

  it('marks the sentence and takes the mark away again', () => {
    const root = page('<p>El gato duerme. La casa es grande.</p>');
    markSentence(sentenceAround(word(root, 'casa'), 'es'));
    expect([...root.querySelectorAll('.hl-sentence')].map((s) => s.textContent)).toEqual(['La', 'casa', 'es', 'grande']);
    markSentence(null);
    expect(root.querySelector('.hl-sentence')).toBeNull();
  });
});

describe('the browser translator', () => {
  it('reports none where the browser has no translator, and for a pair of the same language', async () => {
    expect(await translationSupport('es', 'en')).toBe('none');
    vi.stubGlobal('Translator', { availability: async () => 'available', create: async () => ({ translate: async () => '' }) });
    expect(await translationSupport('en', 'en')).toBe('none');
  });

  it('maps the browser\'s states and uses its code for Norwegian', async () => {
    const availability = vi.fn(async (o: { sourceLanguage: string }) => (o.sourceLanguage === 'no' ? 'downloadable' : o.sourceLanguage === 'th' ? 'unavailable' : 'available'));
    vi.stubGlobal('Translator', { availability, create: async () => ({ translate: async () => '' }) });
    expect(await translationSupport('nb', 'en')).toBe('download');
    expect(await translationSupport('es', 'en')).toBe('ready');
    expect(await translationSupport('th', 'en')).toBe('none');
  });

  it('translates, reports download progress, and asks only once for the same sentence', async () => {
    const translateOnce = vi.fn(async (text: string) => `EN(${text})`);
    const create = vi.fn(async (o: { monitor?(m: EventTarget): void }) => {
      const monitor = new EventTarget();
      o.monitor?.(monitor);
      monitor.dispatchEvent(Object.assign(new Event('downloadprogress'), { loaded: 0.5 }));
      return { translate: translateOnce };
    });
    vi.stubGlobal('Translator', { availability: async () => 'downloadable', create });
    const progress: number[] = [];
    expect(await translate('Hola.', 'es', 'de', (p) => progress.push(p))).toBe('EN(Hola.)');
    expect(await translate('Hola.', 'es', 'de')).toBe('EN(Hola.)');
    expect(await translate('Adiós.', 'es', 'de')).toBe('EN(Adiós.)');
    expect(progress).toEqual([0.5]);
    expect(create).toHaveBeenCalledOnce();
    expect(translateOnce).toHaveBeenCalledTimes(2);
  });

  it('keeps at most 200 translated sentences, dropping the one used longest ago', async () => {
    const translateOnce = vi.fn(async (text: string) => `EN(${text})`);
    vi.stubGlobal('Translator', { availability: async () => 'available', create: async () => ({ translate: translateOnce }) });
    for (let i = 0; i < 205; i++) await translate(`Frase ${i}.`, 'es', 'it');
    expect(translatedCount()).toBeLessThanOrEqual(200);
    translateOnce.mockClear();
    // The last one is kept; the first was dropped and is translated again.
    await translate('Frase 204.', 'es', 'it');
    expect(translateOnce).not.toHaveBeenCalled();
    await translate('Frase 0.', 'es', 'it');
    expect(translateOnce).toHaveBeenCalledOnce();
  });

  it('rejects without a translator', async () => {
    await expect(translate('Hola.', 'es', 'fr')).rejects.toThrow();
  });
});

describe('translationLink and targetLanguage', () => {
  it('builds a link with the languages and the text', () => {
    const url = new URL(translationLink('¿Qué tal?', 'nb', 'en'));
    expect(url.hostname).toBe('translate.google.com');
    expect(url.searchParams.get('sl')).toBe('no');
    expect(url.searchParams.get('text')).toBe('¿Qué tal?');
  });

  it('translates into the device language, or English when the book is in it', () => {
    vi.stubGlobal('navigator', { language: 'nb-NO' });
    expect(targetLanguage('es')).toBe('nb');
    expect(targetLanguage('nb')).toBe('en');
  });
});
