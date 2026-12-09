import { sectionRoot } from './wiktionary-page';
import type { Section } from './wiktionary';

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

/** A Japanese box's word class in brackets ("[verb]"), as the section heading names it ("Verb"). */
const BRACKETED_CLASS = /^\[([a-z ]+)\]$/;

/**
 * The definitions a Japanese "see" box gives for each spelling it lists, as sections: a kana page (つく) lists the
 * words it may be written as (付く "to be attached", 着く "to arrive", 突く "to poke"…) with their senses, and each
 * line is kept, prefixed with its spelling in the box's own brackets (【付く】), from every box of the page. Reading only the first spelling's
 * page gave the kana word the first spelling's senses, whatever word the book has (first-page check, 8 Dec: つい, つみ,
 * まいた, せい, とうとう). Lines that only name another spelling ("alternative form of 止まる") are left out. Empty for
 * a box with one spelling: its page is read instead, for the whole entry (seeTarget).
 */
export function seeSections(data: unknown): Section[] {
  // A page with several histories ("Etymology 1", "Etymology 2": やむ) has a box under each, often of one spelling.
  const boxes = [...(sectionRoot(data)?.querySelectorAll('table.ja-see') ?? [])];
  const rows = boxes.flatMap((box) => [...box.querySelectorAll(':scope > tbody > tr > td > table')]);
  const spelled = rows.flatMap((row) => {
    const spelling = row.querySelector('a[title]:not(.new)')?.getAttribute('title');
    return spelling ? [{ spelling, row }] : [];
  });
  if (spelled.length < 2) return [];
  const sections: Section[] = [];
  for (const { spelling, row } of spelled) {
    for (const line of row.querySelectorAll('dd')) {
      const label = line.querySelector(':scope > span:first-child');
      const word = BRACKETED_CLASS.exec(label?.textContent?.trim() ?? '')?.[1];
      if (!label || !word || line.querySelector('.form-of-definition')) continue;
      const copy = line.cloneNode(true) as Element;
      copy.firstElementChild?.remove();
      for (const extra of copy.querySelectorAll('div')) extra.remove();
      const text = copy.innerHTML.trim();
      if (!text) continue;
      const partOfSpeech = word.charAt(0).toUpperCase() + word.slice(1);
      const definition = `<span lang="ja">【${escapeHtml(spelling)}】</span> ${text}`;
      const last = sections.at(-1);
      if (last?.partOfSpeech === partOfSpeech && last.headword === spelling) last.definitions.push(definition);
      else sections.push({ partOfSpeech, definitions: [definition], headword: spelling });
    }
  }
  return sections;
}

const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
