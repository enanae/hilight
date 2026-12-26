import { useEffect, useRef, useState } from 'preact/hooks';
import { whenIdle } from '../../../browser-turns';

/** Longer than a panel takes to slide away. */
const SLIDE_AWAY_MS = 500;

/**
 * True from the moment `open` turns false until the panel has gone and the page is idle. What the panel shows is kept as
 * it is meanwhile: working it out again for a panel on its way out held the press on Close (25 Dec 2026).
 */
export function useClosing(open: boolean): boolean {
  const was = useRef(open);
  const closing = useRef(false);
  const [, setGone] = useState(0);
  if (was.current && !open) closing.current = true;
  if (open) closing.current = false;
  was.current = open;
  useEffect(() => {
    if (!closing.current) return;
    const timer = setTimeout(async () => {
      await whenIdle();
      if (!closing.current) return;
      closing.current = false;
      setGone((n) => n + 1);
    }, SLIDE_AWAY_MS);
    return () => clearTimeout(timer);
  }, [open]);
  return closing.current;
}
