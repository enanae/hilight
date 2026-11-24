import { sectionRoot } from './wiktionary-page';

/**
 * Where a "see" box sends the reader, per box class, as a selector for the
 * link to the target. A Chinese box ("For pronunciation and definitions of
 * 电话 – see 電話") links the word's own characters first, so its target is
 * the link inside the bold "see" text. A Japanese box (ja-see; ja-see-kango
 * renders with the same class) lists its targets, the first is taken.
 */
const SEE_BOXES: [box: string, link: string][] = [
  ['table.zh-see', 'b a[title]:not(.new)'],
  ['table.ja-see', 'a[title]:not(.new)'],
];

/**
 * The page a language section points to instead of defining the word, as
 * simplified Chinese pages point to the traditional form and kana pages to
 * the kanji spelling; null when the section has no such box.
 */
export function seeTarget(data: unknown): string | null {
  const root = sectionRoot(data);
  if (!root) return null;
  for (const [box, link] of SEE_BOXES) {
    const target = root.querySelector(box)?.querySelector(link)?.getAttribute('title');
    if (target) return target;
  }
  return null;
}
