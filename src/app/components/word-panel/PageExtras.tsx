/**
 * What the Vocabulary word page that grew from the low word panel adds to the word panel's tabs (word panel story WP7):
 * every sentence of the open book with the word, under the sentence on screen; the word's family tree; and its history.
 * The parts are Vocabulary's own (WordSheet's ContextTab, FamilyTree, WordHistory), so the word looks the same whether
 * it was opened from the book or from the list.
 */
import type { JSX } from 'preact';
import { useMemo } from 'preact/hooks';
import { hasFamilies, type FamilyData } from '../../../families/families';
import type { WordGroup } from '../../../vocab/groups';
import type { Occurrence } from '../../../vocab/occurrences';
import { vocabulary } from '../../../vocab/vocabulary';
import { wordKeyOf } from '../../../text/word-key';
import { reader } from '../../actions';
import { chapterNamer } from '../../chapter-names';
import { measuredChapters } from '../../chapter-place';
import { closePopup } from '../../../phrases/selection';
import { definition, openVocabularyAt, wordSplitting } from '../../state';
import { openStory } from '../../story-range';
import { FamilyTree, useFamilies } from '../vocab/FamilyTree';
import { useOccurrences } from '../vocab/use-occurrences';
import { useWordHistory, WordHistory, type ShownHistory } from '../vocab/WordHistory';
import { ContextTab } from '../vocab/WordSheet';

export interface PageExtras {
  families: FamilyData | null;
  history: ShownHistory | null;
}

/**
 * The family data and history of the word whose page is open; nothing is asked for while `word` is null (the low
 * word panel, or a card on a computer).
 */
export function usePageExtras(language: string, word: string | null, partOfSpeech: string | null, lemma: string | null = null): PageExtras {
  const families = useFamilies(word !== null && hasFamilies(language) ? language : '');
  const history = useWordHistory(language, word, partOfSpeech, lemma);
  return { families: word !== null && hasFamilies(language) ? families : null, history };
}

/** The word as Vocabulary groups it: its own key and level. */
function groupOf(language: string, word: string): WordGroup {
  return { key: word, words: [{ word, level: vocabulary.level(language, word) }] };
}

/** "Open in book" from a sentence: the panel closes and the book goes there, keeping the place left (as Vocabulary's does). */
function readThere(occurrence: Occurrence, chapterTitle: string | null): void {
  closePopup();
  void import('../../back-to-place').then(({ goKeepingPlace }) =>
    goKeepingPlace(() => reader.revealWord({ sectionIndex: occurrence.sectionIndex, word: occurrence.word, nth: occurrence.nth }), chapterTitle),
  );
}

/** Every sentence of the open book with the word, none open at first: the sentence on screen is shown above them. */
export function PageSentences({ word, language }: { word: string; language: string }): JSX.Element {
  const book = reader.book.value;
  const lengths = reader.sectionLengths.value;
  const story = openStory.value;
  const group = useMemo(() => groupOf(language, word), [language, word]);
  const found = useOccurrences(book, language, wordSplitting.value.count, group);
  const chapterOf = useMemo(() => (book ? chapterNamer(book.toc, measuredChapters(book.toc, lengths, story)) : null), [book, lengths, story]);
  return (
    <section class="word-page-sentences" aria-label="Every sentence with this word">
      <ContextTab
        group={group}
        language={language}
        book={book}
        occurrences={found?.occurrences ?? null}
        onlyForm={null}
        onShowAll={() => {}}
        chapterOf={chapterOf}
        onReadThere={(occurrence) => readThere(occurrence, chapterOf?.(occurrence.sectionIndex)?.title ?? null)}
        closed
      />
    </section>
  );
}

/** The Family tab: Vocabulary's tree; a relative opens its own Vocabulary word page. */
export function PageFamily({ data, word, language }: { data: FamilyData; word: string; language: string }): JSX.Element {
  const isMet = (other: string) => vocabulary.level(language, wordKeyOf(other, language)) !== 0;
  return (
    <FamilyTree
      data={data}
      word={word}
      language={language}
      book={reader.book.value}
      splitting={wordSplitting.value.count}
      position={reader.book.value ? reader.position() : null}
      isMet={isMet}
      groupOf={(other) => groupOf(language, wordKeyOf(other, language))}
      onOpenEntry={(other) => openInVocabulary(wordKeyOf(other, language), 'family')}
    />
  );
}

/** The History tab: Vocabulary's drawing; a part of the word opens its own Vocabulary word page. */
export function PageHistory({ history, language }: { history: ShownHistory; word: string; language: string }): JSX.Element {
  return <WordHistory history={history} language={language} word={history.of} onOpenWord={(part) => openInVocabulary(part, 'history')} />;
}

function openInVocabulary(word: string, tab: 'family' | 'history'): void {
  // The word being studied in the panel: the linked word's page goes back to it, on the same tab, and from there to the book.
  const studied = definition.peek()?.word;
  closePopup();
  openVocabularyAt(word, true, studied && studied !== word ? { word: studied, tab } : undefined);
}
