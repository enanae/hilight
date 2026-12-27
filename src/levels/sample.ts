/**
 * What the level samples show in a book's language: "Aa" for books in the Latin alphabet, and the book's own letters
 * for the others, where a Latin sample tells nothing about how the page will look: 字 for Japanese and Chinese, and
 * Arabic, Korean, Hindi, Thai and Russian letters too.
 */
import { descriptionOf } from '../languages/all';


export function levelSample(lang: string): string {
  return descriptionOf(lang)?.offered?.sample?.letters ?? 'Aa';
}

/**
 * The side of a column of vertical text the Unknown line stands on; the left where the language does not say.
 */
export function markSide(lang: string): 'left' | 'right' {
  return descriptionOf(lang)?.writing?.markSideInVerticalText === 'right' ? 'right' : 'left';
}
