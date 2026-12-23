/** Who marked the words (story KW12): the reader, or the app in one of its ways. */
import type { IconName } from '../Icon';
import { vocabulary } from '../../../vocab/vocabulary';
import type { PickOneOption } from '../PickOne';
import type { MarkedHow } from '../../../vocab/marked-by';

// ─── Who marked the words (story KW12) ────────────────────────────────

export type MarkedFilter = 'you' | MarkedHow;

export const MARKED_HOW: readonly MarkedHow[] = ['read-past', 'rest-of-chapter', 'copy'];

export const MARKED_FILTERS: readonly PickOneOption<MarkedFilter>[] = [
  { value: 'you', label: 'By you' },
  { value: 'read-past', label: 'By turning the page', title: 'Marked when you turned the page' },
  { value: 'rest-of-chapter', label: 'Rest of chapter', title: 'Marked with the rest of a chapter' },
  { value: 'copy', label: 'Backup', title: 'Came from a backup' },
];

/** The ⋯ menu's rows that show only the words marked one way. */
export const MARKED_MENU: Record<MarkedFilter, string> = {
  you: 'Only words you marked',
  'read-past': 'Only words marked when you turned the page',
  'rest-of-chapter': 'Only words marked with the rest of a chapter',
  copy: 'Only words from a backup',
};

export const MARKED_ICON: Record<MarkedFilter, IconName> = { you: 'check', 'read-past': 'open-book', 'rest-of-chapter': 'mark-known', copy: 'copies' };

export const MARKED_SAID: Record<MarkedFilter, string> = {
  you: 'you marked',
  'read-past': 'marked when you turned the page',
  'rest-of-chapter': 'marked with the rest of a chapter',
  copy: 'that came from a backup',
};

export function markedAs(marked: Record<MarkedHow, Set<string>>, filter: MarkedFilter, lang: string, word: string): boolean {
  if (filter !== 'you') return marked[filter].has(word);
  return vocabulary.level(lang, word) !== 0 && !MARKED_HOW.some((how) => marked[how].has(word));
}
