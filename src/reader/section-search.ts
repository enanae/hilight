/**
 * Finding a chapter to go to without showing it: the next one with words or pictures (Next and Previous skip empty
 * pages), and the next one with a word the word-by-word mode stops at. Both read the book, never the screen.
 */
import { tokenizeBlock } from '../text/book-text';
import type { Book } from '../types';
import type { Vocabulary } from '../vocab/vocabulary';

type Levels = Pick<Vocabulary, 'level'>;
import { markRun, wordRuns } from './highlighter';
import type { OpenSection } from './open-section';
import { stopsAt, type StopRule } from './word-stops';

export interface SectionSearch {
  /** The first section with words or pictures from index `from` on, in direction dir, or null. */
  withWords(from: number, dir: 1 | -1): Promise<number | null>;
  /** The first section from index `from` on, in direction dir, with a word to stop at, or null. */
  withStop(from: number, dir: 1 | -1, rule: StopRule): Promise<number | null>;
  /** Forget what was found: another book or language is open. */
  forget(): void;
}

export function createSectionSearch(open: OpenSection, vocabulary: Levels): SectionSearch {
  let hasContentCache = new Map<number, Promise<boolean>>();

  function hasContent(b: Book, index: number): Promise<boolean> {
    let result = hasContentCache.get(index);
    if (!result) {
      const locale = open.language;
      result = b.textBlocks(index).then(async (blocks) => {
        if (blocks.some((block) => tokenizeBlock(block, locale).some((t) => t.isWord))) return true;
        // A page that is only a picture (a cover, a photo, a map) is worth stopping at.
        return /<(img|image|svg)\b/i.test((await b.section(index)).html);
      });
      hasContentCache.set(index, result);
    }
    return result;
  }

  async function withWords(from: number, dir: 1 | -1): Promise<number | null> {
    const b = open.book.value;
    if (!b) return null;
    for (let i = from; i >= 0 && i < b.sectionCount; i += dir) {
      if (await hasContent(b, i)) return i;
    }
    return null;
  }

  /** Whether a section has a word the word-by-word mode stops at; found on an inert copy, so that nothing on screen changes. */
  async function hasStop(b: Book, index: number, rule: StopRule): Promise<boolean> {
    const lang = open.language;
    const copy = document.implementation.createHTMLDocument('').createElement('div');
    copy.innerHTML = (await b.section(index)).html;
    let found = false;
    for (const run of wordRuns(copy)) {
      markRun(run, lang, (word) => vocabulary.level(lang, word), (span) => {
        if (stopsAt(span, rule)) found = true;
      });
      if (found) return true;
    }
    return false;
  }

  async function withStop(from: number, dir: 1 | -1, rule: StopRule): Promise<number | null> {
    const b = open.book.value;
    let index = await withWords(from, dir);
    while (b && index !== null) {
      if (await hasStop(b, index, rule)) return index;
      index = await withWords(index + dir, dir);
    }
    return null;
  }

  return {
    withWords,
    withStop,
    forget() {
      hasContentCache = new Map();
    },
  };
}
