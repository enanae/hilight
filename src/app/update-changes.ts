/** The What's new card's rows: what an update changed in the reader's words by itself. */
import { computed, effect, signal, untracked } from '@preact/signals';
import { undoneMessage } from './message-words';
import { showError, now, toasts } from './toasts';

/**
 * What HiLight changed in the reader's words by itself as an update's one-time work ran (forms listed under their
 * dictionary form, levels given back, phrases folded into their pattern...). Coming back after several updates, each
 * of these came on its own: one in the line, one on the What's new card, the line lying over the card, and each new
 * one taking the last one's place (Ane, 21 Dec 2026: "a lot of overlapping notices"). Now they are gathered, one row
 * each, on the one What's new card (WhatChanged.tsx), which shows once the work is done. A row stays until the card
 * is closed, never only until the next step: the reader reads it as a list.
 */
export interface UpdateChange {
  /** One row per key: the same change told again takes its row's place. */
  key: string;
  message: string;
  detail?: string;
  undo?: () => Promise<unknown>;
  /** A button other than Undo ("Show the words"). */
  action?: { label: string; run(): void };
  /** Undo was pressed: the row says it was taken back, with no button. */
  undone?: true;
}

export const updateChanges = signal<readonly UpdateChange[]>([]);

/** How long the card waits after the last row came, so that rows told one after another come in together. */
const UPDATE_SETTLE_MS = 600;
/** One-time work running now (asUpdateWork): the card waits for it. */
export const updateWork = signal(0);
/** No row came in the last UPDATE_SETTLE_MS. */
export const updateChangesSettled = signal(true);
let settleTimer: ReturnType<typeof setTimeout> | undefined;

function settleAfterChange(): void {
  updateChangesSettled.value = false;
  clearTimeout(settleTimer);
  settleTimer = setTimeout(() => (updateChangesSettled.value = true), UPDATE_SETTLE_MS);
}

/** Add a row to the What's new card, or replace the row with the same key. */
export function tellUpdateChange(change: UpdateChange): void {
  const others = updateChanges.peek().filter((row) => row.key !== change.key);
  updateChanges.value = [...others, change];
  settleAfterChange();
}

/**
 * The longest the card and the line's offers wait for one-time work. The work may wait on a download (a table of
 * forms of several MB on a slow phone network, or one that never answers): "HiLight closed unexpectedly" or "Reload
 * to update" must not wait with it. Rows that come later join the card.
 */
export const UPDATE_WORK_WAIT_MS = 8000;

/** Run `work` (an update's one-time work on the words) with the What's new card and the line's offers held back. */
export async function asUpdateWork<T>(work: () => Promise<T>): Promise<T> {
  updateWork.value++;
  let held = true;
  const letGo = () => {
    if (!held) return;
    held = false;
    updateWork.value--;
    settleAfterChange();
  };
  const cap = setTimeout(letGo, UPDATE_WORK_WAIT_MS);
  try {
    return await work();
  } finally {
    clearTimeout(cap);
    letGo();
  }
}

/** The What's new card is on screen (WhatChanged.tsx): the line's offers wait behind it. */
export const whatChangedOnScreen = signal(false);

/**
 * The card's rows are all there: no one-time work runs, and no row came in the last moment. A card already on screen
 * stays: a row that comes while it is up joins it, and the card does not go away and come back.
 */
export const updateChangesReady = computed(() => whatChangedOnScreen.value || (updateWork.value === 0 && updateChangesSettled.value));

/** Undo a row's change: the row stays, saying it was taken back. */
export function undoUpdateChange(change: UpdateChange): void {
  const undo = change.undo;
  if (!undo || change.undone) return;
  updateChanges.value = updateChanges.peek().map((row) => (row === change ? { key: row.key, message: undoneMessage(row.message), undone: true } : row));
  undo().catch((error: unknown) => {
    console.error('[hilight] undo failed:', error);
    showError('Could not undo that action. Please try again.');
  });
}

// The card closed: a notice that waited behind it shows from now, and lasts until the reader's next step after that.
let cardWasUp = false;
effect(() => {
  const up = whatChangedOnScreen.value;
  if (cardWasUp && !up) {
    const at = now();
    untracked(() => {
      if (toasts.peek().some((toast) => toast.kind === 'notice')) toasts.value = toasts.peek().map((toast) => (toast.kind === 'notice' ? { ...toast, at } : toast));
    });
  }
  cardWasUp = up;
});

/** The card was closed: its rows are told. */
export function updateChangesSeen(): void {
  if (updateChanges.peek().length > 0) updateChanges.value = [];
}
