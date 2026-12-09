/**
 * A word in the vocabulary panel that wears its level's mark and answers as
 * a word in the book does (design rule 1, story V4):
 *
 * - held (a finger, a pen, or the mouse button kept down) for LONG_PRESS_MS:
 *   the strip of levels opens above it, as in the book; sliding onto a level
 *   and lifting sets it. Lifted without choosing, the strip stays open and
 *   takes a tap. The press that ends a hold does nothing else.
 * - clicked with a mouse: the word moves one level along, as a click in the
 *   book does (Ane, 2 December 2026), with an undo; right-click calls `onMeaning`.
 *   A reader who swapped the mouse's gestures (Settings → Taps) gets the two the
 *   other way round, as in the book.
 * - tapped with a finger: nothing of its own, so the control around it (a
 *   row, a form, a circle) does what it does; a word that stands alone
 *   (`opens`: the chapter's end, the diary, practice's end) answers as a tap in
 *   the book does (R18 Q5): with "A tap on a word: Marks it", one level along,
 *   with an undo; else its page in Vocabulary opens.
 * - under a mouse pointer, when a click moves it on: it wears the level a click will give it, faintly, as in the book
 *   (R21 design A; data-next, drawn by style.css), until a press or the pointer leaves.
 */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { nextLevelOnPath, shownLevels } from '../../level-order';
import { LONG_PRESS_MS } from '../../../reader/gestures';
import { holdTook } from '../../../sound/feedback';
import type { Level } from '../../../types';
import { undoSet, vocabulary } from '../../../vocab/vocabulary';
import { clickChangesLevel, closeRing, hoverRing, levelRing, pinRing, showRing } from '../../level-ring';
import { levelSetBy } from '../../level-source';
import { language, levels, openVocabularyAt, showError, showUndo } from '../../state';
import { gestureScheme, tapGivesMeaning } from '../../gesture-scheme';

/** A finger that moves further than this before the hold is scrolling, not holding. */
const MOVE_TOLERANCE_PX = 10;

interface Props {
  /** The word whose level this is: a dictionary form or a form met in the book (vocabulary.ts follows forms to their dictionary form). */
  word: string;
  level: Level;
  /** Other words that take the same level with it: the forms of a row's word grouped under it by the panel alone. */
  alsoWords?: readonly string[];
  /** The words' language, for the book's typeface. */
  lang?: string;
  class?: string;
  /** Right-click with a mouse; the browser's own menu when absent. */
  onMeaning?: () => void;
  /**
   * Where a level chosen on the word goes when it is not saved at once (Sort's review list, where nothing counts before
   * Save): the word's level is then `level`, not the saved one, and a click's change needs no Undo of its own.
   */
  onLevel?: (level: Level) => void;
  /** The word stands alone, in no control of its own: a finger's tap does what it does in the book (R18 Q5). */
  opens?: boolean;
  children: ComponentChildren;
}

/** What one press on the word is doing. */
interface Press {
  pointerId: number;
  pointerType: string;
  x: number;
  y: number;
  timer: ReturnType<typeof setTimeout>;
  held: boolean;
}

