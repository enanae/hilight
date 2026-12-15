// @vitest-environment node
/** Who marked a word (stories KW11, KW12): the app's changes, while the word keeps the level they gave it. */
import { describe, expect, it } from 'vitest';
import { indexChanges, markedByIn, type LevelsNow, type MarkedBy } from '../src/vocab/marked-by';
import { markedLineOf } from '../src/app/marked-line';
import type { ChangeRecord } from '../src/vocab/changes';
import type { Level } from '../src/types';

const DAY = 24 * 60 * 60 * 1000;
const AT = Date.UTC(2026, 11, 5, 12);

const record = (at: number, cause: ChangeRecord['cause'], words: [string, Level, Level][]): ChangeRecord => ({
  id: String(at),
  at,
  language: 'es',
  cause,
  words: words.map(([word, before, after]) => ({ word, before, after })),
});

function levels(words: Record<string, { level: Level; changed?: number }>): LevelsNow {
  return { level: (_, w) => words[w]?.level ?? 0, changedAt: (_, w) => words[w]?.changed };
}

describe('who marked a word', () => {
  const index = indexChanges([
    record(AT, { kind: 'read-past', book: 'El reloj' }, [['taller', 0, 5], ['pueblo', 0, 5]]),
    record(AT + DAY, { kind: 'copy', savedAt: Date.UTC(2026, 9, 13) }, [['casa', 1, 5]]),
    record(AT + 2 * DAY, { kind: 'forms', kept: 'set' }, [['pueblo', 5, 2]]),
  ]);

  it('names the app’s change while the word keeps its level and the reader has not set it since', () => {
    const now = levels({ taller: { level: 5, changed: AT }, casa: { level: 5, changed: Date.UTC(2026, 9, 12) }, pueblo: { level: 2, changed: AT + 2 * DAY } });
    expect(markedByIn(index, now, 'es', 'taller')).toMatchObject({ how: 'read-past', level: 5 });
    expect(markedByIn(index, now, 'es', 'casa')).toMatchObject({ how: 'copy', savedAt: Date.UTC(2026, 9, 13) });
    // Forms put together are not a way the app marks: the reader set that level.
    expect(markedByIn(index, now, 'es', 'pueblo')).toBeNull();
  });

  it('says nothing for a word the reader set since, or that has another level now', () => {
    expect(markedByIn(index, levels({ taller: { level: 5, changed: AT + DAY } }), 'es', 'taller')).toBeNull();
    expect(markedByIn(index, levels({ taller: { level: 3, changed: AT } }), 'es', 'taller')).toBeNull();
  });

  it('says it in one plain line', () => {
    expect(markedLineOf({ how: 'read-past', at: AT, level: 5 }, 'Known')).toBe('Known since 5 Dec. HiLight marked it when you turned the page.');
    expect(markedLineOf({ how: 'rest-of-chapter', at: AT, level: 5 }, 'Known')).toBe('Known since 5 Dec, when you marked the rest of the chapter Known.');
  });

  it('gives a word from a backup the date it had there, not the restore’s, and names no backup (R21 design A, graham-5)', () => {
    const restored: MarkedBy = { how: 'copy', at: AT, level: 1, savedAt: Date.UTC(2026, 9, 13) };
    expect(markedLineOf(restored, 'Learning', Date.UTC(2026, 10, 22))).toBe('Learning since 22 Nov.');
    // No date of its own in the backup: no line, rather than the day of the restore.
    expect(markedLineOf(restored, 'Learning')).toBeNull();
  });
});
