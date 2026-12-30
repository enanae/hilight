import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { isChangingPanel } from '../../../own-word-panel';
import { Icon } from '../../Icon';
import { SCROLLS_ITSELF } from '../../popup-place';

/** Less than a line under the edge is no more to read. */
const LINE = 12;
/** With less room than this the button would cover most of what there is to read, so the last line only fades out there. */
const LEAST_WITH_BUTTON = 96;
/** How much of what was in sight stays there, so that the reader sees where to read on. */
const KEPT = 48;

/**
 * What is read under the word scrolls in the panel when there is much of it, so that the text of the book keeps its room
 * and every button stays in sight. A button at the lower edge says that there is more, and scrolls to it. Another `word`
 * begins at the top, and so does the panel when the reader has finished editing it.
 *
 * What there is above and below is written on the element itself, before the next picture is drawn: drawn by Preact it came
 * one or two pictures late, and the button lay over the text (30 Dec 2026).
 */
export function ScrollsInPanel({ word, onResize, children }: { word: string; onResize(): void; children: ComponentChildren }): JSX.Element {
  const frame = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const inside = useRef<HTMLDivElement>(null);
  const look = () => {
    const el = box.current;
    if (!el || !frame.current) return;
    const isAll = el.scrollHeight - el.clientHeight - el.scrollTop <= LINE;
    frame.current.dataset.below = isAll ? 'nothing' : el.clientHeight >= LEAST_WITH_BUTTON ? 'button' : 'fades';
    frame.current.toggleAttribute('data-more-above', el.scrollTop > 1);
  };
  const resized = useRef(onResize);
  resized.current = onResize;
  const isEdited = isChangingPanel();
  useLayoutEffect(() => {
    if (!isEdited) box.current!.scrollTop = 0;
  }, [word, isEdited]);
  useEffect(() => {
    const watcher = new ResizeObserver(() => {
      look();
      resized.current();
    });
    watcher.observe(box.current!);
    watcher.observe(inside.current!);
    return () => watcher.disconnect();
  }, []);
  return (
    <div ref={frame} class="own-panel-scrolls" data-below="nothing" onClick={(event) => event.stopPropagation()}>
      <div ref={box} class="own-panel-info" {...{ [SCROLLS_ITSELF]: true }} onScroll={look}>
        <div ref={inside}>{children}</div>
      </div>
      <button type="button" class="own-panel-below" aria-label="Scroll down to see more of the panel" onClick={() => box.current?.scrollBy({ top: box.current.clientHeight - KEPT })}>
        Scroll down to see more
        <Icon name="chevron-down" />
      </button>
    </div>
  );
}
