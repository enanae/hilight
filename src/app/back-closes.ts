/**
 * The phone's back gesture (Android's swipe from the edge, or its back button), the browser's back button and a
 * trackpad's swipe back go one step at a time, as in an installed app, instead of leaving HiLight (round E, story
 * CF8): from a word's entry back to the list, from the list back to the book. Each open surface, and each step
 * inside one, is a layer with one history entry of the app's own on top of the history; going back pops the top
 * entry and closes the top layer. A layer closed any other way (Close, a swipe, Escape) takes its entry off again,
 * so the history holds no stale steps.
 */
import { useEffect, useRef } from 'preact/hooks';

const MARK = 'hilight-open';

interface Layer {
  close(): void;
}

/** The open layers, bottom first: the history entry at depth n (1-based) belongs to layers[n - 1]. */
const layers: Layer[] = [];
/** Entries the app is taking off itself: the popstate that follows is not the reader's back. */
let goingBack = 0;
let syncPending = false;

/** How many of the app's entries the history's current entry stands on: 0 when it is not one of them. */
function depthNow(): number {
  const state = history.state as { [MARK]?: boolean; depth?: number } | null;
  return state?.[MARK] === true ? (state.depth ?? 1) : 0;
}

function onPopState(): void {
  if (goingBack > 0) {
    goingBack -= 1;
    return;
  }
  const depth = depthNow();
  // Closed from the top down, so that a step closes before the place it is in.
  while (layers.length > depth) layers.pop()!.close();
}

/** After layers closed some other way, take their entries off in one go. */
function syncHistory(): void {
  if (syncPending) return;
  syncPending = true;
  queueMicrotask(() => {
    syncPending = false;
    // A page already gone (a test's teardown) has no history to take entries off.
    if (typeof history === 'undefined') return;
    const extra = depthNow() - layers.length;
    if (extra <= 0) return;
    goingBack += 1;
    history.go(-extra);
  });
}

let listening = false;

function openLayer(layer: Layer): void {
  // Listened to for good: an entry taken off by syncHistory still sends its popstate after the last layer closed.
  if (!listening) window.addEventListener('popstate', onPopState);
  listening = true;
  layers.push(layer);
  // A layer that closed in this same moment (Help giving way to Settings) left its entry, not yet taken off: this one
  // takes it over instead of standing on it.
  if (depthNow() >= layers.length) history.replaceState({ [MARK]: true, depth: layers.length }, '');
  else history.pushState({ [MARK]: true, depth: layers.length }, '');
}

function closedElsewhere(layer: Layer): void {
  const at = layers.indexOf(layer);
  if (at < 0) return;
  // Steps opened inside it go with it.
  layers.length = at;
  syncHistory();
}

/** A computer's screen (frame-place.ts, COLUMN_QUERY): kept here so that this module imports nothing of the app's. */
const wideScreen = () => typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 601px) and (min-height: 501px)').matches;

/** While `open`, a step back closes it (`close` is read when that happens). */
export function useBackCloses(open: boolean, close: () => void): void {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    // On a computer the browser's Back leaves HiLight, as on any web page; Escape is the one step there (CF8).
    if (!open || wideScreen()) return;
    let wentBack = false;
    const layer: Layer = {
      close: () => {
        wentBack = true;
        latest.current();
      },
    };
    openLayer(layer);
    return () => {
      if (!wentBack) closedElsewhere(layer);
    };
  }, [open]);
}

/** For the unit tests: forget every layer. */
export function resetBackLayers(): void {
  layers.length = 0;
  goingBack = 0;
}
