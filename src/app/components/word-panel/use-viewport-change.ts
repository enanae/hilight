import { useEffect, useRef } from 'preact/hooks';
import { onVisibleAreaChange } from '../../visible-area';

/** Calls `onChange` while `active` whenever the window or the visible part of the page (an on-screen keyboard) changes. */
export function useViewportChange(active: boolean, onChange: () => void): void {
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => (active ? onVisibleAreaChange(() => latest.current()) : undefined), [active]);
}
