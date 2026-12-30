/**
 * The parts of the one frame every panel, sheet and page has (round E, story CF1, locked 6 Dec 2026): a handle at
 * the top, a title in the book face with a hairline under it, the scrolling body, and the last row. On a phone the
 * last row is as tall as the footline and covers it, so that a finger that pressed ⋯ lands on Close (CF2); one
 * step inside a place "‹ <place>" stands before Close in the same row (Ane, 29 Dec, number 22), as wide as its text.
 * Once the step has gone back Close lies where Back was: a second press there closes nothing (press-guard.ts; Ane,
 * 18 Dec, had Back in a row of its own for that reason). On a computer with a book open, places sit in the column beside the book and the footline's button is their Close: the last row is not drawn there, and the step
 * back sits at the start of the title row (Frame A, panel-frame.css).
 */
import type { ComponentChildren, JSX, Ref } from 'preact';
import { useLayoutEffect } from 'preact/hooks';
import { Icon } from '../Icon';
import { footersMoved } from '../Toasts';

/** One step back inside a place: where it goes ("Vocabulary", "Settings", a word) and how. */
export interface FrameBack {
  /** The place or word it goes back to, without the ‹. */
  label: ComponentChildren;
  /** What a screen reader hears ("Back to Vocabulary"), when it is more than the label. */
  name?: string;
  /** The label's language, for a word of the book. */
  lang?: string;
  onBack(): void;
}

/** The handle at the top of a phone's panel: a swipe down from it closes the panel (CF7). */
export function FrameHandle(): JSX.Element {
  return <div class="frame-handle" aria-hidden="true" />;
}

/** The step back to a place: it shows the place alone ("‹ Vocabulary"), and a screen reader hears "Back to Vocabulary". */
export function backTo(place: string, onBack: () => void, lang?: string): FrameBack {
  return { label: place, name: `Back to ${place}`, lang, onBack };
}

/** "‹ Vocabulary": a secondary button, as wide as its text. */
export function FrameBackButton({ back, class: extra }: { back: FrameBack; class?: string }): JSX.Element {
  return (
    <button type="button" class={`btn btn-secondary frame-back${extra ? ` ${extra}` : ''}`} aria-label={back.name} onClick={back.onBack}>
      <Icon name="chevron-left" class="btn-arrow btn-arrow-back" />
      <span class="frame-back-label" lang={back.lang}>
        {back.label}
      </span>
    </button>
  );
}

interface LastRowProps {
  onClose(): void;
  back?: FrameBack | null;
  /** The Close button, for a frame that focuses it on opening. */
  closeRef?: Ref<HTMLButtonElement>;
  /** What a screen reader hears for Close, when the place is not named nearby ("Close vocabulary"). */
  closeName?: string;
  onCloseBlur?(): void;
  /** Close is the screen's one way on (a practice's end with nothing else to do): the main button's look (round B). */
  closeIsMain?: boolean;
}

/**
 * The last row: Close, and before it one step back inside a place ("‹ <place>") or one button of the place's own. Settings and Help have Back in a row of its
 * own above Close (panel-frame.css).
 */
export function FrameLastRow({ onClose, back, closeRef, closeName, onCloseBlur, closeIsMain = false }: LastRowProps): JSX.Element {
  // In Settings and Help the row grows by the step back's row and shrinks again: a message over the place is placed again above it.
  const stepped = Boolean(back);
  useLayoutEffect(() => void footersMoved.value++, [stepped]);
  return (
    <div class="frame-last">
      {back && <FrameBackButton back={back} />}
      {/* Room for one button of the place's own (FrameSlot), while there is no step back: panel-frame.css. */}
      <div class="frame-slot" data-slot="last-start" />
      <button ref={closeRef} type="button" class={closeIsMain ? 'btn btn-primary frame-close' : 'btn btn-secondary frame-close'} aria-label={closeName} onClick={onClose} onBlur={onCloseBlur}>
        Close
      </button>
      {/* What the iPhone takes the colour of its bars from while this place lies over the page's own strips: base.css. */}
      <div class="bar-colour bar-colour-top" />
      <div class="bar-colour" />
    </div>
  );
}
