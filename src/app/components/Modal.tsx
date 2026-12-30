import type { ComponentChildren, Ref } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useBackCloses } from '../back-closes';
import { findControl, firstChoice, focusReturn, markControl, type ControlMark } from '../focus';
import { focusedByKeyboard, lastInput } from '../input-modality';
import { readingPart } from '../reading-part-loader';
import { dialogStepBack } from '../state';
import { usePullUp, useSwipeDownToClose } from '../use-swipes';
import { columnPlace, frameCloseIsMain, opensInColumn, wideScreen } from './frame/frame-place';
import { leaveAfterRemoval, stopLeaving } from '../../leaving';
import { pageArrives } from '../../page-card';
import { FrameBackButton, FrameHandle, FrameLastRow, type FrameBack } from './frame/FrameParts';
import { Toasts } from './Toasts';
import type { OutOfSight } from './use-out-of-sight';

interface ModalProps {
  title: string;
  /** The grey line under the title (title row, style guide part 7): the book it is about, or "For all books". */
  subtitle?: string;
  /** Extra class for the frame. */
  class?: string;
  /** While a phone's keyboard hides its foot (use-out-of-sight.ts). */
  style?: OutOfSight;
  /** Opened by the app (a book opening), not from a control: Close starts without a focus ring, whatever had focus before. */
  openedByApp?: boolean;
  onClose(): void;
  /** Escape and the phone's back out of the place, when they go back to where it was opened from rather than close (Settings from the Text sheet). Else onClose. */
  onBackOut?(): void;
  children: ComponentChildren;
  /** Below the body, above the last row, outside its scrolling: the settings book's tabs, a sitting's ‹ and ›. */
  footer?: ComponentChildren;
  /** The scrolling body, for a place that turns its content like pages. */
  bodyRef?: Ref<HTMLDivElement>;
  /** One step inside the place (a Settings page, a sitting of the Diary): the way back to where it was opened from. */
  back?: FrameBack | null;
  /**
   * A handle, and a swipe down that closes. False for a place that is a whole page, closed with its own buttons
   * (Practice, Ane 10 Dec), as Vocabulary is.
   */
  swipeCloses?: boolean;
  /** In the column on a computer: its id, for the places the tests and the toasts look for (Practice, Sort). */
  columnId?: string;
  /** The place's name, under which a width dragged in the column is kept (Frame A); none: no edge to drag. */
  place?: string;
  /** Room at the title row's end for the place's own control, filled by FrameSlot (Sort, GR3). */
  slots?: boolean;
  /** Whether it comes in and goes out with the one motion rule (motion.css); not a frame standing in while its place loads. */
  moves?: boolean;
  /** Whether what it opens on is known. Until then it is not seen, so that its card never comes in empty. */
  ready?: boolean;
}

/** When a frame standing in for a loading place last went: the place that replaces it is there already, and does not come in again. */
let standInLeftAt = -Infinity;

/**
 * A place that is not a panel of its own (Settings, Help, the Diary, Practice and Sort, the language pack question,
 * a place still loading), in the one frame of round E (story CF1): a handle, the title in the book face over a
 * hairline, the body, and the last row.
 *
 * On a phone, or with no book open, it is a page from under the book's name to the bottom of the screen, a modal
 * <dialog> with nothing dimmed behind it (CF5): the browser keeps Tab inside it and makes the page behind inert,
 * so the dialog carries its own copy of the toasts. Its last row covers the footline: one Close, where ⋯ was (CF2),
 * or "‹ <place>" and Close one step inside (CF3). A swipe down from its handle or title closes it (CF7).
 *
 * On a computer with a book open it is the column beside the book (Frame A, CF11), opened without a backdrop: the
 * book stays readable and the footline's button, where ⋯ was, is its Close. Chosen once, on opening, so a place
 * never moves under the reader.
 *
 * Escape (shortcuts.ts) and the phone's back go one step at a time (CF8). Opening moves focus into the frame and
 * closing gives it back to the control that opened it; unless that was a control the keyboard had focused, the
 * button focused first shows no ring until a key is pressed. Opened by a key, focus starts on the place's first
 * choice instead (firstChoice in focus.ts), with its ring.
 */
