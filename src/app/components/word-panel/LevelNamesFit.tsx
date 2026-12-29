/**
 * Whether the levels' names fit on the buttons of a level row: they are laid out unseen, in the smallest letters a row
 * uses and in cells as wide as the row's, and read again whenever the row or the text changes size. No name may be cut
 * or take a third line.
 */
import type { JSX } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

interface Props {
  names: readonly string[];
  /** How many buttons share the row, Ignore among them where it is one. */
  cells: number;
  onFit(fits: boolean): void;
}

export function LevelNamesFit({ names, cells, onFit }: Props): JSX.Element {
  const box = useRef<HTMLSpanElement>(null);
  const written = names.join('\n');
  useLayoutEffect(() => {
    if (!box.current || typeof ResizeObserver !== 'function') return;
    const drawn = [...box.current.children];
    // The observer's first call comes before the row is painted; read here, the sizes would force a layout of the page.
    const observer = new ResizeObserver(() => onFit(drawn.every((name) => name.scrollWidth <= name.clientWidth && name.scrollHeight <= name.clientHeight)));
    for (const name of drawn) observer.observe(name);
    return () => observer.disconnect();
  }, [written, cells]);
  return (
    <span ref={box} class="level-names-fit" style={{ '--cells': cells }} aria-hidden="true">
      {names.map((name, i) => (
        <span key={i}>{name}</span>
      ))}
    </span>
  );
}
