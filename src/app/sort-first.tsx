/**
 * Sort first (stories SF4 and SF5): readers who already know many words are asked to Sort before reading. Before the
 * book shows, once per language, the setup page "Before you start" (SF4, SP5); the title page of a book opened for the
 * first time (SP5); at every chapter end, "Sort them now" beside "Mark them Known" on the Mark the rest card
 * (chapter-end.tsx; Ane, 10 Dec, in place of SF5's "Sort the most used first" in the first book of a language).
 */
import { signal } from '@preact/signals';
import type { JSX } from 'preact';
import { render } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { readStored, writeStored } from '../storage';
import { reader } from './book-reader';
import { beforeRoundTake, readingStarted, sortBeforeReading } from './sort';
import { appLanguage, languageName, levels, modal, showsHanja, wordSplitting } from './state';
import { savedWordCount } from '../vocab/word-count';
import { formatCount } from './format';
import { writtenWithoutSpaces } from '../text/script';
import { gestureScheme, keepTapChoice, setTapMarks, tapChoiceStored, tapGivesMeaning } from './gesture-scheme';
import { openOnShelf, shelf } from './shelf';
import { Modal } from './components/Modal';
import { PickOne } from './components/PickOne';
import { Icon } from './components/Icon';
import { ReasonLine } from './components/ReasonLine';
import { beginnerSlipDone, noteNewTo } from './beginner-slip';
import { hasTouch } from './input-modality';
import { titleOf } from './book-titles';
import type { Book } from '../types';
import { primaryLanguage } from '../text/word-key';

/** Under this many words with a level in a language, a book opening offers to sort first (SF4). */
export const OFFER_BELOW = 100;
/** Under this many words with a level, a reader new to the language is not offered to mark a chapter's words Known (R18 Q4). */
export const CHAPTER_OFFER_BELOW = 300;

/**
 * Whether the reader has fewer than `below` words in a loaded language, counted as every screen counts them
 * (savedWordCount, rule 8): the one test OFFER_BELOW and CHAPTER_OFFER_BELOW are compared with.
 */
export function fewWordsIn(lang: string, below: number): boolean {
  return savedWordCount(lang, levels.peek()).total < below;
}

/** The languages the block before page one was shown in: it never comes back there. */
export const SORT_FIRST_KEY = 'hilight-sort-first-shown';

