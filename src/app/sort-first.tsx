/**
 * Sort first (stories SF4 and SF5): readers who already know many words are asked to Sort before reading. Before page
 * one, once per language, a short block above the first paragraph (SF4); at the chapter ends of the first book in a
 * language, "Sort the most used first" on the Mark the rest card (SF5, in chapter-end.tsx).
 */
import { signal } from '@preact/signals';
import type { JSX } from 'preact';
import { render } from 'preact';
import { useState } from 'preact/hooks';
import { readStored, writeStored } from '../storage';
import { vocabulary } from '../vocab/vocabulary';
import { reader } from './actions';
import { readingStarted, sortBeforeReading } from './sort';
import { languageName, levels } from './state';
import { gestureScheme, keepTapChoice, setTapMarks, tapChoiceStored, tapGivesMeaning } from './gesture-scheme';
import { firstLevelName } from './level-order';
import { shelf } from './shelf';
import { Icon } from './components/Icon';
import { beginnerSlipDone } from './beginner-slip';
import { hasTouch, pressWord } from './input-modality';
import { firstGestureLine, tipWay } from './tips';

/** Under this many words with a level in a language, a book opening offers to sort first (SF4). */
export const OFFER_BELOW = 100;
/** Under this many, the chapter ends of the first book in a language offer "Sort the most used first" (SF5). */
export const CHAPTER_OFFER_BELOW = 300;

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

/** The block before page one is on the page: the first-open tip waits for the next page (SF4). */
export const sortFirstOffered = signal(false);

/** Readers with few words in a language are offered to sort first, above the first paragraph, once per language (SF4). */
export async function offerSortFirst(lang: string): Promise<void> {
  if (shownIn().includes(lang) || vocabulary.saved(lang).length >= OFFER_BELOW) return;
  const book = reader.book.peek();
  await reader.whenMarked();
  if (reader.book.peek() !== book || shownIn().includes(lang)) return;
  // In the reader's first book ever, the block also asks what a tap does (QM1); shown, it has been asked.
  // On a device with no touch screen a tap does nothing: a click's way is said instead (QM7, R18).
  const asksTap = shownIn().length === 0 && !tapChoiceStored() && hasTouch();
  if (asksTap) keepTapChoice();
  let drawn: HTMLElement | null = null;
  let observer: IntersectionObserver | null = null;
  let stopWatching = () => {};
  const remove = reader.showLead((box) => {
    if (!box) {
      observer?.disconnect();
      stopWatching();
      if (drawn) render(null, drawn);
      drawn = null;
      sortFirstOffered.value = false;
      return;
    }
    drawn = box;
    render(<SortFirstOffer lang={lang} onRead={() => remove?.()} asksTap={asksTap} />, box);
    sortFirstOffered.value = true;
    // Scrolled past, it has been seen: it does not come back in this language.
    const host = (box.getRootNode() as ShadowRoot).host;
    if (typeof IntersectionObserver === 'function') {
      observer = new IntersectionObserver(([entry]) => {
        if (entry && !entry.isIntersecting && entry.boundingClientRect.bottom <= (entry.rootBounds?.top ?? 0)) markShown(lang);
      });
      observer.observe(host);
    }
  });
  if (!remove) return;
  // Start reading at a round's end takes it away too (SF2).
  const at = readingStarted.peek();
  stopWatching = readingStarted.subscribe((now) => {
    if (now !== at) remove();
  });
}

/**
 * The block before page one (SF4, study A1; study D2-A): it asks how much of the language the reader knows. Some goes
 * to Sort first; New says that every underlined word is expected and puts Start reading in the same place as the button
 * just pressed, the words under it, so that nothing moves under the finger. In the reader's first book ever it also
 * asks what a tap on a word does (QM1, study 1A).
 */
