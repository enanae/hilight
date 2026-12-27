/**
 * The phone's back gesture (Android's swipe from the edge, or its back button), the browser's back button and a
 * trackpad's swipe back go one step at a time, as in an installed app, instead of leaving HiLight (round E, story
 * CF8): from a word's entry back to the list, from the list back to the book. Each open surface, and each step
 * inside one, is a layer with one history entry of the app's own on top of the history; going back pops the top
 * entry and closes the top layer. A layer closed any other way (Close, a swipe, Escape) takes an entry off again,
 * so the history holds no stale steps.
 */
import { useLayoutEffect, useRef } from 'preact/hooks';
import { COMPUTER_SCREEN, screenMatches } from '../screen-size';

const MARK = 'hilight-open';

interface Layer {
  close(): void;
}

/**
 * The open layers, oldest first: the history entry at depth n (1-based) belongs to layers[n - 1]. A layer is only
 * ever its own: closing one leaves the others open with their steps (a place opened from the menu outlives the menu).
 */
const layers: Layer[] = [];
/** A step back the app took itself is on its way: until its popstate comes, the history is not touched again. */
let goingBack = false;
let syncPending = false;
/** Entries left over from before a reload belong to the page that was: this page counts its own from where it began. */
let baseMarked = false;

/** How many of the app's entries the history's current entry stands on: 0 when it is not one of them. */
function depthNow(): number {
  const state = history.state as { [MARK]?: boolean; depth?: number } | null;
  return state?.[MARK] === true ? (state.depth ?? 1) : 0;
}

/** The state of the entry at `depth`; what else the current entry holds (tab-book.ts) goes along. */
const entry = (depth: number) => ({ ...(history.state as object | null), [MARK]: true, depth });

function onPopState(): void {
  if (goingBack) {
    goingBack = false;
  } else {
    // The reader's back: closed from the top down, so that a step closes before the place it is in.
    const depth = depthNow();
    while (layers.length > depth) layers.pop()!.close();
  }
  syncHistory();
}

/**
 * Make the history hold one entry per open layer, after whatever opened and closed in this moment has settled: a
 * layer that opened as another closed (Contents opened from the menu) takes over the closed one's entry. Steps back
 * never go below the entry the app began on, and only one is on its way at a time, so a quick open and close can
 * neither stack two steps back nor take the app's place off the history.
 */
function syncHistory(): void {
  if (syncPending) return;
  syncPending = true;
  queueMicrotask(() => {
    syncPending = false;
    // A page already gone (a test's teardown) has no history to change.
    if (typeof history === 'undefined' || goingBack) return;
    const depth = depthNow();
    if (depth > layers.length) {
      goingBack = true;
      history.go(layers.length - depth);
      return;
    }
    for (let next = depth + 1; next <= layers.length; next++) history.pushState(entry(next), '');
  });
}

function markBase(): void {
  if (baseMarked) return;
  baseMarked = true;
  if (depthNow() > 0) history.replaceState(entry(0), '');
}

let listening = false;

function openLayer(layer: Layer): void {
  // Listened to for good: a step back taken by syncHistory still sends its popstate after the last layer closed.
  if (!listening) window.addEventListener('popstate', onPopState);
  listening = true;
  markBase();
  layers.push(layer);
  syncHistory();
}

function closedElsewhere(layer: Layer): void {
  const at = layers.indexOf(layer);
  if (at < 0) return;
  layers.splice(at, 1);
  syncHistory();
}

/**
 * A computer: its screen, and no finger as the main way to point (screen-size.ts imports nothing, so this module still
 * imports nothing of the app's). A tablet's screen is as large, but it has the back gesture: told apart by
 * size alone, Back with a word open left HiLight for the tablet's home screen (Android emulator, 25 Dec 2026).
 */
const onAComputer = () => screenMatches(COMPUTER_SCREEN) && !screenMatches('(pointer: coarse)');

/**
 * While `open`, a step back closes it (`close` is read when that happens). `depth`: how many steps are open inside it, one
 * over the other, where one step back leaves the others open: each new depth waits for a step back of its own.
 */
export function useBackCloses(open: boolean, close: () => void, depth = 0): void {
  const latest = useRef(close);
  latest.current = close;
  // Before the browser draws: a dialog that takes the place of its "Loading" frame takes over the frame's entry. Counted a
  // moment later, the frame's step back was on its way already, and the reader's own Back went past it, out of HiLight.
  useLayoutEffect(() => {
    // On a computer the browser's Back leaves HiLight, as on any web page; Escape is the one step there (CF8).
    if (!open || onAComputer()) return;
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
  }, [open, depth]);
}
