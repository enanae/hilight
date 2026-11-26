/**
 * Sentence translation with the browser's own translator (Chrome and Edge on
 * desktop): it runs on the device, so the text goes nowhere. A language pair
 * is downloaded by the browser the first time it is used. Where the browser
 * has no translator, the caller offers a link to a translation site instead.
 * (An engine for phones is set aside on the branch `phone-translation`.)
 */

interface BrowserTranslator {
  translate(text: string): Promise<string>;
}
interface TranslatorOptions {
  sourceLanguage: string;
  targetLanguage: string;
  monitor?(monitor: EventTarget): void;
}
interface TranslatorStatic {
  availability(options: TranslatorOptions): Promise<'unavailable' | 'downloadable' | 'downloading' | 'available'>;
  create(options: TranslatorOptions): Promise<BrowserTranslator>;
}

/** Codes the app uses that the browser's translator knows under another one. */
const CODES: Record<string, string> = { nb: 'no' };
const code = (language: string) => CODES[language] ?? language;

function browserTranslator(): TranslatorStatic | null {
  const found = (globalThis as { Translator?: TranslatorStatic }).Translator;
  return found && typeof found.create === 'function' ? found : null;
}

export type TranslationSupport =
  /** No translator in this browser, or not for this pair of languages. */
  | 'none'
  /** Usable after the browser has downloaded the language pair. */
  | 'download'
  | 'ready';

export async function translationSupport(from: string, to: string): Promise<TranslationSupport> {
  const translator = browserTranslator();
  if (!translator || code(from) === code(to)) return 'none';
  try {
    const state = await translator.availability({ sourceLanguage: code(from), targetLanguage: code(to) });
    return state === 'available' ? 'ready' : state === 'unavailable' ? 'none' : 'download';
  } catch {
    return 'none';
  }
}

/** One translator per language pair, kept for the page's life. */
const translators = new Map<string, Promise<BrowserTranslator>>();
/** Sentences already translated, by pair and text. */
const translated = new Map<string, string>();

/**
 * Translate a text. `onProgress` gets the downloaded fraction 0..1 while the
 * browser fetches the language pair. Rejects when the browser cannot
 * translate this pair.
 */
export async function translate(text: string, from: string, to: string, onProgress?: (fraction: number) => void): Promise<string> {
  const pair = `${code(from)}>${code(to)}`;
  const key = `${pair}\n${text}`;
  const known = translated.get(key);
  if (known !== undefined) return known;
  const api = browserTranslator();
  if (!api) throw new Error('This browser has no translator');
  let translator = translators.get(pair);
  if (!translator) {
    translator = api.create({
      sourceLanguage: code(from),
      targetLanguage: code(to),
      monitor(monitor) {
        monitor.addEventListener('downloadprogress', (event) => onProgress?.((event as ProgressEvent).loaded));
      },
    });
    translators.set(pair, translator);
    // A failed start is tried again on the next request.
    translator.catch(() => translators.delete(pair));
  }
  const result = await (await translator).translate(text);
  translated.set(key, result);
  return result;
}

/** A page that shows the text translated, for browsers without a translator of their own. */
export function translationLink(text: string, from: string, to: string): string {
  const query = new URLSearchParams({ sl: code(from), tl: code(to), text, op: 'translate' });
  return `https://translate.google.com/?${query}`;
}

/** The language to translate into: the device's, or English when the book is in the device's language. */
export function targetLanguage(bookLanguage: string): string {
  const device = (typeof navigator === 'undefined' ? 'en' : navigator.language).toLowerCase().split('-')[0] || 'en';
  const own = device === 'no' || device === 'nn' ? 'nb' : device;
  return own === bookLanguage ? 'en' : own;
}
