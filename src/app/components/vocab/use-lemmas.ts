/**
 * The dictionary forms of the saved words, for Vocabulary's rows: the cached ones are loaded when the panel opens, and
 * the missing ones are fetched for the rows on screen, a few at a time, at most LEMMA_BUDGET a visit.
 */
import type { RefObject } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { fetchLemmas } from '../../../dictionary/lookup';
import { getLemmas, putLemmas } from '../../../vocab/db';
import { vocabulary } from '../../../vocab/vocabulary';
import { forms } from '../../../phrases/forms';
import { ROW_DWELL_MS } from './meaning';
import { whenIdle } from '../../../browser-turns';
import { deviceSaysOffline } from '../../../dictionary/network';

/** The most dictionary forms looked up in one visit of the panel, and how many at a time (the dictionary refuses bursts). */
const LEMMA_BUDGET = 30;
const LEMMA_BATCH = 2;

export interface Lemmas {
  /** Each word's dictionary form, or null when the dictionary has none. */
  lemmas: ReadonlyMap<string, string | null>;
  /** The cached forms have been read. */
  loaded: boolean;
  /** They have been read at this opening or an earlier one: the rows are joined as they will stay. */
  known: boolean;
}

export function useLemmas(open: boolean, lang: string, panelElement: RefObject<HTMLElement | null>): Lemmas {
  const [lemmas, setLemmas] = useState<ReadonlyMap<string, string | null>>(new Map());
  const [loaded, setLoaded] = useState(false);
  const lemmasNow = useRef(lemmas);
  lemmasNow.current = lemmas;
  /** The language the forms in `lemmas` are of. */
  const lemmasOf = useRef(lang);
  const readFor = useRef<string | null>(null);

  useEffect(() => {
    setLoaded(false);
    if (!open) return;
    let stale = false;
    // A new map, even an empty one, groups the whole list again (VocabPanel): kept when nothing in it changes. Another
    // language's forms are let go at once; the same language's stay until the cache is read, since emptied at each
    // opening they grouped the whole list twice before it was drawn (4,000 words, 21 Dec 2026).
    if (lemmasOf.current !== lang) setLemmas(keptUnlessChanged(new Map()));
    lemmasOf.current = lang;
    getLemmas(lang)
      .catch(() => new Map<string, string | null>())
      .then((cached) => {
        if (stale) return;
        setLemmas(keptUnlessChanged(cached));
        readFor.current = lang;
        setLoaded(true);
      });
    return () => void (stale = true);
  }, [open, lang]);

  // Stopped when the panel closes.
  useEffect(() => {
    if (!open || !loaded) return;
    const root = panelElement.current?.querySelector<HTMLElement>('.vocab-scroll');
    if (!root) return;
    const controller = new AbortController();
    const asked = new Set<string>();
    const queue: string[] = [];
    let running = false;
    let spent = 0;
    const pump = async () => {
      if (running) return;
      running = true;
      while (queue.length > 0 && spent < LEMMA_BUDGET && !controller.signal.aborted && !deviceSaysOffline()) {
        const batch = queue.splice(0, Math.min(LEMMA_BATCH, LEMMA_BUDGET - spent));
        spent += batch.length;
        const found = await fetchLemmas(lang, batch, { signal: controller.signal }).catch(() => new Map<string, string | null>());
        if (controller.signal.aborted) break;
        if (found.size === 0) continue;
        putLemmas(lang, found).catch(() => {});
        for (const [word, lemma] of found) arrived.set(word, lemma);
      }
      running = false;
      takeArrived();
    };
    // The forms found are taken in together, once none is left to look up and the page is idle: each taking groups the
    // whole list again, which held the keys typed in the search when it came between them, and taken as each pair
    // arrived it grouped a list of 4,000 words four times in the first seconds of scrolling it (0.5 s each on a phone
    // 4x slower, 23 Dec 2026).
    const arrived = new Map<string, string | null>();
    let taking = false;
    const takeArrived = () => {
      if (arrived.size === 0 || taking) return;
      taking = true;
      void whenIdle().then(() => {
        taking = false;
        if (controller.signal.aborted) return;
        const taken = new Map(arrived);
        arrived.clear();
        // The saved levels follow the forms found (vocabulary.ts).
        for (const [word, lemma] of taken) if (lemma) forms.learn(lang, word, lemma);
        setLemmas((current) => keptUnlessChanged(new Map([...current, ...taken]))(current));
      });
    };
    const want = (row: Element) => {
      const word = (row as HTMLElement).dataset.word;
      if (!word || asked.has(word) || lemmasNow.current.has(word) || vocabulary.level(lang, word) === 0) return;
      asked.add(word);
      queue.push(word);
    };
    const rows = () => root.querySelectorAll('.vb-row[data-word]');
    if (typeof IntersectionObserver === 'undefined') {
      // No way to tell what is on screen: the first rows.
      [...rows()].slice(0, LEMMA_BUDGET).forEach(want);
      void pump();
      return () => controller.abort();
    }
    // A row is asked for once it has stayed on screen a moment (ROW_DWELL_MS), so that rows flicked past are not.
    const dwelling = new Map<Element, ReturnType<typeof setTimeout>>();
    const seen = new IntersectionObserver(
      (entries) => {
        for (const item of entries) {
          clearTimeout(dwelling.get(item.target));
          dwelling.delete(item.target);
          if (!item.isIntersecting) continue;
          dwelling.set(
            item.target,
            setTimeout(() => {
              dwelling.delete(item.target);
              want(item.target);
              void pump();
            }, ROW_DWELL_MS),
          );
        }
      },
      { root },
    );
    const watched = new WeakSet<Element>();
    const watch = () => {
      for (const row of rows()) {
        if (watched.has(row)) continue;
        watched.add(row);
        seen.observe(row);
      }
    };
    watch();
    // Rows added later (another filter, "Show more") are watched too.
    const added = new MutationObserver(watch);
    added.observe(root, { childList: true, subtree: true });
    return () => {
      controller.abort();
      for (const timer of dwelling.values()) clearTimeout(timer);
      seen.disconnect();
      added.disconnect();
    };
  }, [open, lang, loaded]);

  return { lemmas, loaded, known: readFor.current === lang };
}

/** A state update to `next` that keeps the current map when it holds the same forms, so that nothing is grouped again. */
function keptUnlessChanged(next: ReadonlyMap<string, string | null>) {
  return (current: ReadonlyMap<string, string | null>): ReadonlyMap<string, string | null> => (sameForms(current, next) ? current : next);
}

function sameForms(a: ReadonlyMap<string, string | null>, b: ReadonlyMap<string, string | null>): boolean {
  if (a.size !== b.size) return false;
  for (const [word, lemma] of a) if (b.get(word) !== lemma || !b.has(word)) return false;
  return true;
}
