/**
 * A browser test file starts from a new reader's settings (e2e/README.md). The files written before 7 Dec 2026 still
 * export `startsWithOldSettings = true` and start from the settings they were written for. New files copied that line
 * from old ones (4 more between 11 and 14 Dec), so the list below is closed: a file may leave it, but none may join it.
 * When an old file runs with a new reader's settings, drop its line there and its name here.
 */
import { describe, expect, it } from 'vitest';

/** Every browser test file's text, by its name ("menus.e2e.mjs"). */
const E2E_FILES: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../../e2e/*.e2e.mjs', { query: '?raw', import: 'default', eager: true })).map(([path, text]) => [
    path.replace('../../e2e/', ''),
    text,
  ]),
);
const OLD_SETTINGS = /^export const startsWithOldSettings = true/m;

/** The files that started from old settings on 14 Dec 2026. */
const STILL_ON_OLD_SETTINGS: ReadonlySet<string> = new Set([
  'a11y-fixes.e2e.mjs',
  'arabic-family.e2e.mjs',
  'arabic-vowels.e2e.mjs',
  'button-states.e2e.mjs',
  'chapter-end.e2e.mjs',
  'character-families.e2e.mjs',
  'close-and-frame.e2e.mjs',
  'contents-parts.e2e.mjs',
  'define-order.e2e.mjs',
  'desktop-column.e2e.mjs',
  'diary.e2e.mjs',
  'drag-motion.e2e.mjs',
  'drag-probe.e2e.mjs',
  'edge-files.e2e.mjs',
  'edge-phrases.e2e.mjs',
  'edge-rapid.e2e.mjs',
  'edge-surfaces.e2e.mjs',
  'edge-wordmode.e2e.mjs',
  'end-handles.e2e.mjs',
  'fit.e2e.mjs',
  'fix-stories.e2e.mjs',
  'fix-tab.e2e.mjs',
  'footline.e2e.mjs',
  'form-tables.e2e.mjs',
  'forms-follow-definition.e2e.mjs',
  'forms-join.e2e.mjs',
  'forms.e2e.mjs',
  'gesture-schemes.e2e.mjs',
  'headings.e2e.mjs',
  'help-looks.e2e.mjs',
  'hostile-books.e2e.mjs',
  'keyboard.e2e.mjs',
  'kiwi.e2e.mjs',
  'landscape.e2e.mjs',
  'large.e2e.mjs',
  'launch-fixes.e2e.mjs',
  'layout.e2e.mjs',
  'levels.e2e.mjs',
  'linked-word-back.e2e.mjs',
  'long-session.e2e.mjs',
  'lookups.e2e.mjs',
  'low-sheet.e2e.mjs',
  'marks.e2e.mjs',
  'menus.e2e.mjs',
  'messages-audit.e2e.mjs',
  'name-marking.e2e.mjs',
  'native-touch.e2e.mjs',
  'norwegian-practice.e2e.mjs',
  'notes.e2e.mjs',
  'opening.e2e.mjs',
  'phone-back.e2e.mjs',
  'phone-fixes.e2e.mjs',
  'phrase-definition.e2e.mjs',
  'phrase-panel.e2e.mjs',
  'phrases-chunks.e2e.mjs',
  'phrases-partial.e2e.mjs',
  'phrases-saved.e2e.mjs',
  'phrases.e2e.mjs',
  'place.e2e.mjs',
  'placement.e2e.mjs',
  'popup.e2e.mjs',
  'practice-asked-form.e2e.mjs',
  'practice-capital-word.e2e.mjs',
  'practice-choose.e2e.mjs',
  'practice-gap-punctuation.e2e.mjs',
  'practice-previous.e2e.mjs',
  'practice-row.e2e.mjs',
  'practice-shared-meaning.e2e.mjs',
  'practice-still.e2e.mjs',
  'practice.e2e.mjs',
  'press-in-place.e2e.mjs',
  'press-sweep.e2e.mjs',
  'probe-life-landpractice.e2e.mjs',
  'probe-rare-empty.e2e.mjs',
  'probe-rare-errors.e2e.mjs',
  'probe-rare-reload.e2e.mjs',
  'progress.e2e.mjs',
  'quick-mark.e2e.mjs',
  'r17-fixes.e2e.mjs',
  'r18-fixes.e2e.mjs',
  'r21-layout.e2e.mjs',
  'read-known.e2e.mjs',
  'read-past.e2e.mjs',
  'reader-fixes.e2e.mjs',
  'reading.e2e.mjs',
  'recall.e2e.mjs',
  'responsiveness.e2e.mjs',
  'ring.e2e.mjs',
  'rough-edges.e2e.mjs',
  'run.mjs',
  'sense-fit.e2e.mjs',
  'settings-return.e2e.mjs',
  'snag-fixes.e2e.mjs',
  'sort-ahead.e2e.mjs',
  'sort-first.e2e.mjs',
  'sort.e2e.mjs',
  'spanish-saturday.e2e.mjs',
  'start-screen.e2e.mjs',
  'step-chooser.e2e.mjs',
  'storage-full.e2e.mjs',
  'storage.e2e.mjs',
  'sudachi.e2e.mjs',
  'targeted-practice.e2e.mjs',
  'touch.e2e.mjs',
  'unknown-choice.e2e.mjs',
  'use-record.e2e.mjs',
  'usual-forms.e2e.mjs',
  'vocab-opening.e2e.mjs',
  'vocab-width.e2e.mjs',
  'waits.e2e.mjs',
  'word-page-one-scroll.e2e.mjs',
  'word-parts-fit.e2e.mjs',
  'wordmode.e2e.mjs',
]);

function filesOnOldSettings(): string[] {
  return Object.entries(E2E_FILES)
    .filter(([, text]) => OLD_SETTINGS.test(text))
    .map(([name]) => name);
}

describe('browser tests and old settings', () => {
  it('lets no new browser test file start from the old settings', () => {
    const newcomers = filesOnOldSettings().filter((name) => !STILL_ON_OLD_SETTINGS.has(name));
    expect(newcomers, 'Leave out `startsWithOldSettings`: a new file starts from a new reader\'s settings').toEqual([]);
  });
});
