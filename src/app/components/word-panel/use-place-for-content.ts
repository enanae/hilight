import { useLayoutEffect, useRef } from 'preact/hooks';
import { wordTab } from '../../panel-state';
import { asSheet } from '../popup-place';
import type { OpenPanel } from './open-panel';
import type { PanelPlace } from './use-panel-place';
import { useMoreBelow } from './use-more-below';

/** Places the panel again as what it holds changes: another tab, a part that comes or goes, a definition that arrives. */
export function usePlaceForContent({ element, body, surface, placement, fixing, sheetHeight, lowFits, lowShown }: OpenPanel, { place, placeLatest }: PanelPlace, { waiting, keepWordClear, keepFoot, followTopEdge }: { waiting: boolean; keepWordClear(): void; keepFoot(): void; followTopEdge(): void }): void {
  // Each tab's sheet fits its own content (Ane, 6 Dec: a height grown on one tab stayed on the others). The tabs, the
  // levels and Close sit at the sheet's foot on the bottom of the screen, so they stay under the finger either way.
  const floorTab = useRef(wordTab.value);
  useLayoutEffect(() => {
    if (floorTab.current === wordTab.value) return;
    floorTab.current = wordTab.value;
    if (!placement?.sheet) return;
    place();
  }, [wordTab.value]);

  // The scrolling part starts at the top for every word and phrase, when the definition arrives after its
  // placeholder; staying on the word (marking it) keeps its place.
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [surface?.anchor, waiting]);
  /** The height of the parts that do not scroll when last seen, to place the sheet again when it changes. */
  const fixedSeen = useRef(0);
  // The parts that do not scroll change size (a state line comes, "Save as" goes, the header wraps): placed again,
  // so that the sheet grows for them and the scrolling part keeps its three lines.
  useLayoutEffect(() => {
    const el = element.current;
    if (!el || typeof ResizeObserver !== 'function') return;
    const parts = [...el.querySelectorAll<HTMLElement>(':scope > .hl-popup-head, :scope > .hl-popup-lead, :scope > .hl-popup-controls')];
    const observer = new ResizeObserver(() => {
      const height = parts.reduce((sum, part) => sum + part.getBoundingClientRect().height, 0);
      if (Math.abs(height - fixedSeen.current) < 0.5) return;
      fixedSeen.current = height;
      placeLatest();
    });
    for (const part of parts) observer.observe(part);
    return () => observer.disconnect();
  });
  // A card grows for its Fix and Forms tabs (fixGrowth): placed again when what the tab shows changes (a tool opens). So does the
  // page a phone's low word panel grew into, which is as tall as what its tab holds (keptPage): a family or a
  // definition that arrives after the tab opened grows it.
  // And the low panel, grown by what came into its line (a sentence's translation) with no render here: the word and its
  // line are kept in view above it (Ane, 10 Dec).
  useMoreBelow(body, () => {
    if (asSheet() ? lowFits && sheetHeight === 'large' && !lowShown : fixing) placeLatest();
    else if (!asSheet()) keepFoot();
    else if (lowShown) {
      keepWordClear();
      followTopEdge();
    }
  });
}
