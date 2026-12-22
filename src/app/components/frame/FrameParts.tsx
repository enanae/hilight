/**
 * The parts of the one frame every panel, sheet and page has (round E, story CF1, locked 6 Dec 2026): a handle at
 * the top, a title in the book face with a hairline under it, the scrolling body, and the last row. On a phone the
 * last row is as tall as the footline and covers it, so that a finger that pressed ⋯ lands on Close (CF2); one
 * step inside a place "‹ <place>" stands in a row of its own just above Close, which keeps its place (Ane, 18 Dec: a
 * finger that pressed Back must never find Close under it once the step has gone back; it was CF3's split row). On a computer with a book open, places sit in the
 * column beside the book and the footline's button is their Close: the last row is not drawn there, and the step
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
  /** The label's language, for a word of the book. */
  lang?: string;
  onBack(): void;
}

/** The handle at the top of a phone's panel: a swipe down from it closes the panel (CF7). */
export function FrameHandle(): JSX.Element {
  return <div class="frame-handle" aria-hidden="true" />;
}

/** "‹ Vocabulary": a secondary button, narrower than Close beside it. */
export function FrameBackButton({ back, class: extra }: { back: FrameBack; class?: string }): JSX.Element {
  return (
    <button type="button" class={`btn btn-secondary frame-back${extra ? ` ${extra}` : ''}`} onClick={back.onBack}>
      <Icon name="chevron-left" class="btn-arrow btn-arrow-back" />
      <span class="frame-back-label" lang={back.lang}>
        {back.label}
      </span>
    </button>
  );
}

/**
 * A way back to a place outside the frame's last row: it looks as "‹ Settings" does, and a screen reader hears `name`
 * ("Back to Vocabulary"), of which the button shows the place alone ("‹ Vocabulary").
 */
export function BackTo({ name, lang, class: extra, onBack }: { name: string; lang?: string; class?: string; onBack(): void }): JSX.Element {
  const place = name.replace(/^Back to /, '').replace(/^the /, 'The ');
  return (
    <button type="button" class={`btn btn-secondary frame-back${extra ? ` ${extra}` : ''}`} aria-label={name} onClick={onBack}>
      <Icon name="chevron-left" class="btn-arrow btn-arrow-back" />
      <span class="frame-back-label" lang={lang}>
        {place}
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
  /** Room before Close for the place's own small action (Sort's Ignore, GR3), filled by a FrameSlot. */
  withSlot?: boolean;
  /**
   * Was: the step back took Close's whole row (a running Practice session). Since 18 Dec every step back stands above
   * Close, so this changes nothing; kept so that callers need not change at once.
   */
  backOnly?: boolean;
}

/**
 * The last row: one full-width Close, and one step inside a place "‹ <place>" in a row of its own just above it
 * (Ane, 18 Dec). Close is in the same place on every step, and where Back was the place's own page is, never Close.
 */
export function FrameLastRow({ onClose, back, closeRef, closeName, onCloseBlur, closeIsMain = false, withSlot = false }: LastRowProps): JSX.Element {
  // The row grows by the step back's row and shrinks again: a message over the place is placed again above it.
  const stepped = Boolean(back);
  useLayoutEffect(() => void footersMoved.value++, [stepped]);
  return (
    <div class={back ? 'frame-last frame-last-split' : 'frame-last'}>
      {back && <FrameBackButton back={back} />}
      {withSlot && <div class="frame-slot" data-slot="last-start" />}
      <button ref={closeRef} type="button" class={closeIsMain ? 'btn btn-primary frame-close' : 'btn btn-secondary frame-close'} aria-label={closeName} onClick={onClose} onBlur={onCloseBlur}>
        Close
      </button>
    </div>
  );
}
