/** Takes Vocabulary's list where it should be: where the reader left it, at a word gone to, at a letter typed; and draws more rows as they are neared. */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import type { Book } from '../../../types';
import { say } from '../../announce';
import type { Filter } from './empty-list';
import { PAGE, ROWS_ABOVE, type ListPosition } from './list-position';
import { neverMarked } from './never-marked';
import { useFocusedRowDrawn } from './use-held-rows';
import type { ListChoices } from './use-list-choices';
import type { ListedRows } from './use-listed-rows';

interface ListScroll {
  open: boolean;
  book: Book | null;
  lang: string;
  /** The rows are all known: the book is read and the dictionary forms are loaded. */
  settled: boolean;
  /** The reader is on a word's or a phrase's page, or choosing words, not in the list. */
  elsewhere: boolean;
  /** Chooses the word the list opens on (use-sought-word.ts). */
  begin(): void;
}

export function useListScroll({ open, book, lang, settled, elsewhere, begin }: ListScroll, choices: ListChoices, position: ListPosition, { view, groups, shown, foldedQuery, foldOf, foldsOfRow }: ListedRows) {
  const { kind, showingPhrases, search, filter, setFilter, chosenOrder, jumping } = choices;
  const { limit, setLimit, from, setFrom, goingTo, setGoingTo, focused, setFocused, setCameBackTo, listScroll, leftAt, returningTo, seeking, seekMarks, wasOpen } = position;
  const { held: earlierHeld, moved: listMoved } = position.earlierHeld;
  const narrowed = `${choices.markedFilter ?? ''}|${choices.notesOnly}|${choices.everyBook}|${choices.shownList?.id ?? ''}`;
  // The panel stays mounted while closed, and Words and Phrases share one scroller: each opening, and each switch
  // between the two, starts the list at its top, title in view (R21: graham-19, stefan-12, rosa-15). The word looked
  // at last, or a phrase pointed at, then brings its row into view from there.
  // Opened again on the same book, the list is where the reader left it (motion round 11, 1C): its rows, and the
  // place among them. Only a word pointed at in the book takes it elsewhere (the seek below).
  useLayoutEffect(() => {
    const opening = open && !wasOpen.current;
    wasOpen.current = open;
    const scroller = listScroll.current;
    if (!open || !scroller) return;
    const left = leftAt.current;
    if (opening && left && left.book === book && left.lang === lang && left.kind === kind && left.filter === filter && left.order === chosenOrder && left.narrowed === narrowed) {
      returningTo.current = left.top;
      setLimit(left.limit);
      scroller.scrollTop = left.top;
      return;
    }
    returningTo.current = null;
    scroller.scrollTop = 0;
  }, [open, book, lang, kind]);
  // Once it is known whether the list goes back to where it was left, and before the first picture.
  useLayoutEffect(begin, [open, book, lang]);
  useLayoutEffect(() => {
    if (!open || goingTo === null || showingPhrases) return;
    const at = groups.findIndex((group) => group.key === goingTo || group.words.some((w) => w.word === goingTo));
    if (at < 0) {
      // A word pointed at in the book that the level filter hides is found among all of them (not so on opening:
      // a filter chosen to open the list keeps).
      if (seeking.current === goingTo) {
        // A word the same click marks (a laptop click with Vocabulary open) is listed once its mark is there: until
        // then it looks never marked, and the list was turned to the Unknown filter the reader had not chosen.
        if (seekMarks.current && neverMarked(lang, goingTo)) return;
        // A word never marked is listed behind the Unknown filter (R19 Q2).
        const unmarked = neverMarked(lang, goingTo);
        // The rows are read afresh, so that a word marked by the same click is listed where it now belongs.
        const seekIn = (value: Filter) => {
          shown.forget();
          setFilter(value);
        };
        if (filter === 'all' && unmarked && view.unmarked > 0) return seekIn(0);
        if (filter !== 'all' && !(filter === 0 && unmarked)) return seekIn('all');
      }
      if (settled) setGoingTo(null);
      return;
    }
    const key = groups[at]!.key;
    // Only the rows around the word are drawn, the rows before it behind Show earlier (use-held-rows.ts).
    const start = Math.max(0, at - ROWS_ABOVE);
    if (at >= limit || at < from) return void ((earlierHeld.current = start > 0), setFrom(start), setLimit(start + PAGE));
    const scroller = listScroll.current;
    const rows = [...(scroller?.querySelectorAll<HTMLElement>('.vb-row') ?? [])];
    const row = rows.find((r) => r.dataset.key === key);
    if (scroller && row && seeking.current !== goingTo && row.getBoundingClientRect().bottom - scroller.getBoundingClientRect().top + scroller.scrollTop <= scroller.clientHeight) {
      // On opening, a row already on the first screen leaves the list at its top, title in view (R19 Q2).
      scroller.scrollTop = 0;
    } else if (scroller && row) {
      const first = rows[Math.max(0, rows.indexOf(row) - ROWS_ABOVE)] ?? row;
      // The day's heading sticks at the top of the list: the row comes below it, not under it.
      const heading = first.closest('.vt-day')?.querySelector<HTMLElement>('.vt-day-head')?.offsetHeight ?? 0;
      const firstTop = first.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
      scroller.scrollTop = Math.max(0, firstTop - heading);
    }
    if (seeking.current === goingTo) setFocused(key);
    if (settled) setGoingTo(null);
  }, [open, goingTo, groups, filter, limit, settled, showingPhrases, view.unmarked]);

  useFocusedRowDrawn({ open: open && !showingPhrases, rows: groups, focused, seeking: goingTo !== null, first: view.lead.length, from, limit }, setGoingTo);
  // Back where the reader left it: again as rows arrive, until the list reaches that place or is fully read.
  useLayoutEffect(() => {
    const scroller = listScroll.current;
    const to = returningTo.current;
    if (!open || to === null || !scroller) return;
    scroller.scrollTop = to;
    if (settled && (scroller.scrollTop >= to - 1 || scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1)) returningTo.current = null;
  }, [open, groups, limit, settled]);
  // A to Z goes where the search says (jumping): the first word that starts with it, else the word after where it would
  // stand. Its row comes a few rows below the top, the rows before it behind Show earlier, so a jump to "z" does not
  // draw 19,000 rows; the row the keys are on is the word found.
  const jumpCollator = useMemo(() => new Intl.Collator(lang), [lang]);
  const jumpedTo = useMemo(() => {
    if (!jumping || foldedQuery === '') return null;
    const starts = groups.findIndex((group) => foldsOfRow(group).some((folded) => folded.startsWith(foldedQuery)));
    if (starts >= 0) return { at: starts, found: true };
    const after = groups.findIndex((group) => jumpCollator.compare(foldOf(group.key), foldedQuery) > 0);
    return { at: after >= 0 ? after : Math.max(0, groups.length - 1), found: false };
  }, [jumping, foldedQuery, groups]);
  useLayoutEffect(() => {
    if (!open || jumpedTo === null || groups.length === 0) return;
    const start = Math.max(0, jumpedTo.at - ROWS_ABOVE);
    setFrom(start);
    setLimit(start + PAGE);
    // The word found wears the soft fill of a row come back to (not the keys' focus, which would take the typing).
    setCameBackTo(jumpedTo.found ? groups[jumpedTo.at]!.key : null);
    say(jumpedTo.found ? `The list moved to ${groups[jumpedTo.at]!.key}.` : `No word starts with ${search.trim()}. The list moved to the nearest word, ${groups[jumpedTo.at]!.key}.`);
  }, [open, jumpedTo]);

  // Show earlier (after a jump): the rows above come back, and the rows on screen stay where they were.
  const showEarlier = useRef<HTMLButtonElement>(null);
  const keptRow = useRef<{ key: string; top: number } | null>(null);
  const earlier = () => {
    const scroller = listScroll.current;
    const first = scroller?.querySelector<HTMLElement>('.vocab-list .vb-row');
    if (scroller && first?.dataset.key) keptRow.current = { key: first.dataset.key, top: first.getBoundingClientRect().top };
    setFrom((now) => Math.max(0, now - PAGE));
  };
  useLayoutEffect(() => {
    const kept = keptRow.current;
    const scroller = listScroll.current;
    if (!kept || !scroller) return;
    keptRow.current = null;
    const row = [...scroller.querySelectorAll<HTMLElement>('.vocab-list .vb-row')].find((r) => r.dataset.key === kept.key);
    if (row) scroller.scrollTop += row.getBoundingClientRect().top - kept.top;
  }, [from]);
  useEffect(() => {
    const button = showEarlier.current;
    if (!open || from === 0 || !button || typeof IntersectionObserver === 'undefined') return;
    // Not while the reader types in the search: the rows above would push the field away under their fingers.
    const typing = () => document.activeElement?.classList.contains('vocab-search') === true;
    const near = new IntersectionObserver((seen) => seen.some((entry) => entry.isIntersecting) && !typing() && !earlierHeld.current && earlier(), { root: listScroll.current, rootMargin: '300px 0px 0px 0px' });
    near.observe(button);
    return () => near.disconnect();
  }, [open, from, listMoved]);

  /**
   * Draw the list's last rows, those before them behind Show earlier, for what comes under the list (the ignored
   * words). Scrolled to with the end not drawn, the list grew on the way there and pushed them out of view again.
   */
  const drawEnd = () => {
    if (groups.length <= limit) return;
    earlierHeld.current = true;
    setFrom(groups.length - ROWS_ABOVE);
    setLimit(groups.length);
  };

  /** The reader scrolls the list: remember where they are, and stop taking them back to where they were. */
  const onListScroll = () => {
    const scroller = listScroll.current;
    if (!open || !scroller || returningTo.current !== null) return;
    if (search !== '' || elsewhere) return;
    leftAt.current = { book, lang, kind, filter, order: chosenOrder, narrowed, limit, top: scroller.scrollTop };
  };

  // The list grows as the reader scrolls near its end (a long book's list took a dozen presses to reach it); "Show
  // more" stays for keys and screen readers.
  const showMore = useRef<HTMLButtonElement>(null);
  const more = groups.length > limit;
  useEffect(() => {
    const button = showMore.current;
    if (!open || !more || !button || typeof IntersectionObserver === 'undefined') return;
    const near = new IntersectionObserver((seen) => seen.some((entry) => entry.isIntersecting) && setLimit((now) => now + PAGE), {
      root: listScroll.current,
      rootMargin: '0px 0px 600px 0px',
    });
    near.observe(button);
    return () => near.disconnect();
  }, [open, more, limit, showingPhrases]);

  return { showEarlier, earlier, showMore, drawEnd, onListScroll };
}
