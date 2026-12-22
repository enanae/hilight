/**
 * What an update changed in the reader's words is told on the one What's new card, one row each (Ane, 21 Dec 2026:
 * coming back after several updates showed "a lot of overlapping notices").
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { asUpdateWork, sayInPlace, showUndo, stepTaken, toasts, undoUpdateChange, updateChanges, updateChangesReady, updateChangesSeen } from '../src/app/state';

afterEach(() => {
  updateChangesSeen();
  toasts.value = [];
  vi.useRealTimers();
});

describe('the changes an update made', () => {
  it('are rows of the card, none taking the place of another, and a step leaves them', () => {
    showUndo('Levels given back.', async () => {}, { place: 'what-changed', key: 'es' });
    sayInPlace('what-changed', 'es-patterns', 'A phrase is now saved as its pattern.', async () => {});
    stepTaken(performance.now() + 10_000);
    expect(updateChanges.value.map((row) => row.message)).toEqual(['Levels given back.', 'A phrase is now saved as its pattern.']);
    expect(toasts.value).toEqual([]);
  });

  it('take a row’s place only when the same change is told again', () => {
    sayInPlace('what-changed', 'es', 'First.');
    sayInPlace('what-changed', 'es', 'Again.');
    expect(updateChanges.value.map((row) => row.message)).toEqual(['Again.']);
  });

  it('keep the row after Undo, saying it was taken back, with no button', async () => {
    const undo = vi.fn(async () => {});
    sayInPlace('what-changed', 'es', 'Forms joined.', undo);
    undoUpdateChange(updateChanges.value[0]!);
    expect(undo).toHaveBeenCalledOnce();
    expect(updateChanges.value).toEqual([{ key: 'es', message: 'Taken back: Forms joined.', undone: true }]);
    undoUpdateChange(updateChanges.value[0]!);
    expect(undo).toHaveBeenCalledOnce();
  });

  it('come together: the card waits while the work runs and a moment after the last row', async () => {
    vi.useFakeTimers();
    let finish!: () => void;
    const work = asUpdateWork(() => new Promise<void>((done) => (finish = done)));
    sayInPlace('what-changed', 'es', 'One.');
    expect(updateChangesReady.value).toBe(false);
    finish();
    await work;
    expect(updateChangesReady.value).toBe(false);
    vi.advanceTimersByTime(600);
    expect(updateChangesReady.value).toBe(true);
  });
});

describe('a notice that comes while the card is up', () => {
  it('waits behind the card through a step on it, and goes with the reader’s next step after it closed', async () => {
    const { showNotice, whatChangedOnScreen } = await import('../src/app/state');
    whatChangedOnScreen.value = true;
    showNotice('You are offline.');
    stepTaken(performance.now() + 10_000);
    expect(toasts.value.map((t) => t.message)).toEqual(['You are offline.']);
    whatChangedOnScreen.value = false;
    // The press that closed the card came just before: the notice now counts from the close.
    stepTaken(performance.now());
    expect(toasts.value.map((t) => t.message)).toEqual(['You are offline.']);
    stepTaken(performance.now() + 10_000);
    expect(toasts.value).toEqual([]);
  });
});
