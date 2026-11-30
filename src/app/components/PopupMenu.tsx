import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './Icon';

/** A row of the popup's menu: what it says, its key (shown as a key chip), and, for a setting, whether it is on. */
export interface PopupMenuItem {
  id: string;
  label: ComponentChildren;
  key?: string;
  /** A setting's row: on or off, said on the row. */
  checked?: boolean;
  run(): void;
}

/** What a setting's row says it is. Placeholder text, for the writer. */
const ON_OFF = { on: 'On', off: 'Off' };

/**
 * The definition popup's "⋯" menu: the button beside the close button and the
 * list it opens, drawn as the toolbar's More menu (.overflow-menu). A menu
 * button for a screen reader (aria-haspopup, aria-expanded) with menu items;
 * from the keyboard Enter, Space or the down arrow open it on its first item,
 * the arrows, Home and End move between items, and Escape or Tab close it and
 * go back to the button. Escape closes the menu before the popup. A press
 * outside it closes it too. `resetKey`: the menu closes when this changes
 * (another word).
 */
export function PopupMenu({ items, resetKey }: { items: PopupMenuItem[]; resetKey: unknown }) {
  const [openFor, setOpenFor] = useState<unknown>(null);
  const open = openFor !== null && openFor === resetKey;
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  /** Which item takes focus when the menu opens from the keyboard. */
  const focusOnOpen = useRef<'first' | 'last' | null>(null);
  const [upwards, setUpwards] = useState(false);

  const itemsOf = () => [...(menu.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];
  const close = (refocus: boolean) => {
    setOpenFor(null);
    if (refocus) button.current?.focus({ preventScroll: true });
  };

  useLayoutEffect(() => {
    // Each opening is measured downwards first.
    if (!open) {
      setUpwards(false);
      return;
    }
    // Opened downwards; upwards when the screen ends first, or, on a phone's sheet, the sheet (the bar under it stays clear).
    const rect = menu.current?.getBoundingClientRect();
    const screen = window.visualViewport ? window.visualViewport.offsetTop + window.visualViewport.height : window.innerHeight;
    const sheet = menu.current?.closest('.hl-popup-sheet')?.getBoundingClientRect();
    setUpwards(rect !== undefined && rect.bottom > (sheet ? Math.min(sheet.bottom, screen) : screen - 8));
    const which = focusOnOpen.current;
    focusOnOpen.current = null;
    if (which) itemsOf()[which === 'first' ? 0 : itemsOf().length - 1]?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const inside = (event: Event) => {
      const path = event.composedPath();
      return (menu.current !== null && path.includes(menu.current)) || (button.current !== null && path.includes(button.current));
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!inside(event)) close(false);
    };
    // Captured before the shortcuts (shortcuts.ts), so that this Escape closes only the menu.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      event.preventDefault();
      close(menu.current?.contains(document.activeElement) === true || document.activeElement === button.current);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const onMenuKeyDown = (event: KeyboardEvent) => {
    const list = itemsOf();
    const at = list.indexOf(document.activeElement as HTMLElement);
    let to: number | null = null;
    if (event.key === 'ArrowDown') to = (at + 1) % list.length;
    else if (event.key === 'ArrowUp') to = (at - 1 + list.length) % list.length;
    else if (event.key === 'Home') to = 0;
    else if (event.key === 'End') to = list.length - 1;
    else if (event.key === 'Tab') {
      // Not the popup's own Tab (shortcuts.ts): the menu closes and focus is on its button again.
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    if (to === null) return;
    // The arrows also step to another word (popup-keys.ts); in the menu they move between its items.
    event.preventDefault();
    event.stopPropagation();
    list[to]?.focus({ preventScroll: true });
  };

  return (
    <div class="hl-popup-menu-wrap">
      <button
        ref={button}
        type="button"
        class="hl-popup-icon hl-popup-menu-btn"
        aria-label="More"
        title="More"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          // From the keyboard (Enter or Space: a click without a pointer) the first item takes focus.
          if (!open && event.detail === 0) focusOnOpen.current = 'first';
          setOpenFor(open ? null : resetKey);
        }}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          event.stopPropagation();
          focusOnOpen.current = event.key === 'ArrowDown' ? 'first' : 'last';
          if (open) itemsOf()[event.key === 'ArrowDown' ? 0 : itemsOf().length - 1]?.focus({ preventScroll: true });
          else setOpenFor(resetKey);
        }}
      >
        <Icon name="more" />
      </button>
      {open && (
        <div ref={menu} class={upwards ? 'overflow-menu open hl-popup-menu hl-popup-menu-up' : 'overflow-menu open hl-popup-menu'} role="menu" aria-label="More" onKeyDown={onMenuKeyDown}>
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              id={item.id}
              class="overflow-item hl-popup-menu-item"
              role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
              aria-checked={item.checked === undefined ? undefined : item.checked}
              aria-keyshortcuts={item.key}
              tabIndex={-1}
              onClick={() => {
                const refocus = menu.current?.contains(document.activeElement) === true;
                close(refocus);
                item.run();
              }}
            >
              <span class="hl-popup-menu-label">{item.label}</span>
              {item.checked !== undefined && <span class="hl-popup-menu-state">{item.checked ? ON_OFF.on : ON_OFF.off}</span>}
              {item.key && (
                <kbd class="key-chip" aria-hidden="true">
                  {item.key}
                </kbd>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
