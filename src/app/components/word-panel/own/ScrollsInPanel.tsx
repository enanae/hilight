import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import type { PartId } from '../../../../word-panel/parts';
import { isChangingPanel } from '../../../own-word-panel';
import { Icon } from '../../Icon';
import { SCROLLS_ITSELF } from '../../popup-place';
import { scrollOnTheWay } from './moves-on-screen';
import { bringIntoSight, showWhatIsHidden } from './on-panel';

/** How much of what was in sight stays there, so that the reader sees where to read on. */
const KEPT = 48;

interface ScrollsInPanelProps {
  word: string;
  opened: PartId | null;
  underMore: PartId | null;
  onResize(): void;
  children: ComponentChildren;
}

/** px. How much there is under the lower edge. */
const below = ({ scrollHeight, clientHeight, scrollTop }: HTMLElement): number => scrollHeight - clientHeight - scrollTop;

/**
 * What is read under the word scrolls in the panel when there is much of it, so that the text of the book keeps its room
 * and every button stays in sight. A button at the lower edge says that there is more, and scrolls to it. Another `word`
 * begins at the top, and so does the panel when the reader has finished editing it.
 *
 * What a button has `opened` comes last, so on a full panel it is out of sight: the panel scrolls to it, and back when it is
 * closed. What is opened `underMore` comes above its button, which stays under the finger.
 *
 * What there is above and below is written on the element itself, before the next picture is drawn: drawn by Preact it came
 * one or two pictures late, and the button lay over the text (30 Dec 2026).
 */
export function ScrollsInPanel({ word, opened, underMore, onResize, children }: ScrollsInPanelProps): JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const inside = useRef<HTMLDivElement>(null);
  const hidden = useRef(0);
  const look = () => {
    if (!box.current) return;
    showWhatIsHidden(box.current);
    hidden.current = below(box.current);
  };
  const resized = useRef(onResize);
  resized.current = onResize;
  const isEdited = isChangingPanel();
  const drawn = useRef<{ word: string; opened: PartId | null; isEdited: boolean } | null>(null);
  /** Where the reader was before something was opened. */
  const readAt = useRef(0);
  useLayoutEffect(() => {
    const scrolling = box.current!;
    const { scrollTop } = scrolling;
    const was = drawn.current;
    drawn.current = { word, opened, isEdited };
    if (was?.word !== word || (was.isEdited && !isEdited)) {
      scrolling.scrollTop = 0;
      readAt.current = 0;
    } else if (opened === was.opened) {
      if (!isEdited) scrolling.scrollTop += below(scrolling) - hidden.current;
    } else if (opened) {
      if (!was.opened) readAt.current = scrollTop;
      scrollOnTheWay(scrolling, () => bringIntoSight(scrolling.closest('.hl-popup')!, inside.current!.lastElementChild!));
    } else {
      scrollOnTheWay(scrolling, () => void (scrolling.scrollTop = readAt.current));
    }
  }, [word, isEdited, opened, underMore]);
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
    <div class="own-panel-scrolls" data-below="nothing" onClick={(event) => event.stopPropagation()}>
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
