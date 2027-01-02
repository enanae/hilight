import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import type { PartId } from '../../../../word-panel/parts';
import { endGlide, glideThrough, topAtRest } from '../../../../glide';
import { isChangingPanel } from '../../../own-word-panel';
import { Icon } from '../../Icon';
import { SCROLLS_ITSELF } from '../../popup-place';
import { below, bringIntoSight, showWhatIsHidden } from './on-panel';

/** How much of what was in sight stays there, so that the reader sees where to read on. */
const KEPT = 48;

interface ScrollsInPanelProps {
  word: string;
  opened: PartId | null;
  underMore: PartId | null;
  onResize(): void;
  children: ComponentChildren;
}

/**
 * What is read under the word scrolls in the panel when there is much of it, so that the text of the book keeps its room
 * and every button stays in sight. A button at the lower edge says that there is more, and scrolls to it. Another `word`
 * begins at the top, and so does the panel when the reader has finished editing it.
 *
 * What a button has `opened` comes last, so on a full panel it is out of sight: the panel scrolls to it, and back when it is
 * closed. A text that arrives later does not push it away while the reader has not scrolled. What is opened `underMore`
 * comes above its button, which stays under the finger.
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
  const isEdited = isChangingPanel();
  const bringOpened = () => {
    const scrolling = box.current!;
    glideThrough(scrolling, () => bringIntoSight(scrolling.closest('.hl-popup')!, inside.current!.lastElementChild!));
    isLeftToUs.current = true;
  };
  const keepFoot = () => void (box.current!.scrollTop += below(box.current!) - hidden.current);
  const resized = useRef(onResize);
  resized.current = () => {
    // A text that arrives makes it longer.
    if (!isEdited && below(box.current!) !== hidden.current) {
      if (underMore) keepFoot();
      else if (opened && isLeftToUs.current) bringOpened();
    }
    look();
    onResize();
  };
  const drawn = useRef<{ word: string; opened: PartId | null; isEdited: boolean } | null>(null);
  /** Where the reader was before something was opened. */
  const readAt = useRef(0);
  /** What was opened is kept in sight until the reader scrolls, or presses something that is read. */
  const isLeftToUs = useRef(false);
  const takeOver = () => void (isLeftToUs.current = false);
  useLayoutEffect(() => {
    const scrolling = box.current!;
    const was = drawn.current;
    drawn.current = { word, opened, isEdited };
    if (was?.word !== word || (was.isEdited && !isEdited)) {
      endGlide(scrolling);
      scrolling.scrollTop = 0;
      readAt.current = 0;
      takeOver();
    } else if (opened === was.opened) {
      if (!isEdited) keepFoot();
    } else if (opened) {
      if (!was.opened) readAt.current = topAtRest(scrolling);
      bringOpened();
    } else {
      glideThrough(scrolling, () => void (scrolling.scrollTop = readAt.current));
    }
  }, [word, isEdited, opened, underMore]);
  useEffect(() => {
    const watcher = new ResizeObserver(() => resized.current());
    // Its own height is on its way while the levels are, and its frame's is not.
    watcher.observe(box.current!.parentElement!);
    watcher.observe(inside.current!);
    return () => watcher.disconnect();
  }, []);
  return (
    <div class="own-panel-scrolls" data-below="nothing" onPointerDownCapture={takeOver} onFocusCapture={takeOver} onWheel={takeOver} onClickCapture={takeOver} onClick={(event) => event.stopPropagation()}>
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
