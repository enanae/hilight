/** Where Vocabulary's bars sit on this screen: beside the list, above it, or by the thumb below it. */
import { useRef } from 'preact/hooks';
import type { RefObject } from 'preact';
import { smoothScroll } from '../../../reader/axis';
import { BARS_BESIDE_LIST, PHONE_UPRIGHT, useMediaQuery } from '../../use-media';
import { useCompactBar } from './use-fold';
import { useFoldingBars } from './use-folding-bars';

interface Options {
  open: boolean;
  listScroll: RefObject<HTMLElement | null>;
  choosing: boolean;
  search: string;
}

export function useBarPlaces({ open, listScroll, choosing, search }: Options) {
  // Wherever the bars sit above the list, phone or computer (VT17; Ane 8 Dec, laptop): the title row stays above
  // the list, and search, share line and order scroll away under it, so the list gets almost the whole panel.
  // In a window too short for that the bars sit beside the list instead (S5). While words are being chosen, the
  // choose bar stays above the list.
  const barsBeside = useMediaQuery(BARS_BESIDE_LIST);
  const inScroll = !barsBeside && !choosing;
  // A phone held upright: search and ⋯ sit at the bottom above the levels, Words / Phrases beside Close, where a thumb reaches them;
  // at the top they were out of reach of the hand holding the phone (ergonomics round 3, 9 Dec, study C). The order
  // stays at the top of the list, as a pick-one row, and scrolls away with it.
  const upright = useMediaQuery(PHONE_UPRIGHT);
  const searchBelow = upright && inScroll;
  // A search being typed keeps them in sight.
  const barsFolded = useFoldingBars(listScroll, open && searchBelow && search === '');
  const shortcuts = useRef<HTMLSpanElement>(null);
  const searchScrollsAway = inScroll && !searchBelow;
  useCompactBar(listScroll, shortcuts, searchScrollsAway);
  const goToSearch = () => {
    listScroll.current?.scrollTo({ top: 0, behavior: smoothScroll() });
    listScroll.current?.querySelector<HTMLInputElement>('.vocab-search')?.focus({ preventScroll: true });
  };
  return { inScroll, searchBelow, kindBesideTitle: !upright, barsFolded, shortcuts: searchScrollsAway ? shortcuts : null, goToSearch };
}