function SortFirstOffer({ lang, onRead, asksTap }: { lang: string; onRead(): void; asksTap: boolean }): JSX.Element {
  const [isNew, setNew] = useState(false);
  const [tapPicked, setTapPicked] = useState(false);
  const name = languageName(lang);
  return (
    <section class="hl-before" aria-label="Before page one" lang="en" dir="ltr">
      <p class="hl-before-title">How much {name} do you know?</p>
      <p class="hl-before-text">Every word is underlined until you tell HiLight you know it.</p>
      <div class="hl-before-buttons">
        {isNew ? (
          <button
            type="button"
            class="hl-end-button hl-end-primary"
            ref={(button) => button?.focus({ preventScroll: true })}
            onClick={() => {
              markShown(lang);
              onRead();
            }}
          >
            Start reading
          </button>
        ) : (
          <button
            type="button"
            class="hl-end-button"
            onClick={() => {
              // Told here that so many underlined words is normal: the slip saying it later never comes (study D2-B).
              beginnerSlipDone(lang);
              setNew(true);
            }}
          >
            New to {name}
          </button>
        )}
        {!isNew && (
          <button
            type="button"
            class="hl-end-button"
            onClick={() => {
              // A reader who knows some is most likely to mark and read on, unless they already said how they read.
              if (asksTap && !tapPicked) setTapMarks(true);
              // The beginner's slip ("new to X") is not for a reader who just said they know some (R18).
              beginnerSlipDone(lang);
              markShown(lang);
              sortBeforeReading();
            }}
          >
            I know some <Icon name="chevron-right" size={18} />
          </button>
        )}
      </div>
      {/* Both lines are laid out in the same place, one hidden: the block keeps its height, so the page does not move. */}
      <div class="hl-before-after">
        <p class={isNew ? undefined : 'hl-before-held'}>
          All those underlined words are expected in a new language. {pressWord()} only the words you want to learn; leave the rest as they are.
        </p>
        <p class={isNew ? 'hl-before-held' : undefined}>Know some already? Sort the words this book uses most, then read with fewer underlined words.</p>
      </div>
      {/* What a tap does, said once here instead of a tip as the book opens (round A, MA8); the tap question says it itself. */}
      {asksTap ? <TapQuestion onPick={() => setTapPicked(true)} /> : <p class="hl-before-gesture">{firstGestureLine(tipWay.value)}</p>}
    </section>
  );
}

/**
 * "A tap on a word": Shows its definition | Marks it (QM1, QM2), a pick-one row that changes the setting at once, and
 * under it what each way does. Both hints are laid out in the same place, so the block keeps its height.
 */
export function TapQuestion({ onPick, look = 'book' }: { onPick?(): void; look?: 'book' | 'app' }): JSX.Element {
  const marks = !tapGivesMeaning(gestureScheme.value);
  const first = firstLevelName();
  const pick = (on: boolean) => {
    setTapMarks(on);
    onPick?.();
  };
  return (
    <div class={`tap-question tap-question-${look}`}>
      <p class="tap-question-label" id={`tap-question-${look}`}>
        A tap on a word
      </p>
      <div class="joined-row" role="group" aria-labelledby={`tap-question-${look}`}>
        <button type="button" aria-pressed={!marks} onClick={() => pick(false)}>
          <span class="cell-label">Shows its definition</span>
        </button>
        <button type="button" aria-pressed={marks} onClick={() => pick(true)}>
          <span class="cell-label">Marks it</span>
        </button>
      </div>
      <div class="tap-question-hints">
        <p class={marks ? 'tap-question-held' : undefined}>Tap a word for its definition, then pick a level under it. Try it on the text below.</p>
        <p class={marks ? undefined : 'tap-question-held'}>
          Tap a word you don't know: {first}. Tap it again: {levels.value.at(-1)?.name ?? 'Known'}. Long-press a word for its definition. Try it on the text below.
        </p>
      </div>
    </div>
  );
}

/** The open book is the reader's first in this language: no other book on the shelf is in it (SF5). */
export function firstBookIn(lang: string): boolean {
  // The open book may be on the shelf already: one there is still the first.
  return shelf.value.filter((b) => b.language === lang).length <= 1;
}
