import { blockOf, NOT_TEXT, textRuns } from '../text/blocks';

/** The text of the page from a word on, at most `max` characters, as the reader sees it, with a space between paragraphs. */
export function pageTextFrom(first: HTMLElement, max: number): string {
  const section = first.closest('.book-content') ?? blockOf(first);
  const runs = textRuns(section, NOT_TEXT, { from: first, enough: max });
  return runs.map((run) => run.text).join(' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
