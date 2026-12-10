/**
 * The parts of the one frame every panel, sheet and page has (round E, story CF1, locked 6 Dec 2026): a handle at
 * the top, a title in the book face with a hairline under it, the scrolling body, and the last row. On a phone the
 * last row is as tall as the footline and covers it, so that a finger that pressed ⋯ lands on Close (CF2); one
 * step inside a place it splits into "‹ <place>" and Close (CF3). On a computer with a book open, places sit in the
 * column beside the book and the footline's button is their Close: the last row is not drawn there, and the step
 * back sits at the start of the title row (Frame A, panel-frame.css).
 */
import type { ComponentChildren, JSX, Ref } from 'preact';
import { Icon } from '../Icon';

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
   * The step back takes Close's whole row: inside a place whose start is where the reader goes on from (a running
   * Practice session, whose ‹ Practice goes back to its start; Ane, 10 Dec). The handle's swipe still closes.
   */
  backOnly?: boolean;
}

/** The last row: one full-width Close, or "‹ <place>" and Close side by side one step inside (CF2, CF3). */
export function FrameLastRow({ onClose, back, closeRef, closeName, onCloseBlur, closeIsMain = false, withSlot = false, backOnly = false }: LastRowProps): JSX.Element {
  if (back && backOnly) {
    return (
      <div class="frame-last frame-last-back-only">
        <FrameBackButton back={back} />
      </div>
    );
  }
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
