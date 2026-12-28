import { useRef } from 'preact/hooks';
import { useKeyDown } from '../../use-key-down';

/**
 * Enter on Practice's first page presses its main button, also while the focus is still on the close button where the
 * dialog put it (fix story S13). Once Tab has moved the focus, the focused control keeps its own Enter.
 */
export function useEnterStarts(canStart: boolean, onStart: () => unknown): void {
  const tabbed = useRef(false);
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Tab') tabbed.current = true;
    if (event.key !== 'Enter' || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const target = event.target as Element | null;
    if (target?.closest('input, select, textarea')) return;
    if (tabbed.current && target?.closest('button, a')) return;
    event.preventDefault();
    onStart();
  };
  useKeyDown(canStart, onKey, { capture: true });
}
