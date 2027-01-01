/**
 * The sentences of a book that a word or a phrase is in, on the Context tab of both pages: one list under its chapters'
 * headings, with one near the reader's place open and in view at first. A tap opens or closes a sentence,
 * and several can be open at once to compare them.
 */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Book } from '../../../types';
import { reader } from '../../book-reader';
import { chapterText, titleWithoutNumber, type ChapterName, type ChapterNamer } from '../../chapter-names';
import { onePage } from '../../contents';
import { formatCount } from '../../format';
import { usePressDrawn } from '../../use-press-drawn';
import { ContextSentence } from './ContextSentence';

/** What the list needs to know of a sentence. */
export interface ListedSentence {
  sectionIndex: number;
  sentence: string;
  /** Where it is in the book's text, 0 (the start) to 1 (the end). */
  at: number;
  /** An entry of the book's glossary or index, not a sentence of running text. */
  inList?: true;
}

/**
 * Which sentences are open, counted afresh for each `listKey` (worked out while rendering, so that a list arriving
 * later starts with its own first sentence open, see openAtFirst). `closed`: start with none open.
 */
export function useOpenSentences(listKey: string, shown: readonly ListedSentence[], book: Book | null, closed = false) {
  const [opened, setOpened] = useState<{ listKey: string; open: ReadonlySet<number>; inView: number | null }>({ listKey: '', open: new Set(), inView: null });
  const first = useMemo(() => openAtFirst(shown, book), [shown, book]);
  const { open, inView } = opened.listKey === listKey ? opened : { open: new Set(shown.length > 0 && !closed ? [first] : []), inView: closed ? null : first };
  const toggle = (index: number) => {
    const next = new Set(open);
    if (!next.delete(index)) next.add(index);
    setOpened({ listKey, open: next, inView: null });
  };
  const bringIntoView = (index: number) => setOpened({ listKey, open: new Set([...open, index]), inView: index });
  return { open, inView, toggle, bringIntoView };
}

/**
 * The sentence open at first: the nearest to the reader's place in the open book, when this is that book, but not one on
 * the page being read, where Open in book seemed to go nowhere (Ane, 30 Dec 2026: "it takes me back to where i was
 * reading"); else the first. A sentence of the story comes before an entry of the book's glossary or index (R22, Ruth:
 * reading the glossary opened every word on it).
 */
export function openAtFirst(shown: readonly ListedSentence[], book: Book | null): number {
  const story = storyFirst(shown);
  // (Tests may stand in a reader without these.)
  const place = book && reader.book?.peek() === book ? (reader.progress?.peek() ?? null) : null;
  if (place === null) return Math.max(0, shown.indexOf(story[0]!));
  const away = ({ at }: ListedSentence) => Math.abs(at - place);
  const page = onePage(reader.sectionLengths?.peek() ?? null);
  const elsewhere = story.filter((sentence) => away(sentence) >= page);
  const nearest = (elsewhere.length > 0 ? elsewhere : story).reduce<ListedSentence | null>((best, sentence) => (best && away(best) <= away(sentence) ? best : sentence), null);
  return nearest ? shown.indexOf(nearest) : 0;
}

/** The sentences of running text; all of them when every one is an entry of a list (a word met only in the glossary). */
export function storyFirst<S extends ListedSentence>(sentences: readonly S[]): readonly S[] {
  const story = sentences.filter((sentence) => !sentence.inList);
  return story.length > 0 ? story : sentences;
}

/** How many sentences are listed at first, and how many more each press of "Show more" adds. */
const SENTENCES_AT_ONCE = 40;
/** How many of them are drawn in the press's own frame: more than a screen holds. The others follow in the next. */
const SENTENCES_FIRST = 12;

