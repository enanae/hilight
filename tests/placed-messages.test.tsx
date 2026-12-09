import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlacedMessage } from '../src/app/components/PlacedMessage';
import { dismissToast, placedMessage, sayErrorInPlace, showUndo, stepTaken, toasts } from '../src/app/state';

beforeEach(() => {
  for (const toast of toasts.value) dismissToast(toast);
  placedMessage.value = null;
});
afterEach(cleanup);

describe('a message in the place it is about (round A, MA4)', () => {
  it('raises no toast when the action has a place', () => {
    showUndo('Marked 41 words Known.', async () => {}, { place: 'mark-rest', key: 'a' });
    expect(toasts.value).toEqual([]);
    expect(placedMessage.value?.message).toBe('Marked 41 words Known.');
  });

  it('shows only in its own place and key, with Undo that runs once and goes', async () => {
    const undo = vi.fn(async (): Promise<void> => {});
    showUndo('“casa” is now Known', undo, { place: 'vocab-row', key: 'casa' });
    render(
      <>
        <PlacedMessage place="vocab-row" itemKey="perro" />
        <PlacedMessage place="vocab-row" itemKey="casa" />
      </>,
    );
    expect(screen.getAllByText('“casa” is now Known')).toHaveLength(1);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    });
    expect(undo).toHaveBeenCalledTimes(1);
    expect(placedMessage.value).toBeNull();
  });

  it('goes with the next step, but an error in its place stays', () => {
    showUndo('Removed', async () => {}, { place: 'shelf-row', key: 'b' });
    stepTaken(Number.POSITIVE_INFINITY);
    expect(placedMessage.value).toBeNull();
    sayErrorInPlace('data', 'backup', 'Could not create the backup file.');
    stepTaken(Number.POSITIVE_INFINITY);
    expect(placedMessage.value?.error).toBe(true);
  });

  it('is asked for by every action MA4 lists: none of them can still raise a toast', () => {
    // Each action that says what it did in its own place passes that place to showUndo.
    const placed = {
      'app/actions.ts': ["place: 'shelf-row'", "place: 'practice-card'", 'markChapterKnown(atEnd'],
      'app/word-levels.ts': ["place: 'level-list'"],
      'app/give-back-levels.ts': ["place: 'what-changed'"],
      'app/join-words.ts': ["place: 'what-changed'"],
      'app/analysers.ts': ["place: 'setting'"],
      'app/backup.ts': ['showUndo(describeRestore(summary), async () => {', '}, at);'],
      'app/corrections.ts': ["place: 'corrections'"],
      'app/components/settings/BookCard.tsx': ["place: 'setting', key: CARD_KEY"],
      'app/chapter-end.tsx': ["place: 'mark-rest'"],
      'app/components/settings/DataPage.tsx': ["{ place: 'data', key: 'forget' }"],
      'app/components/sort/RoundMarkRest.tsx': ['place: "mark-rest"'],
    } as const;
    const sources = import.meta.glob<string>('../src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });
    const source = (file: string) => sources[`../src/${file}`] ?? '';
    for (const [file, needles] of Object.entries(placed)) {
      for (const needle of needles) expect(source(file), `${file} should contain ${needle}`).toContain(needle);
    }
    // And no other file calls showUndo without being looked at here.
    const callers = Object.entries(sources)
      .filter(([path, text]) => /\bshowUndo\(/.test(text) && !path.endsWith('/state.ts'))
      .map(([path]) => path.replace('../src/', ''));
    // Words read past (R19 Q4) are marked on the page itself, with no card or row of their own: a toast.
    // A word's level set by a click (R21 design A) gets the one message line above its bar: in the book, and on a
    // Vocabulary row's word, where the line sits above the list's band.
    // Practice's "Move all up a level" (R21 D) is said in the same message line above Practice's band, named with its count.
    const known = new Set([...Object.keys(placed), 'app/word-mode.ts', 'app/components/VocabPanel.tsx', 'app/read-past.ts', 'app/components/vocab/PanelWord.tsx', 'app/components/practice/SessionEnd.tsx']);
    expect(callers.filter((file) => !known.has(file))).toEqual([]);
  });
});
