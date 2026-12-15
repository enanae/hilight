/**
 * Which Contents entries are the book's chapters: the one answer that every place counting or naming chapters uses
 * (the bottom bar's "Chapter 3 of 17", the chapter bars on a word's page in Vocabulary, the days in Recent).
 *
 * Many books put their chapters one level down in Contents: under the book's own title ("Harry Potter y la Piedra
 * Filosofal" holding its 17 chapters, beside "Cubierta" and the credits), or under parts ("Part One", "Part Two").
 * Counting the top level there gives "2 chapters" for a book whose Contents lists 17. So the chapters are found by
 * going down: while the entries that hold other entries hold most of the story, the chapters are the entries inside
 * them, and the entries beside them (a cover, credits) are not chapters.
 */
import { entryBounds } from './contents';
import type { StoryChars } from './contents';
import type { TocItem } from '../types';

interface Node {
  key: string;
  item: TocItem;
}

interface Span {
  start: number;
  end: number;
  section: number | null;
}

/**
 * The keys of the story's chapters, in reading order, keyed as TocPanel keys entries ("1/0" is the first entry under
 * the second). `lengths` are the characters of text in each spine section; `story` is where the story starts and ends.
 */
export function bookChapters(toc: readonly TocItem[], lengths: readonly number[], story: StoryChars): string[] {
  const placed = new Map(entryBounds(toc, lengths).map((entry) => [entry.key, entry]));
  const spans = new Map<string, Span | null>();
  const spanOf = (node: Node): Span | null => {
    if (spans.has(node.key)) return spans.get(node.key)!;
    const own = placed.get(node.key);
    let span: Span | null = own ? { start: own.start, end: own.end, section: own.section } : null;
    if (!span) {
      // An entry with no place of its own (a heading for its parts) covers the entries inside it.
      const inside = childrenOf(node).map(spanOf).filter((s): s is Span => s !== null);
      if (inside.length > 0) span = { start: Math.min(...inside.map((s) => s.start)), end: Math.max(...inside.map((s) => s.end)), section: null };
    }
    spans.set(node.key, span);
    return span;
  };
  const storyText = (node: Node): number => {
    const span = spanOf(node);
    return span ? Math.max(0, Math.min(span.end, story.end) - Math.max(span.start, story.start)) : 0;
  };
  const inStory = (nodes: Node[]) => nodes.filter((node) => storyText(node) > 0);
  // An entry holds chapters when the entries inside it begin in different files: sections inside one file (a
  // chapter's notes, its numbered parts) are parts of a chapter, not chapters.
  const holdsChapters = (node: Node): boolean => {
    const files = new Set(inStory(childrenOf(node)).map((child) => spanOf(child)?.section ?? child.key));
    return files.size > 1;
  };

  let level = inStory(toc.map((item, i) => ({ key: String(i), item })));
  const whole = Math.max(1, story.end - story.start);
  for (;;) {
    const holders = level.filter(holdsChapters);
    const held = holders.reduce((sum, node) => sum + storyText(node), 0);
    if (holders.length === 0 || held * 2 < whole) break;
    level = holders.flatMap((node) => inStory(childrenOf(node)));
  }
  return level.map((node) => node.key);
}

function childrenOf(node: Node): Node[] {
  return node.item.children.map((item, i) => ({ key: `${node.key}/${i}`, item }));
}

/** The entry a key names, see bookChapters. */
export function entryAtKey(toc: readonly TocItem[], key: string): TocItem | undefined {
  let items = toc;
  let found: TocItem | undefined;
  for (const part of key.split('/')) {
    found = items[Number(part)];
    if (!found) return undefined;
    items = found.children;
  }
  return found;
}

/** The chapter a Contents entry is in: the chapter's key when the entry is that chapter or inside it, else null. */
export function chapterKeyOf(chapters: readonly string[], key: string | null): string | null {
  if (key === null) return null;
  return chapters.find((chapter) => key === chapter || key.startsWith(`${chapter}/`)) ?? null;
}

/** Text lengths that count each section as one, for when a book's sections are not measured yet. */
export function unmeasured(toc: readonly TocItem[]): { lengths: number[]; story: StoryChars } {
  let last = 0;
  const visit = (items: readonly TocItem[]) =>
    items.forEach((item) => {
      if (item.location) last = Math.max(last, item.location.sectionIndex);
      visit(item.children);
    });
  visit(toc);
  const lengths = Array.from({ length: last + 1 }, () => 1);
  return { lengths, story: { start: 0, end: lengths.length } };
}