export function Modal({ title, subtitle, class: extraClass, style, openedByApp = false, onClose, onBackOut, children, footer, bodyRef, back = null, swipeCloses = true, columnId, place, slots = false, moves = true, ready = true }: ModalProps) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [column] = useState(opensInColumn);
  // The column's edge comes with the reading screen, which is there before a column is: the start page has none.
  const reading = readingPart.value;
  // Comes in as a place does (motion.css), unless it takes over from the frame that stood in while it loaded.
  const [arrives] = useState(() => moves && performance.now() - standInLeftAt > 100);
  // On a phone, swipe down closes all the way to the book, also from a step inside (CF7).
  useSwipeDownToClose(dialog, onClose, swipeCloses);
  // A low sheet (Sort) can be pulled up to the full height, for focus.
  usePullUp(dialog, slots);
  // The phone's back: one history entry for the place, one more for a step inside it (CF8). Out of the place it goes
  // one step too, to where it was opened from; Close and the swipe close (R23 sam-6).
  const backOut = onBackOut ?? onClose;
  useBackCloses(true, backOut);
  useBackCloses(back !== null, () => back?.onBack());
  const latestBack = useRef(back);
  latestBack.current = back;
  useEffect(() => {
    if (!back) return;
    const step = () => latestBack.current?.onBack();
    dialogStepBack.value = step;
    return () => {
      if (dialogStepBack.value === step) dialogStepBack.value = null;
    };
  }, [back !== null]);

  // A step inside the place (a Settings page, a Help page, a sitting of History) draws its page anew, and the control
  // that took the reader there goes with the old page: focus fell to the page's body, with no ring anywhere (R23
  // daniel-1). Stepping in puts focus on the title, as opening a place does; stepping back puts it on the control the
  // step was taken from. That control is remembered as focus moves, since it is gone by the time the step is drawn.
  const lastFocused = useRef<ControlMark | null>(null);
  const stepOpener = useRef<ControlMark | null>(null);
  const stepped = useRef(back !== null);
  useLayoutEffect(() => {
    const inside = back !== null;
    const box = dialog.current;
    if (stepped.current === inside || !box) return;
    stepped.current = inside;
    if (inside) stepOpener.current = lastFocused.current;
    const active = document.activeElement;
    // Focus that is still on a control (a tab, ‹ and › of a sitting) stays where the reader put it; on the title, which
    // stays as the step is taken, it moves on as if it had been lost.
    if (active !== null && active !== document.body && box.contains(active) && !active.matches('.frame-title')) return;
    const opener = !inside && stepOpener.current ? findControl(box, stepOpener.current) : null;
    (opener ?? box.querySelector<HTMLElement>('.frame-title'))?.focus({ preventScroll: true });
  });

  // Read while rendering, before focus moves into the dialog.
  const [fromKeyboard] = useState(() => !openedByApp && focusedByKeyboard(document.activeElement));
  // Opened by a key (a shortcut such as L, or Enter on a control): the keys start on the place's first choice.
  const [byKeys] = useState(() => !openedByApp && lastInput() === 'keyboard');
  useLayoutEffect(() => {
    const box = dialog.current!;
    // Opened again while still leaving: only this one shows.
    stopLeaving(title);
    const giveBack = focusReturn(box);
    if (column) {
      box.show();
      columnPlace.value = title;
    } else box.showModal();
    // Read once the dialog shows: a control in a closed dialog has no box, and is passed over as hidden.
    const choice = byKeys ? firstChoice(box.querySelector('.frame-body') ?? box) : null;
    const first = choice ?? (column ? box.querySelector<HTMLElement>('.frame-title') : closeButton.current);
    if (!fromKeyboard && !choice) first?.setAttribute('data-quiet-focus', '');
    first?.focus({ preventScroll: true });
    return () => {
      // Goes back out the way it came (motion.css): to the right edge on a computer, down on a phone.
      if (moves) leaveAfterRemoval(box, column || wideScreen() ? 'right' : 'down', title);
      else standInLeftAt = performance.now();
      box.close();
      if (column && columnPlace.value === title) columnPlace.value = null;
      giveBack();
    };
  }, []);
  useLayoutEffect(() => {
    if (arrives && ready) pageArrives(dialog.current!);
  }, [ready]);
  const showFocus = () => dialog.current?.querySelector('[data-quiet-focus]')?.removeAttribute('data-quiet-focus');

  const classes = ['modal', 'frame', 'frame-page', column ? 'frame-column' : 'frame-modal', arrives ? '' : 'arrived', ready ? '' : 'not-ready', extraClass].filter(Boolean).join(' ');
  return (
    <dialog
      ref={dialog}
      id={column ? columnId : undefined}
      class={classes}
      style={style}
      aria-labelledby={titleId}
      onFocusIn={(event) => {
        const mark = event.target instanceof Element ? markControl(event.currentTarget, event.target) : null;
        if (mark) lastFocused.current = mark;
      }}
      onKeyDown={(event) => {
        showFocus();
        // Escape goes one step: back inside the place, else closed (CF8). An open menu inside takes it first; taken
        // here, the shortcuts (shortcuts.ts) leave it alone.
        if (event.key !== 'Escape' || event.defaultPrevented || event.repeat) return;
        if (event.target instanceof Element && event.target.closest('[role="menu"]')) return;
        event.preventDefault();
        if (latestBack.current) latestBack.current.onBack();
        else backOut();
      }}
      onCancel={(event) => {
        // Escape is taken on its keydown, above; a file chooser closed without a file fires its own cancel, which
        // bubbles up to here (story M6): neither closes the place.
        event.preventDefault();
      }}
    >
      {!column && swipeCloses && <FrameHandle />}
      <div class="modal-header frame-head">
        {column && back && <FrameBackButton back={back} class="frame-head-back" />}
        <div class="frame-titles">
          <h2 id={titleId} class="frame-title" tabIndex={-1} onBlur={showFocus}>
            {title}
          </h2>
          {subtitle && <p class="frame-subtitle">{subtitle}</p>}
        </div>
        {slots && <div class="frame-slot" data-slot="head-end" />}
      </div>
      <div class="modal-body frame-body" ref={bodyRef}>
        {children}
      </div>
      {footer}
      {!column && <FrameLastRow onClose={onClose} back={back} closeRef={closeButton} onCloseBlur={showFocus} closeIsMain={frameCloseIsMain.value} />}
      {!column && <Toasts place="dialog" />}
      {/* Last, so that opening the place puts focus on its first control, not on the edge. */}
      {column && place && reading && <reading.PanelResizer panel={dialog} place={place} />}
    </dialog>
  );
}
