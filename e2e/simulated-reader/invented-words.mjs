/**
 * The invented words that hide a language from a reader who would otherwise know it (made by invent_words.py). They are
 * only drawn: HiLight works with the real words. So the device gets the fonts that draw them, and what a reader copies
 * from the screen into a field is typed as the real word.
 */
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const WORD = /[\p{L}\p{M}]+/gu;

/** `text` in capitals where `like` has them. */
function writtenLike(like, text) {
  if (like.length > 1 && like === like.toUpperCase()) return text.toUpperCase();
  return like[0] === like[0].toUpperCase() ? text[0].toUpperCase() + text.slice(1) : text;
}

/** `text` with every invented word as the real word it stands for. `invented` is { real: invented }. */
export function asRealWords(text, invented) {
  const real = new Map(Object.entries(invented).map(([word, other]) => [other, word]));
  return text.replace(WORD, (typed) => {
    const word = real.get(typed.normalize('NFC').toLowerCase());
    return word ? writtenLike(typed, word) : typed;
  });
}

export class InventedWords {
  constructor(folder) {
    this.folder = resolve(folder);
    this.copies = [];
    this.words = JSON.parse(readFileSync(join(this.folder, 'words.json'), 'utf8'));
  }

  /** What the browser is started with, so that HiLight's own text, in a font of the computer, shows them too. */
  get environment() {
    return { ...process.env, FONTCONFIG_FILE: join(this.folder, 'fonts.conf') };
  }

  /** A copy of a build of HiLight in which the book font draws them. */
  inBuild(build) {
    const copy = mkdtempSync(join(tmpdir(), 'build-'));
    this.copies.push(copy);
    cpSync(build, copy, { recursive: true });
    const fonts = join(this.folder, 'fonts', 'web');
    const [names, assets] = [readdirSync(fonts), new Set(readdirSync(join(copy, 'assets')))];
    const missing = names.filter((name) => !assets.has(name));
    if (names.length === 0 || missing.length > 0) throw new Error(`the invented words were made for a build with other fonts (${missing.join(', ')}); run invent_words.py for this build`);
    for (const name of names) cpSync(join(fonts, name), join(copy, 'assets', name));
    return copy;
  }

  removeCopies() {
    for (const copy of this.copies) rmSync(copy, { recursive: true, force: true });
  }

  typed(text) {
    return asRealWords(text, this.words);
  }
}