export function PanelWord({ word, level, alsoWords = [], lang, class: className, onMeaning, onLevel, opens = false, children }: Props): JSX.Element {
  const element = useRef<HTMLSpanElement>(null);
  // A word that stands alone opens its page by a right-click too, as a word in the book shows its definition.
  const meaning = onMeaning ?? (opens ? () => openVocabularyAt(word) : undefined);
  const press = useRef<Press | null>(null);
  // The click that follows a hold, or a mouse click that changed the level, is not the row's.
  const swallowClick = useRef(false);
  // The kind of pointer of the last press: a click event does not always carry it (Safari).
  const lastPointer = useRef('');

  useEffect(() => () => cancel(), []);

  // A new level draws itself on the word, as in the book (R21 design A); not when the row first shows.
  const shownLevel = useRef(level);
  useEffect(() => {
    if (shownLevel.current === level) return;
    shownLevel.current = level;
    const span = element.current;
    if (!span) return;
    span.classList.remove('level-mark-drawn');
    void span.offsetWidth;
    span.classList.add('level-mark-drawn');
    span.addEventListener('animationend', () => span.classList.remove('level-mark-drawn'), { once: true });
  }, [level]);

  function cancel(): void {
    const current = press.current;
    if (!current) return;
    clearTimeout(current.timer);
    press.current = null;
    if (current.held && levelRing.value && !levelRing.value.pick) closeRing(null);
  }

  function openStrip(): void {
    const span = element.current;
    const current = press.current;
    if (!span || !current) return;
    current.held = true;
    const panel = span.closest('.vocab-panel') ?? document.body;
    const area = panel.getBoundingClientRect();
    const box = span.getBoundingClientRect();
    showRing(box, area, currentLevel(), levels.value.length, 'horizontal');
    holdTook();
  }

  /** The level the word has now: the one shown when the choice is not saved at once. */
  function currentLevel(): Level {
    return onLevel ? level : vocabulary.level(language.value, word);
  }

  function setLevel(index: number): void {
    const chosen = shownLevels.value[index]?.id;
    if (chosen === undefined) return;
    void store(chosen);
  }

  /** Whether the change was saved. */
  async function store(chosen: Level): Promise<boolean> {
    if (onLevel) {
      onLevel(chosen);
      return true;
    }
    levelSetBy('ring', element.current);
    try {
      await vocabulary.set(language.value, [word, ...alsoWords].map((w) => ({ word: w, level: chosen })));
      return true;
    } catch {
      showError('Could not save that change. Please try again.');
      return false;
    }
  }

  // The level a click will give the word, shown faintly while a mouse is over it (as reader.ts does in the book).
  const onPointerEnter = (event: PointerEvent) => {
    const span = element.current;
    if (span && event.pointerType === 'mouse' && clickChangesLevel.value) span.dataset.next = String(nextLevelOnPath(currentLevel()));
  };
  const onPointerLeave = () => {
    if (element.current) delete element.current.dataset.next;
  };

  const onPointerDown = (event: PointerEvent) => {
    lastPointer.current = event.pointerType;
    // After a press the level the click gave shows plainly, until the pointer comes back.
    if (element.current) delete element.current.dataset.next;
    if (event.button !== 0) return;
    cancel();
    swallowClick.current = false;
    press.current = { pointerId: event.pointerId, pointerType: event.pointerType, x: event.clientX, y: event.clientY, timer: setTimeout(openStrip, LONG_PRESS_MS), held: false };
    // The finger's moves and its lift come here even when it slides off the word into the strip.
    element.current?.setPointerCapture?.(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent) => {
    const current = press.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (current.held) return hoverRing(event.clientX, event.clientY);
    if (Math.hypot(event.clientX - current.x, event.clientY - current.y) > MOVE_TOLERANCE_PX) cancel();
  };

  const onPointerUp = (event: PointerEvent) => {
    const current = press.current;
    if (!current || current.pointerId !== event.pointerId) return;
    clearTimeout(current.timer);
    press.current = null;
    if (!current.held) return;
    swallowClick.current = true;
    const ring = levelRing.value;
    const chosen = ring?.hover ?? null;
    if (chosen === null) return pinRing(setLevel);
    closeRing(null);
    setLevel(chosen);
  };

  const onClick = (event: MouseEvent) => {
    if (swallowClick.current) {
      swallowClick.current = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    // A finger's tap on a word that stands alone: as in the book.
    if (opens && lastPointer.current !== 'mouse' && event.detail !== 0) {
      event.preventDefault();
      event.stopPropagation();
      if (tapGivesMeaning(gestureScheme.value)) openVocabularyAt(word);
      else stepLevel();
      return;
    }
    // A finger's tap, or Enter on the control around the word, is the control's.
    if (lastPointer.current !== 'mouse' || event.detail === 0) return;
    if (!clickChangesLevel.value && !meaning) return;
    event.preventDefault();
    event.stopPropagation();
    if (clickChangesLevel.value) stepLevel();
    else meaning?.();
  };

  function stepLevel(): void {
    const next = nextLevelOnPath(currentLevel());
    if (onLevel) return onLevel(next);
    void storeWithUndo(next);
  }

  /** A click is easy to give by accident in a list (round finding): the change it makes can be undone. */
  async function storeWithUndo(chosen: Level): Promise<void> {
    const lang = language.value;
    const previous = [word, ...alsoWords].map((w) => ({ word: w, level: vocabulary.level(lang, w) }));
    if (!(await store(chosen))) return;
    const name = levels.value.find((l) => l.id === chosen)?.name ?? '';
    // Made after the change, so that only a later change of the word keeps it from being undone.
    // The one message line, above the list's band, named by the word as everywhere else (R21 design A).
    showUndo(`${word}: ${name}`, undoSet(vocabulary, lang, previous));
  }

  return (
    <span
      ref={element}
      class={'level-mark panel-word' + (className ? ` ${className}` : '')}
      data-level={level}
      lang={lang}
      // A word of the book keeps its own direction in a line of the app's (an Arabic word in an English row).
      dir="auto"
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={cancel}
      onClick={onClick}
      // While the strip is held open, the finger slides into it instead of scrolling the panel.
      onTouchMove={(event) => press.current?.held && event.preventDefault()}
      onContextMenu={(event) => {
        // A finger's long press brings a context menu on some phones: the hold decides there.
        if (lastPointer.current !== 'mouse') return event.preventDefault();
        if (!clickChangesLevel.value) {
          event.preventDefault();
          return stepLevel();
        }
        if (!meaning) return;
        event.preventDefault();
        meaning();
      }}
    >
      {children}
    </span>
  );
}
