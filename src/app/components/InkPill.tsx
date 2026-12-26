/**
 * A long or rare choice (design rule 6, consistency rule A4): a soft grey
 * pill, without an edge, that shows the value chosen and ends in the app's down
 * chevron. Tapping it opens the menu card (rule B6) right under it: the
 * question in one line, then the options, the chosen one tinted and ticked. A
 * choice applies at once and closes the menu; a tap anywhere outside it or
 * Escape closes it without a change. Only one menu of a page is open at a time.
 * The menu is placed in the pill's nearest positioned box.
 */
import { signal } from '@preact/signals';
import { Fragment, type JSX } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef } from 'preact/hooks';
import { useBackCloses } from '../back-closes';
import { useEscapeCloses } from '../escape';
import { visibleAreaOnScreen } from '../visible-area';
import { Icon } from './Icon';
import { useViewportChange } from './word-panel/use-viewport-change';

export interface PillOption<T extends string> {
  value: T;
  /** What the pill says when this option is chosen, and the option's line in the menu. */
  label: string;
  /** Options are split into groups by a band (style guide part 7, Menus): a new group starts where this changes. */
  group?: number;
  /** A short word after the option's label in the menu, in the muted colour ("Beta"). The pill itself does not show it. */
  tag?: string;
}

/** The pill whose menu is open, by its id. */
export const openPill = signal<string | null>(null);

/** The gap between the pill and its menu, and the least space kept between the menu and the sentence's edges. */
const GAP_PX = 6;

export function InkPill<T extends string>(props: {
  question: string;
  options: readonly PillOption<T>[];
  value: T;
  onChange(value: T): void;
  /** The pill's name for a screen reader when its label alone says little ("Fetch words before reading"). */
  name?: string;
  /** What the pill says in place of the chosen option's label ("319 words in this book"); the menu keeps the labels. */
  shown?: string;
  /** The pill's class, by which the rest of the app finds it. */
  class?: string;
  /** Punctuation right after the pill in its sentence (".", ","), kept on the pill's line: never a line of its own start. */
  then?: string;
}): JSX.Element {
  const { question, options, value, onChange, name, shown, then } = props;
  const id = useId();
  const pill = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const open = openPill.value === id;
  const chosen = options.find((o) => o.value === value) ?? options[0]!;

  useEffect(() => () => void (openPill.value === id && (openPill.value = null)), []);
  useMenuCloses(open, pill, menu, id);
  useMenuPlaced(open, () => placeMenu(pill.current!, menu.current!));
  useLayoutEffect(() => {
    if (!open) return;
    const chosenRow = menu.current?.querySelector<HTMLElement>('[aria-checked="true"]');
    chosenRow?.focus({ preventScroll: true });
    // The chosen option is in view when the menu opens, also in a long list that scrolls inside the card (R23 nina-1:
    // Norwegian chosen, and the menu opened on English to Chinese).
    if (chosenRow) keepInView(menu.current!, chosenRow);
  }, [open]);

  function choose(option: T): void {
    openPill.value = null;
    if (option !== value) onChange(option);
    pill.current?.focus({ preventScroll: true });
  }

  function onMenuKey(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const items = [...menu.current!.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
      const at = items.indexOf(document.activeElement as HTMLElement);
      items[(at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    }
  }

  const button = (
    <button
      ref={pill}
      type="button"
      class={props.class ? `ink-pill ${props.class}` : 'ink-pill'}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-label={name ? `${name}: ${shown ?? chosen.label}` : undefined}
      onClick={() => (openPill.value = open ? null : id)}
    >
      {shown ?? chosen.label}
      <Icon name="chevron-down" class="ink-pill-caret" />
    </button>
  );
  return (
    <>
      {then ? (
        <span class="ink-pill-then">
          {button}
          {then}
        </span>
      ) : (
        button
      )}
      {open && (
        <div ref={menu} class="ink-menu" role="menu" aria-label={question} onKeyDown={onMenuKey}>
          <p class="ink-menu-question" aria-hidden="true">
            {question}
          </p>
          {options.map((option, i) => (
            <Fragment key={option.value}>
              {i > 0 && option.group !== options[i - 1]!.group && <div class="ink-menu-gap" role="separator" />}
              <button
                type="button"
                role="menuitemradio"
                aria-checked={option.value === value}
                class="ink-menu-option"
                data-value={option.value}
                onClick={() => choose(option.value)}
              >
                <span class="ink-menu-label cell-label">{option.label}</span>
                {option.tag && <span class="ink-menu-tag"> {option.tag}</span>}
              </button>
            </Fragment>
          ))}
        </div>
      )}
    </>
  );
}

/** Scroll a menu that scrolls inside its card so that `row` is whole in view; nothing else on the page moves. */
function keepInView(menu: HTMLElement, row: HTMLElement): void {
  if (menu.scrollHeight <= menu.clientHeight) return;
  const top = row.offsetTop;
  const bottom = top + row.offsetHeight;
  if (top < menu.scrollTop) menu.scrollTop = top;
  else if (bottom > menu.scrollTop + menu.clientHeight) menu.scrollTop = bottom - menu.clientHeight;
}

/**
 * An open menu closes by Escape and the phone's Back, the focus then going back to its button, and when a press starts
 * outside the menu and its button (the press itself does what it does).
 */
export function useMenuCloses(open: boolean, pill: { current: HTMLElement | null }, menu: { current: HTMLElement | null }, id: string): void {
  const close = () => {
    openPill.value = null;
    pill.current?.focus({ preventScroll: true });
  };
  useBackCloses(open, close);
  useEscapeCloses(open, close);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (pill.current?.contains(target) || menu.current?.contains(target)) return;
      if (openPill.value === id) openPill.value = null;
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [open]);
}

/**
 * Places an open menu, and again when more or less of the page can be seen. A menu opened while a phone's keyboard is
 * up closes the keyboard, as it takes the focus: left at the size it got then, on a phone on its side it showed one of
 * its three lines (iPhone simulator, 26 Dec 2026).
 */
export function useMenuPlaced(open: boolean, place: () => void): void {
  const frame = useRef(0);
  useLayoutEffect(() => {
    if (open) place();
    return () => cancelAnimationFrame(frame.current);
  }, [open]);
  // Once the page around the button is drawn for its new height.
  useViewportChange(open, () => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(place);
  });
}

