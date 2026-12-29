/**
 * The word pressed in the ring (FamilyRing.tsx): its definition, the last sentence with it on the pages read, its other
 * parts, its chapter, and the button to its own page. It lies over the parts of the reader's word, whose place it takes
 * for as long as it is open, so that no circle and no button is covered or moves.
 */
import type { JSX } from 'preact';
import type { Family, FamilyData, Relative } from '../../../families/families';
import type { FirstPlace } from '../../../families/family-places';
import { otherParts } from '../../../families/word-parts';
import { bookText } from '../../../text/script';
import type { Book } from '../../../types';
import type { WordGroup } from '../../../vocab/groups';
import type { BookOccurrences, Occurrence } from '../../../vocab/occurrences';
import { standsFor } from '../../../vocab/stands-for';
import { chapterText, type ChapterNamer } from '../../chapter-names';
import { useEscapeCloses } from '../../escape';
import type { IsRead } from '../../pages-read';
import { showsHanja } from '../../state';
import { Icon } from '../Icon';
import { hasLevel } from './has-level';
import { LookedUpGloss, MarkedWord } from './FamilyRing';
import { SentenceText } from './SentenceText';
import { useOccurrences } from './use-occurrences';

interface Props {
  relative: Relative;
  family: Family;
  data: FamilyData;
  language: string;
  /** The open book, or null. */
  book: Book | null;
  splitting: number;
  isRead: IsRead | null;
  /** Where the book first has the word, or undefined. */
  place: FirstPlace | undefined;
  /** The word with its forms, for its sentences. */
  group: WordGroup;
  chapterOf: ChapterNamer | null;
  onOpenPage: () => void;
  onClose: () => void;
}

export function FamilyCard({ relative, family, data, language, book, splitting, isRead, place, group, chapterOf, onOpenPage, onClose }: Props): JSX.Element {
  useEscapeCloses(true, onClose);
  const found = useOccurrences(place?.isRead ? book : null, language, splitting, group);
  const met = found && isRead ? lastRead(found, isRead) : null;
  const members = new Set(group.words.map(({ word }) => word));
  const parts = otherParts(family, data, relative.word, showsHanja.value === true, language, (word) => hasLevel(language, word));
  return (
    <div class="vb-family-card" role="status">
      <p class="vb-family-card-word">
        <span class="book-lang" {...bookText(language)}>
          <MarkedWord relative={relative} family={family} language={language} />
        </span>
        {relative.g ? <span lang="en">{relative.g}</span> : <LookedUpGloss language={language} word={relative.word} />}
      </p>
      {met && (
        <p class="vb-family-card-sentence book-lang" {...bookText(language)}>
          <SentenceText text={met.sentence} language={language} matches={(key) => members.has(key) || standsFor(key, group.key, language)} />
        </p>
      )}
      <p class="vb-family-card-where" lang="en">
        {parts.map((part) => (
          <span key={part.text}>
            <span class="book-lang" lang={language}>
              {part.text}
            </span>{' '}
            {part.under}
          </span>
        ))}
        {book && <span class="vb-family-card-place">{placeText(place && met ? { ...place, section: met.sectionIndex } : place, chapterOf)}</span>}
      </p>
      <button type="button" class="vb-family-card-close" aria-label="Close" onClick={onClose}>
        <Icon name="close" size={20} />
      </button>
      <button type="button" class="btn btn-secondary btn-small vb-family-card-open" onClick={onOpenPage}>
        Open page
      </button>
    </div>
  );
}

function placeText(place: FirstPlace | undefined, chapterOf: ChapterNamer | null): string {
  if (!place) return 'This word is not in this book.';
  if (!place.isRead) return 'This word is in a part of the book you have not read yet.';
  const chapter = chapterOf?.(place.section);
  return !chapter ? '' : chapter.number === null ? chapterText(chapter) : `Chapter ${chapter.number}`;
}

/** The last of a word's sentences that is on a page read. */
function lastRead({ occurrences, sectionStarts }: BookOccurrences, isRead: IsRead): Occurrence | null {
  const shareOf = ({ sectionIndex, at }: Occurrence) => {
    const [start = 0, end = 1] = sectionStarts.slice(sectionIndex, sectionIndex + 2);
    return end > start ? (at - start) / (end - start) : 0;
  };
  return occurrences.filter((occurrence) => isRead(occurrence.sectionIndex, shareOf(occurrence))).at(-1) ?? null;
}
