/**
 * Chapters inside one spine section. Some books keep several chapters in one
 * file, told apart only by the fragments of their contents entries. The
 * section is divided at those entries' elements into parts; "Mark known",
 * the word-by-word mode and the word counts work on one part.
 */
import type { TocItem } from '../types';

export interface Part {
  /** The contents entry's label, or null when no entry names the part. */
  label: string | null;
  /** Index into the section's word spans of the part's first word; parts with no words have from === to. */
  from: number;
  to: number;
  /** The element the part starts at (its contents entry's), or null for a part that starts at the section's top. */
  start: Element | null;
  /** Its contents entry's fragment (null for the section's top), or undefined when no entry names the part. */
  fragment?: string | null;
}

/** The contents entries that point into a section, in reading order: their labels and fragments (null for the top). */
export function entriesIn(toc: TocItem[], sectionIndex: number): { label: string; fragment: string | null }[] {
  return toc.flatMap((item) => [
    ...(item.location?.sectionIndex === sectionIndex ? [{ label: item.label, fragment: item.location.fragment }] : []),
    ...entriesIn(item.children, sectionIndex),
  ]);
}

/**
 * The parts of a rendered section, in document order, as ranges of `spans`
 * (its word spans, in document order). Each entry marks where its part
 * starts: the section's top, or the element with the entry's id (an entry
 * whose element is missing is ignored). Entries at the same place make one
 * part, named by the last of them (the most specific, as in the contents
 * panel). Words before the first marked element belong to the first part.
 * With fewer than two places the whole section is one part.
 */
export function sectionParts(
  content: ParentNode,
  spans: HTMLElement[],
  entries: { label: string; fragment: string | null }[],
): Part[] {
  const places = new Map<Element | null, { label: string; fragment: string | null }>();
  for (const entry of entries) {
    const element = entry.fragment === null ? null : findId(content, entry.fragment);
    if (entry.fragment !== null && !element) continue;
    places.set(element, entry);
  }
  const marks = [...places].sort(([a], [b]) => (a === b ? 0 : a === null ? -1 : b === null ? 1 : documentOrder(a, b)));
  if (marks.length < 2) return [{ label: marks[0]?.[1].label ?? null, from: 0, to: spans.length, start: null, ...(marks[0] && { fragment: marks[0][1].fragment }) }];

  const parts: Part[] = [];
  let from = 0;
  marks.forEach(([start, { label, fragment }], i) => {
    const next = marks[i + 1]?.[0];
    let to = from;
    // A word belongs to this part until the next part's element comes before it or holds it.
    while (to < spans.length && !(next && startsAtOrBefore(next, spans[to]!))) to++;
    parts.push({ label, from, to, start, fragment });
    from = to;
  });
  return parts;
}

/** The index of the part that holds the span at `spanIndex`; 0 when it is in none. */
export function partAt(parts: Part[], spanIndex: number): number {
  const index = parts.findIndex((part) => spanIndex >= part.from && spanIndex < part.to);
  return index < 0 ? 0 : index;
}

function findId(content: ParentNode, id: string): Element | null {
  for (const element of content.querySelectorAll('[id]')) if (element.id === id) return element;
  return null;
}

function documentOrder(a: Element, b: Element): number {
  return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}

/** Whether `mark` starts before `node` or holds it. */
function startsAtOrBefore(mark: Element, node: Node): boolean {
  return mark === node || (mark.compareDocumentPosition(node) & (Node.DOCUMENT_POSITION_FOLLOWING | Node.DOCUMENT_POSITION_CONTAINED_BY)) !== 0;
}

/** The first end of a part (its row under the part's text) after `from` in the section, or undefined when none follows. */
export function partEndAfter(content: ParentNode, from: Node): HTMLElement | undefined {
  return [...content.querySelectorAll<HTMLElement>('.hl-part-end-row:not(.hl-lead-row)')].find((box) => from.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING);
}