/**
 * Under the pill, kept inside the width of its sentence's box (the menu's offset parent). Where the part of the page
 * that can be seen has no room for it below (a pill near the tab bar or the screen's foot), it opens above the pill
 * when there is more room there; either way it is no taller than the room, and scrolls inside (story M2).
 */
export function placeMenu(pill: HTMLElement, menu: HTMLElement): void {
  const frame = menu.offsetParent as HTMLElement | null;
  if (!frame) return;
  const box = frame.getBoundingClientRect();
  const at = pill.getBoundingClientRect();
  const left = Math.max(0, Math.min(box.width - menu.offsetWidth, at.left - box.left));
  menu.style.left = `${left}px`;
  menu.style.maxHeight = '';
  // Only boxes from the menu's own containing block out can cut it: a clipping box between the pill and that block
  // (Vocabulary's bottom bars round the search row) leaves the menu whole, and is no reason to squeeze it (B1).
  const view = seenArea(frame);
  const below = view.bottom - at.bottom - GAP_PX;
  const above = at.top - view.top - GAP_PX;
  const natural = menu.offsetHeight;
  const upward = natural > below && above > below;
  const room = Math.max(0, upward ? above : below);
  if (natural > room) menu.style.maxHeight = `${room}px`;
  const height = Math.min(natural, room);
  menu.style.top = `${(upward ? at.top - GAP_PX - height : at.bottom + GAP_PX) - box.top}px`;
}

/** The part of the screen where what `block` holds can be seen: what a keyboard leaves of the window, cut by the block and every box around it that clips. */
function seenArea(block: HTMLElement): { top: number; bottom: number } {
  let { top, bottom } = visibleAreaOnScreen();
  for (let box: HTMLElement | null = block; box; box = box.parentElement) {
    if (getComputedStyle(box).overflowY === 'visible') continue;
    const r = box.getBoundingClientRect();
    top = Math.max(top, r.top);
    bottom = Math.min(bottom, r.bottom);
  }
  return { top, bottom };
}
