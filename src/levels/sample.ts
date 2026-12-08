/**
 * What the level samples show in a book's language (story VR4): "Aa" for books in Latin and other alphabets, 字 for
 * Japanese and Chinese, where a Latin sample tells nothing about how the page's own characters will look.
 */
const CHARACTER_BOOKS = /^(ja|zh)(-|$)/i;

export function levelSample(lang: string): string {
  return CHARACTER_BOOKS.test(lang) ? '字' : 'Aa';
}

/**
 * The side of a column of vertical text the Unknown line stands on (story VR5): the left in Japanese, where furigana
 * take the right; the right in Chinese, where a line on the left traditionally marks a name.
 */
export function markSide(lang: string): 'left' | 'right' {
  return /^zh(-|$)/i.test(lang) ? 'right' : 'left';
}
