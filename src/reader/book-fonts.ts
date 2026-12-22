/**
 * The book faces of the scripts Literata does not draw (font study, 9 Dec): their @font-face rules are fetched only
 * when the reader reads in that script, and the font files only for the characters on the page. A first visit fetches
 * none of them: the language guessed from the browser waits until a book opens.
 */
import { effect } from '@preact/signals';
import { language } from '../app/state';
import { opening } from '../app/opening';
import { readStored } from '../storage';
import { shownLanguageTag } from '../text/chinese-script';
import { primaryLanguage } from '../text/word-key';

const FACES: Record<string, () => Promise<unknown>> = {
  ko: () => import('../styles/book-fonts/ko.css'),
  ja: () => import('../styles/book-fonts/ja.css'),
  zh: () => import('../styles/book-fonts/zh.css'),
  ar: () => import('../styles/book-fonts/ar.css'),
  hi: () => import('../styles/book-fonts/hi.css'),
  th: () => import('../styles/book-fonts/th.css'),
};

/** Each script's book face and a letter of it, so that the face's file for that script can be asked for by name. */
const FACE_SAMPLES: Record<string, { family: string; sample: string }> = {
  ko: { family: 'Noto Serif KR', sample: '한' },
  ja: { family: 'Zen Old Mincho', sample: 'あ' },
  zh: { family: 'Noto Serif SC', sample: '中' },
  ar: { family: 'Scheherazade New', sample: 'ب' },
  hi: { family: 'Eczar', sample: 'क' },
  th: { family: 'Noto Sans Thai Looped', sample: 'ก' },
};

/**
 * How long a book waits for its face before it shows anyway, in the browser's face. A face that arrives after the text
 * is shown redraws every line, so the words move under a reader's finger (Arabic: by a whole word, D1 10 Dec).
 */
export const BOOK_FONT_WAIT_MS = 1_500;

const loaded = new Map<string, Promise<unknown>>();

/** The script's book face for a language ('zh-TW' takes Chinese's), fetched once; nothing for Latin-script languages. */
export function loadBookFont(lang: string): Promise<unknown> | null {
  const script = primaryLanguage(lang);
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

/** The most characters of the opening page asked for: a Chinese or Japanese face comes in many files, one per set of characters. */
const SAMPLE_CHARS = 4_000;

/**
 * Resolves once the book face of the language read is ready to draw `text` (the page about to be shown), or after
 * BOOK_FONT_WAIT_MS, whichever is first; at once for a Latin-script language. A book is shown after it, so that its
 * lines do not move when the face arrives.
 */
export async function bookFontReady(lang: string, text = '', ms = BOOK_FONT_WAIT_MS): Promise<void> {
  const script = primaryLanguage(lang);
  // Taiwan Mandarin, and any book printed in Traditional characters, reads in the Traditional face (zh.css holds both).
  const traditional = lang.toLowerCase() === 'zh-tw' || shownLanguageTag(lang, text) === 'zh-Hant';
  const face = traditional ? { family: 'Noto Serif TC', sample: '中' } : FACE_SAMPLES[script];
  const rules = loadBookFont(lang);
  if (!face || !rules || typeof document === 'undefined' || !document.fonts) return;
  const ready = rules.then(() => document.fonts.load(`1em "${face.family}"`, face.sample + text.slice(0, SAMPLE_CHARS))).catch(() => undefined);
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([ready, new Promise<void>((resolve) => (timer = setTimeout(resolve, ms)))]);
  clearTimeout(timer);
}
