/**
 * An action menu (shared parts SP4, drawing 07): a round ⋯ button that opens the menu card under it, a list of
 * actions, each its word first and its icon after. An action runs and closes the menu; a press outside it or Escape
 * closes it. It shares the pill menus' one-open-at-a-time and placement (InkPill.tsx).
 */
import type { JSX } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef } from 'preact/hooks';
import { Icon, type IconName } from './Icon';
import { openPill, placeMenu, useClosesOutside } from './InkPill';

export interface MenuAction {
  label: string;
  icon: IconName;
  run(): void;
}

export function ActionMenu({ name, actions, class: extra, icon = 'more', pressed = false }: { name: string; actions: readonly MenuAction[]; class?: string; icon?: IconName; pressed?: boolean }): JSX.Element {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const open = openPill.value === id;

  useEffect(() => () => void (openPill.value === id && (openPill.value = null)), []);
  useClosesOutside(open, button, menu, id);
  useLayoutEffect(() => {
    if (!open) return;
    placeMenu(button.current!, menu.current!);
    // Its end lines up with ⋯'s end, as a menu that opens from a corner button does.
    const frame = menu.current!.offsetParent?.getBoundingClientRect();
    if (frame) menu.current!.style.left = `${Math.max(0, button.current!.getBoundingClientRect().right - frame.left - menu.current!.offsetWidth)}px`;
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
  }, [open]);

  function close(): void {
    openPill.value = null;
    button.current?.focus({ preventScroll: true });
  }

  function onMenuKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      // Kept from the panel, which Escape would close.
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const items = [...menu.current!.querySelectorAll<HTMLElement>('[role="menuitem"]')];
      const at = items.indexOf(document.activeElement as HTMLElement);
      items[(at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    }
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        class={extra ? `action-menu-button ${extra}` : 'action-menu-button'}
        aria-label={name}
        title={name}
        aria-haspopup="menu"
        aria-expanded={open}
        data-pressed={pressed || undefined}
        onClick={() => (openPill.value = open ? null : id)}
      >
        <Icon name={icon} size={20} />
      </button>
      {open && (
        <div ref={menu} class="ink-menu action-menu" role="menu" aria-label={name} onKeyDown={onMenuKey}>
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              role="menuitem"
              class="action-menu-item"
              onClick={() => {
                close();
                action.run();
              }}
            >
              <span class="action-menu-label">{action.label}</span>
              <Icon name={action.icon} size={20} />
            </button>
          ))}
        </div>
      )}
    </>
  );
}