export function shownIn(): string[] {
  try {
    const value: unknown = JSON.parse(readStored(SORT_FIRST_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function markShown(lang: string): void {
  mergeShown([lang]);
}

/** Add languages to those the block was shown in (a restored backup's too: it does not come back there). */
export function mergeShown(langs: readonly string[]): void {
  const shown = shownIn();
  const more = langs.filter((lang, i) => !shown.includes(lang) && langs.indexOf(lang) === i);
  if (more.length > 0) writeStored(SORT_FIRST_KEY, JSON.stringify([...shown, ...more]));
}

/** 'off' leaves the title page out: the browser tests written before it (7 Dec 2026) start with it so. */
export const TITLE_PAGE_KEY = 'hilight-title-page';

/** The setup page or the title page is up: the first-open tip waits for the next page (SF4). */
export const sortFirstOffered = signal(false);

/** The setup page's question, while it is asked: its language, whether it asks what a tap does, and its answer. */
export interface BeforeYouStart {
  lang: string;
  asksTap: boolean;
  /** A Korean book, and the reader has not said whether they read hanja (word parts round, WP2). */
  asksHanja: boolean;
  answer(knowsSome: boolean | null): void;
}
export const beforeYouStart = signal<BeforeYouStart | null>(null);
/** How many words "I know some" sorts first in the open book (beforeRoundTake); null until counted. */
const beforeRoundWords = signal<number | null>(null);

/**
 * The pages before reading (story SP5). Readers with few words in a language are asked, once per language, on the
 * setup page "Before you start", before the book shows (SF4): how much of the language they know, and in their first
 * book ever on a touch screen what a tap on a word does (QM1). "I know some" opens Sort first; else the book opens on
 * its title page, drawn for every book opened for the first time, with "Start reading" at the bottom.
 */
export async function offerSortFirst(lang: string, firstOpen = false): Promise<void> {
  const asks = !shownIn().includes(lang) && fewWordsIn(lang, OFFER_BELOW);
  // A reader who read Korean before the hanja question existed saw every word's hanja: they keep seeing them until they
  // say otherwise in Settings, instead of losing them without a word (word parts walkthrough, root cause 3).
  if (!asks && primaryLanguage(lang) === 'ko' && showsHanja.peek() === null) showsHanja.value = true;
  if (!asks && !firstOpen) return;
  const book = reader.book.peek();
  await reader.whenMarked();
  if (reader.book.peek() !== book) return;
  if (asks && !shownIn().includes(lang)) {
    sortFirstOffered.value = true;
    const knowsSome = await askBeforeYouStart(lang);
    if (reader.book.peek() !== book) return;
    if (knowsSome) {
      sortFirstOffered.value = false;
      sortBeforeReading();
      return;
    }
  }
  if (firstOpen && book && readStored(TITLE_PAGE_KEY) !== 'off') showTitlePage(book);
  else sortFirstOffered.value = false;
}

/**
 * A book reopened at a reload while its setup page was still unanswered (the reader reloaded on "Before you start"):
 * the setup page comes back, and then the title page, as at the first opening. Otherwise the reload skipped both and
 * dropped a brand-new reader into the text.
 */
export function offerSetupAgain(lang: string): Promise<void> {
  const unanswered = !shownIn().includes(lang) && fewWordsIn(lang, OFFER_BELOW);
  return unanswered ? offerSortFirst(lang, true) : Promise.resolve();
}

/** Whether the shelf holds a book in another language than `lang`, besides the one being opened (kept, maybe, before its language was found). */
function bookInAnotherLanguage(lang: string): boolean {
  const open = reader.book.peek();
  const isOpen = (b: { id: string; title: string; author: string }) => b.id === openOnShelf.peek()?.id || (open !== null && b.title === open.title && b.author === open.author);
  return shelf.peek().some((b) => !isOpen(b) && b.language !== '' && primary(b.language) !== primary(lang));
}

/** A language's code as the app knows it, without its region ("pt-BR", "nb"): to tell one language from another. */
function primary(code: string): string {
  const own = primaryLanguage(code);
  return appLanguage(own) ?? own;
}

/** Open the setup page and wait for its answer: true for "I know some", false for "New to …" or closed without one. */
function askBeforeYouStart(lang: string): Promise<boolean> {
  // In the reader's first book ever, the page also asks what a tap does (QM1); shown, it has been asked.
  // On a device with no touch screen a tap does nothing: the row is left out (QM7, R18).
  // The first book ever is the first with no book in another language on the shelf: a reader whose earlier languages
  // never needed this page (100 words or more in them) was asked again for a third language, though the answer is for
  // all books (R23 nina-6).
  const asksTap = shownIn().length === 0 && !tapChoiceStored() && hasTouch() && !bookInAnotherLanguage(lang);
  if (asksTap) keepTapChoice();
  const asksHanja = primaryLanguage(lang) === 'ko' && showsHanja.peek() === null;
  // The button names the round Sort will start with, which can be fewer than 20 in a book with few unknown words.
  beforeRoundWords.value = null;
  void beforeRoundTake()
    .then((n) => void (beforeRoundWords.value = n))
    .catch(() => undefined);
  return new Promise((resolve) => {
    beforeYouStart.value = {
      lang,
      asksTap,
      asksHanja,
      answer(knowsSome) {
        beforeYouStart.value = null;
        if (modal.peek() === 'before') modal.value = null;
        // Closed without an answer to the hanja question: taken as no, so that it is not taken as a returning reader's yes.
        if (asksHanja && showsHanja.peek() === null) showsHanja.value = false;
        markShown(lang);
        // Either way the slip saying that so many underlined words is normal is not needed (study D2-B, R18).
        beginnerSlipDone(lang);
        if (knowsSome === false) noteNewTo(lang);
        resolve(knowsSome === true);
      },
    };
    modal.value = 'before';
  });
}

/** "Sort 20 common words", "Sort 1 common word", or, before the words are counted or with none left, no number. */
function sortRoundLabel(n: number | null): string {
  if (!n) return 'Sort the most common words';
  return n === 1 ? 'Sort 1 common word' : `Sort ${n} common words`;
}

/** A few words from the book's first lines on screen, not a chapter's heading, for the sample under each answer. */
function sampleWords(): string[] {
  // Optional: a test's reader may have no page to read words from.
  const words = (reader.wordsOnScreen?.() ?? []).filter((word) => !word.span.closest('h1, h2, h3, h4, h5, h6'));
  // Three words in a row from the paragraph on screen with the most words: running text, not a credit line, and not
  // words of different lines glued together (red team 21 Dec, S-2: "第級我", and the Thai publisher's name).
  const byBlock = new Map<Element | null, HTMLElement[]>();
  for (const { span } of words) {
    const block = span.closest('p, li, blockquote, div');
    byBlock.set(block, [...(byBlock.get(block) ?? []), span]);
  }
  const fullest = [...byBlock.values()].reduce<HTMLElement[]>((best, spans) => (spans.length > best.length ? spans : best), []);
  return fullest.slice(0, 3).map((span) => span.textContent ?? '');
}

/**
 * The setup page (SP5, drawing 02): "Before you start" over the book, never inside it. Two pick-one rows on cards, each
 * with what it does drawn or said in one line, and "Open the book". Nothing is chosen for the reader: Open the book
 * waits for an answer to the first question; Close opens the book as a new reader's would.
 */
export function BeforeYouStartPage(): JSX.Element | null {
  const asked = beforeYouStart.value;
  const [knowsSome, setKnowsSome] = useState<boolean | null>(null);
  if (!asked) return null;
  const name = languageName(asked.lang);
  const marks = !tapGivesMeaning(gestureScheme.value);
  // Read at each drawing: a word list that arrives while the page is up (Thai, Vietnamese) splits the book's words again.
  void wordSplitting.value;
  const sample = sampleWords();
  const [first, ...rest] = sample;
  const space = writtenWithoutSpaces(asked.lang) ? '' : ' ';
  const later = laterInSettings(asked);
  const words = (underlined: (i: number) => boolean) =>
    sample.map((word, i) => (
      <span key={i}>
        {i > 0 && space}
        {underlined(i) ? <span class="before-sample-unknown">{word}</span> : word}
      </span>
    ));
  return (
    <Modal
      title="Before you start"
      // How much of a language the reader knows is for that language's books only (R23 nina-6: "For all books" over the
      // Italian question read as changing the French and Norwegian books too); what a tap does says its own scope.
      subtitle={`For your ${name} books`}
      class="before-page"
      openedByApp
      onClose={() => asked.answer(null)}
      footer={
        <div class="before-band">
          {/* Why it waits, while it waits (round B, S4): new readers read a greyed "Open the book" as a label. */}
          <ReasonLine reason={knowsSome === null ? `Choose how much ${name} you know first` : null} />
          {/* The button says what comes next (finding 28): with "I know some", a round of the most common words. */}
          <button type="button" class="btn btn-primary before-open" disabled={knowsSome === null} onClick={() => asked.answer(knowsSome)}>
            {knowsSome ? (
              <>
                {sortRoundLabel(beforeRoundWords.value)}
                <Icon name="chevron-right" class="btn-arrow" />
              </>
            ) : (
              'Open the book'
            )}
          </button>
        </div>
      }
    >
      <h3 class="before-heading" id="before-knows">
        How much {name} do you know?
      </h3>
      <div class="before-card">
        <PickOne
          labelledBy="before-knows"
          value={knowsSome}
          onChange={setKnowsSome}
          options={[
            { value: false, label: `New to ${name}` },
            { value: true, label: 'I know some' },
          ]}
        />
        {first !== undefined && (
          <div class="before-samples" lang={asked.lang} aria-hidden="true">
            <span>{words(() => true)}</span>
            <span>{words((i) => i === rest.length)}</span>
          </div>
        )}
        {knowsSome === false && <p class="before-new-note">{`HiLight will not offer to mark the words in a chapter ${levels.value.at(-1)!.name} until you have saved ${formatCount(CHAPTER_OFFER_BELOW)} words.`}</p>}
      </div>
      {asked.asksTap && (
        <>
          <h3 class="before-heading" id="before-tap">
            A tap on a word, in every book
          </h3>
          <div class="before-card">
            <PickOne
              labelledBy="before-tap"
              value={marks}
              onChange={setTapMarks}
              options={[
                { value: false, label: 'Shows its definition' },
                { value: true, label: 'Marks it' },
              ]}
            />
          </div>
        </>
      )}
      {asked.asksHanja && (
        <>
          <h3 class="before-heading" id="before-hanja">
            Do you read hanja?
          </h3>
          <div class="before-card">
            <PickOne
              labelledBy="before-hanja"
              value={showsHanja.value}
              onChange={(reads) => (showsHanja.value = reads)}
              options={[
                { value: true, label: 'Yes, I read them' },
                { value: false, label: 'No' },
              ]}
            />
            {/* What the answer changes, drawn: the word panel's line with and without the hanja. */}
            <div class="before-samples" lang="ko" aria-hidden="true">
              <span>후회(後悔)</span>
              <span>후회</span>
            </div>
          </div>
        </>
      )}
      {/* Only what Settings really holds: how much of a language the reader knows has no setting (B1, C-092). */}
      {later !== null && <p class="before-note">{later}</p>}
    </Modal>
  );
}

/**
 * The book's title page (SP5, drawing 03), above its first paragraph the first time a book opens: its title in the
 * book face, its author, the ornament, and "Start reading" at the bottom of the screen, in the thumb's reach. Start
 * reading, or Sort's own Start reading, takes it away; the first paragraph is then at the top.
 */
function showTitlePage(book: Book): void {
  let drawn: HTMLElement | null = null;
  let stopWatching = () => {};
  const remove = reader.showLead((box) => {
    if (!box) {
      stopWatching();
      if (drawn) render(null, drawn);
      drawn = null;
      sortFirstOffered.value = false;
      return;
    }
    drawn = box;
    render(<TitlePage book={book} onRead={() => remove?.()} />, box);
    sortFirstOffered.value = true;
  });
  if (!remove) {
    sortFirstOffered.value = false;
    return;
  }
  const at = readingStarted.peek();
  stopWatching = readingStarted.subscribe((now) => {
    if (now !== at) remove();
  });
}

/** The left and right padding of the book's text box that `host` stands in. */
function sideMargins(host: HTMLElement): number {
  const content = host.parentElement?.closest<HTMLElement>('.book-content');
  if (!content) return 0;
  const style = getComputedStyle(content);
  return (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
}

function TitlePage({ book, onRead }: { book: Book; onRead(): void }): JSX.Element {
  const page = useRef<HTMLElement>(null);
  // As tall as the screen: the title page is a page of its own, the text starts under it.
  useLayoutEffect(() => {
    const el = page.current;
    if (!el) return;
    // Its box is in a shadow root of its own, inside the book's: up through both to the book's scroller.
    const host = (el.getRootNode() as ShadowRoot).host as HTMLElement;
    let at: Node = host;
    let scroller: HTMLElement | null = null;
    while (!scroller && at.getRootNode() instanceof ShadowRoot) {
      at = (at.getRootNode() as ShadowRoot).host;
      scroller = (at as HTMLElement).closest<HTMLElement>('.epub-scroller');
    }
    if (!scroller) return;
    // In vertical text the page is a strip before the first column, as wide as the screen less the text's own margins
    // at its sides: as wide as the screen, it ran past the left edge and cut "Start reading" (red team 21 Dec, S-5).
    if (host.dataset.writing === 'vertical-rl') el.style.width = `${scroller.clientWidth - sideMargins(host)}px`;
    else el.style.minHeight = `${scroller.clientHeight}px`;
  }, []);
  return (
    <section ref={page} class="hl-title-page" aria-label="Title page" lang="en" dir="ltr">
      <div class="hl-title-page-face">
        <p class="hl-title-page-title" lang={book.language || undefined}>
          {titleOf(book)}
        </p>
        {book.author && <p class="hl-title-page-author">{book.author}</p>}
        <p class="hl-end-ornament" aria-hidden="true">
          ❦
        </p>
      </div>
      <button type="button" class="hl-end-button hl-end-primary hl-title-page-start" onClick={onRead}>
        Start reading
      </button>
    </section>
  );
}

/** Which answers on Before you start can be changed later in Settings, said plainly; null when none of them can. */
function laterInSettings(asked: Pick<BeforeYouStart, 'asksTap' | 'asksHanja'>): string | null {
  const things = [asked.asksTap ? 'what a tap does' : null, asked.asksHanja ? 'whether hanja are shown' : null].filter((thing) => thing !== null);
  return things.length === 0 ? null : `You can change ${things.join(' and ')} later in Settings.`;
}