/** The sentences under their chapters' headings, in the book's order (see ContextTab). */
export function SentenceList<S extends ListedSentence>(props: {
  shown: readonly S[];
  open: ReadonlySet<number>;
  /** The sentence to bring into view: the one opened by the list itself or by a chapter bar, not by a tap. */
  inView: number | null;
  language: string;
  /** The sentence as it is shown, the word or the phrase marked in it. */
  marked(sentence: S): ComponentChildren;
  chapterOf: ChapterNamer | null;
  rowClass?: string;
  onToggle(index: number): void;
  onReadThere(sentence: S): void;
}): JSX.Element {
  const { shown, language, inView } = props;
  const [limit, setLimit] = useState(SENTENCES_AT_ONCE);
  // A sentence far down a long list is listed, with those before it, when it is the one to show. They stay listed once
  // the reader opens another: the list went back to its first sentences, and the one tapped was gone (30 Dec 2026).
  const listed = Math.max(limit, inView === null ? 0 : Math.ceil((inView + 1) / SENTENCES_AT_ONCE) * SENTENCES_AT_ONCE);
  if (listed > limit) setLimit(listed);
  const drawn = usePressDrawn() || (inView ?? 0) >= SENTENCES_FIRST ? listed : Math.min(listed, SENTENCES_FIRST);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (inView === null) return;
    const row = list.current?.querySelector<HTMLElement>(`[data-index="${inView}"]`);
    const page = row?.closest<HTMLElement>('.vt-word-page');
    if (!row || !page) return;
    // The first sentence leaves the page at its top; another comes in under the sticky chapter heading.
    if (inView === 0) return void (page.scrollTop = 0);
    const heading = row.closest('.vt-chapter-group')?.querySelector<HTMLElement>('.vt-chapter-head');
    page.scrollTop += row.getBoundingClientRect().top - page.getBoundingClientRect().top - (heading?.offsetHeight ?? 0);
  }, [inView]);
  const groups = chapterGroups(shown.slice(0, drawn), props.chapterOf);
  return (
    <div ref={list} class="vt-sentences">
      {groups.map(({ chapter, first, rows }) => (
        <section key={first} class="vt-chapter-group" aria-label={chapter ? chapterText(chapter) : undefined}>
          {chapter && (
            <h4 class="vt-chapter-head">
              <ChapterHeadName chapter={chapter} />
              <span class="vt-chapter-count">
                {' · '}
                {formatCount(countIn(shown, chapter, props.chapterOf))} {countIn(shown, chapter, props.chapterOf) === 1 ? 'sentence' : 'sentences'}
              </span>
            </h4>
          )}
          <ul class="vt-sentence-list">
            {rows.map((sentence, i) => {
              const index = first + i;
              return (
                <ContextSentence
                  key={index}
                  index={index}
                  sentence={sentence.sentence}
                  open={props.open.has(index)}
                  language={language}
                  onToggle={() => props.onToggle(index)}
                  onReadThere={() => props.onReadThere(sentence)}
                  {...(props.rowClass && { class: props.rowClass })}
                >
                  {props.marked(sentence)}
                </ContextSentence>
              );
            })}
          </ul>
        </section>
      ))}
      {shown.length > listed && drawn === listed && (
        <button type="button" class="btn btn-secondary vt-sentences-more" onClick={() => setLimit(listed + SENTENCES_AT_ONCE)}>
          Show more ({formatCount(shown.length - listed)} left)
        </button>
      )}
    </div>
  );
}

/** Runs of sentences in the same chapter, each with the index of its first sentence. */
function chapterGroups<S extends ListedSentence>(
  rows: readonly S[],
  chapterOf: ChapterNamer | null,
): { chapter: ChapterName | null; first: number; rows: S[] }[] {
  const groups: { chapter: ChapterName | null; first: number; rows: S[] }[] = [];
  rows.forEach((sentence, index) => {
    const chapter = chapterOf?.(sentence.sectionIndex) ?? null;
    const last = groups[groups.length - 1];
    if (last && last.chapter === chapter) last.rows.push(sentence);
    else groups.push({ chapter, first: index, rows: [sentence] });
  });
  return groups;
}

function countIn(shown: readonly ListedSentence[], chapter: ChapterName, chapterOf: ChapterNamer | null): number {
  return shown.filter((o) => chapterOf?.(o.sectionIndex) === chapter).length;
}

/**
 * "Chapter 1 · الفصل الأول": the book's name for the chapter set apart, so that in a right-to-left book the count
 * after it stays after it ("· 9 sentences") instead of joining the Arabic run.
 */
export function ChapterHeadName({ chapter }: { chapter: ChapterName }): JSX.Element {
  const title = titleWithoutNumber(chapter);
  if (chapter.number === null) return <bdi>{title}</bdi>;
  return (
    <>
      Chapter {chapter.number}
      {title !== '' && (
        <>
          {' · '}
          <bdi>{title}</bdi>
        </>
      )}
    </>
  );
}
