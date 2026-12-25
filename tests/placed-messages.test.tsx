import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlacedMessage } from '../src/app/components/PlacedMessage';
import { dismissToast, placedMessage, READ_BEFORE_STEP_MS, sayErrorInPlace, showNotice, showUndo, stepTaken, toasts } from '../src/app/state';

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

  it('keeps a long account behind Details, opened and closed in place (nightly clutter review, 16 Dec)', () => {
    showUndo('Added from the backup: 4,000 words.', async () => {}, { place: 'copies', key: 'copy' }, undefined, undefined, 'Added from the backup: 4,000 words in 1 language and 120 phrases.');
    const { container } = render(<PlacedMessage place="copies" itemKey="copy" />);
    expect(container.textContent).toContain('Added from the backup: 4,000 words.');
    expect(container.textContent).not.toContain('120 phrases');
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    expect(container.textContent).toContain('120 phrases');
    fireEvent.click(screen.getByRole('button', { name: 'Hide details' }));
    expect(container.textContent).not.toContain('120 phrases');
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

  it('stays through a press that began before it could be read, and goes with the next one', () => {
    showNotice('All your changes are saved now.');
    const came = toasts.value[0]?.at ?? 0;
    // The finger was already on its way when the message came (the word panel's own lookup found room).
    stepTaken(came + READ_BEFORE_STEP_MS - 1);
    expect(toasts.value.map((toast) => toast.message)).toEqual(['All your changes are saved now.']);
    stepTaken(came + READ_BEFORE_STEP_MS + 1);
    expect(toasts.value).toEqual([]);
  });

  it('is asked for by every action MA4 lists: none of them can still raise a toast', () => {
    // Each action that says what it did in its own place passes that place to showUndo.
    const placed = {
      'app/shelf.ts': ["place: 'shelf-row'"],
      'app/actions.ts': ["place: 'practice-card'"],
      'app/mark-chapter.ts': ['markChapterKnown(atEnd'],
      'app/word-levels.ts': ["place: 'level-list'"],
      'app/give-back-levels.ts': ["place: 'what-changed'"],
      'app/join-words.ts': ["place: 'what-changed'"],
      'app/noun-readings.ts': ["place: 'what-changed'"],
      'app/fold-patterns.ts': ["place: 'what-changed'"],
      'app/joined-back.ts': ["place: 'what-changed'"],
      'app/thai-words-apart.ts': ["place: 'what-changed'"],
      'app/moved-on-reopening.ts': ["place: 'what-changed'"],
      'app/components/practice/DefinitionsSheet.tsx': ["place: 'practice-card'"],
      'app/analysers.ts': ["place: 'setting'"],
      'app/restore-backup.ts': ['showUndo(said.message, async () => {', '}, at, undefined, undefined, said.detail);'],
      'app/corrections.ts': ["place: 'corrections'"],
      'app/chapter-end.tsx': ["place: 'mark-rest'"],
      'app/forget-words.ts': ["{ place: 'data', key: "],
      'app/components/settings/MarksTab.tsx': ["{ place: 'level-list', key: 'reset' }"],
      'app/components/sort/RoundMarkRest.tsx': ['place: "mark-rest"'],
    } as const;
    const sources = import.meta.glob<string>('../src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });
    const source = (file: string) => sources[`../src/${file}`] ?? '';
    for (const [file, needles] of Object.entries(placed)) {
      for (const needle of needles) expect(source(file), `${file} should contain ${needle}`).toContain(needle);
    }
    // And no other file calls showUndo without being looked at here.
    const callers = Object.entries(sources)
      .filter(([path, text]) => /\bshowUndo\(/.test(text) && !path.endsWith('/offer-undo.ts'))
      .map(([path]) => path.replace('../src/', ''));
    // Words read past (R19 Q4) are marked on the page itself, with no card or row of their own: a toast.
    // Practice's "Move all up a level" (R21 D) is said in the same message line above Practice's band, named with its count.
    const known = new Set([...Object.keys(placed), 'app/word-mode.ts', 'app/components/VocabPanel.tsx', 'app/read-past.ts', 'app/components/practice/SessionEnd.tsx']);
    expect(callers.filter((file) => !known.has(file))).toEqual([]);
  });
});
