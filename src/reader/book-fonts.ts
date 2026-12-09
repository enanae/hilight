/**
 * The book faces of the scripts Literata does not draw (font study, 9 Dec): their @font-face rules are fetched only
 * when the reader reads in that script, and the font files only for the characters on the page. A first visit fetches
 * none of them: the language guessed from the browser waits until a book opens.
 */
import { effect } from '@preact/signals';
import { language } from '../app/state';
import { opening } from '../app/opening';
import { readStored } from '../storage';

const FACES: Record<string, () => Promise<unknown>> = {
  ko: () => import('../styles/book-fonts/ko.css'),
  ja: () => import('../styles/book-fonts/ja.css'),
  zh: () => import('../styles/book-fonts/zh.css'),
  ar: () => import('../styles/book-fonts/ar.css'),
  hi: () => import('../styles/book-fonts/hi.css'),
  th: () => import('../styles/book-fonts/th.css'),
};

const loaded = new Map<string, Promise<unknown>>();

/** The script's book face for a language ('zh-TW' takes Chinese's), fetched once; nothing for Latin-script languages. */
export function loadBookFont(lang: string): Promise<unknown> | null {
  const script = lang.split('-')[0]!.toLowerCase();
  const load = FACES[script];
  if (!load) return null;
  if (!loaded.has(script)) loaded.set(script, load());
  return loaded.get(script)!;
}

/** Fetch the face of the language read, from the first book opened on (or at once for a reader who chose one before). */
export function startBookFonts(): () => void {
  const guessed = readStored('hilight-lang') === null ? language.peek() : null;
  return effect(() => {
    const lang = language.value;
    const bookComing = opening.value !== null;
    if (lang === guessed && !bookComing) return;
    void loadBookFont(lang);
  });
}
