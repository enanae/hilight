import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from '../../Icon';
import { SCROLLS_ITSELF } from '../../popup-place';

/** Less than a line under the edge is no more to read. */
const LINE = 12;
/** In a card with less room than this the button would cover most of what there is to read; the scroll bar says it there. */
const LEAST_WITH_BUTTON = 96;
/** How much of what was in sight stays there, so that the reader sees where to read on. */
const KEPT = 48;

/**
 * What is read under the word scrolls in the panel when there is much of it, so that the text of the book keeps its room
 * and every button stays in sight. A button at the lower edge says that there is more, and scrolls to it.
 */
export function ScrollsInPanel({ onResize, children }: { onResize(): void; children: ComponentChildren }): JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const inside = useRef<HTMLDivElement>(null);
  const [hasMore, setHasMore] = useState(false);
  const look = () => {
    const el = box.current;
    if (el) setHasMore(el.clientHeight >= LEAST_WITH_BUTTON && el.scrollHeight - el.clientHeight - el.scrollTop > LINE);
  };
  const resized = useRef(onResize);
  resized.current = onResize;
  useEffect(() => {
    const watcher = new ResizeObserver(() => {
      resized.current();
      look();
    });
    watcher.observe(box.current!);
    watcher.observe(inside.current!);
    return () => watcher.disconnect();
  }, []);
  return (
    <div class="own-panel-scrolls" onClick={(event) => event.stopPropagation()}>
      <div ref={box} class="own-panel-info" {...{ [SCROLLS_ITSELF]: true }} onScroll={look}>
        <div ref={inside}>{children}</div>
      </div>
      {hasMore && (
        <button type="button" class="own-panel-below" onClick={() => box.current?.scrollBy({ top: box.current.clientHeight - KEPT })}>
          Scroll down to see the rest of the panel
          <Icon name="chevron-down" />
        </button>
      )}
    </div>
  );
}
