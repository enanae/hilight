/**
 * What the level samples show in a book's language (story VR4): "Aa" for books in the Latin alphabet, and the book's
 * own letters for the others, where a Latin sample tells nothing about how the page will look: 字 for Japanese and
 * Chinese, and since the red team of 21 Dec (S-4) Arabic, Korean, Hindi, Thai and Russian letters too.
 */
import { primaryLanguage } from '../text/word-key';
const SAMPLES: Record<string, string> = { ja: '字', zh: '字', ar: 'أب', ko: '가', hi: 'क', th: 'ก', ru: 'Аа', uk: 'Аа' };

export function levelSample(lang: string): string {
  return SAMPLES[primaryLanguage(lang)] ?? 'Aa';
}

/**
 * The side of a column of vertical text the Unknown line stands on (story VR5): the left in Japanese, where furigana
 * take the right; the right in Chinese, where a line on the left traditionally marks a name.
 */
export function markSide(lang: string): 'left' | 'right' {
  return /^zh(-|$)/i.test(lang) ? 'right' : 'left';
}
