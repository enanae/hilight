import type { JSX } from 'preact';
import { hasFamilies } from '../../../families/families';
import { wordKeyOf } from '../../../text/word-key';
import type { Book } from '../../../types';
import { writtenWord, type WordGroup } from '../../../vocab/groups';
import type { FrameBack } from '../frame/FrameParts';
import { FamilyTree } from './FamilyTree';
import type { useWordPageStack } from './use-word-page-stack';
import type { WordPageData } from './use-word-page';
import { WordSheet } from './WordSheet';
import { WaitWords } from '../WaitWords';

interface Props {
  group: WordGroup;
  lang: string;
  book: Book | null;
  splitting: number;
  page: WordPageData;
  pages: ReturnType<typeof useWordPageStack>;
  /** The step back drawn on the page, where the frame has no last row for it. */
  back: FrameBack | null;
}

/** The page of the word shown last, with its family and history leading on to other words' pages. */
export function WordPage({ group, lang, book, splitting, page, pages, back }: Props): JSX.Element {
  return (
    <WordSheet
      key={pages.entries.length > 1 ? group.key : 'word'}
      group={group}
      language={lang}
      book={page.wordBook}
      findingBook={page.findingBook}
      splitting={splitting}
      chapterOf={page.wordChapterOf}
      onReadThere={page.readThere}
      family={
        // A language without family data has no Family tab at all (story Q7). A language with it has the tab from
        // the start, while its file still loads, so the tabs do not move under a finger on its way to Forms.
        hasFamilies(lang) && page.families !== null ? (definition) => !page.families ? <p class="vt-word-empty"><WaitWords>Looking up…</WaitWords></p> : (
          <FamilyTree
            definition={definition}
            data={page.families}
            word={writtenWord(group)}
            language={lang}
            book={book}
            splitting={splitting}
            position={page.position}
            bookWords={page.bookWords}
            placesOf={page.placesOf}
            isRead={page.isRead}
            chapterOf={page.chapterOf}
            groupOf={(word) => page.groupOf(wordKeyOf(word, lang))}
            onOpenEntry={(word, definition) => pages.openLinked(wordKeyOf(word, lang), 'family', definition)}
          />
        ) : null
      }
      back={back}
      onOpenWord={(word, definition) => pages.openLinked(word, 'history', definition)}
      shownDefinition={pages.shownDefinition}
      startTab={pages.startTab}
    />
  );
}
