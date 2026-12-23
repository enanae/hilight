/** When the book face of the language read is fetched (reader/book-fonts.ts has the faces). */
import { effect } from '@preact/signals';
import { loadBookFont } from '../reader/book-fonts';
import { readStored } from '../storage';
import { opening } from './opening';
import { language } from './state';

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
