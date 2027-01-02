/**
 * A sheet whose next screen is higher rises to it, at the pace of any sheet: from Sort's first screen to its first card it
 * jumped 115 px (Ane, 29 Dec 2026). The bar with Close at its foot stays under the finger. On a computer nothing moves,
 * since the frame keeps its height there.
 */
import type { RefObject } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { canAnimate } from '../motion';
import { lowered, OnItsWay } from './on-its-way';

const sheetOf = (inside: RefObject<HTMLElement | null>) => inside.current?.closest<HTMLElement>('.frame-page') ?? null;

/** `inside`: something the sheet holds; `screen`: which of its screens is shown. */
export function useSheetRises(inside: RefObject<HTMLElement | null>, screen: string): void {
  const shown = useRef(screen);
  const way = useRef(new OnItsWay());
  // The screen before is still drawn while the next one is made.
  const was = shown.current === screen ? 0 : (sheetOf(inside)?.offsetHeight ?? 0);
  useLayoutEffect(() => {
    shown.current = screen;
    const sheet = sheetOf(inside);
    if (!sheet || was === 0 || sheet.offsetHeight <= was || !canAnimate(sheet)) return;
    way.current.go(sheet.offsetHeight - was, (going) => {
      const options = { duration: going.duration };
      return [
        sheet.animate(going.frames(lowered), options),
        // Over what comes up from behind it.
        ...[...sheet.querySelectorAll('.frame-last')].map((foot) => foot.animate(going.frames((px) => ({ ...lowered(-px), zIndex: 1 })), options)),
      ];
    });
  }, [screen]);
  useLayoutEffect(() => () => way.current.stop(), []);
}
