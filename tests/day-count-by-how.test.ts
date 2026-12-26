// @vitest-environment node
// R21 B (graham-21): a day's count in Vocabulary splits the words marked one by one from those marked all at once.
import { describe, expect, it } from 'vitest';
import { countByHow } from '../src/vocab/recent';
import { bulkWordsByDay, type Sitting } from '../src/diary/sittings';
import { dayOf } from '../src/days';

describe("a day's count by how its words were marked (R21 B)", () => {
  it('counts the words marked all at once apart', () => {
    const bulk = new Set(['el', 'la', 'de']);
    expect(countByHow(['casa', 'el', 'la', 'de', 'reloj'], (w) => bulk.has(w))).toEqual({ oneByOne: 2, atOnce: 3 });
    expect(countByHow([], () => true)).toEqual({ oneByOne: 0, atOnce: 0 });
  });

  it("finds each day's bulk-marked words in the diary, for one language", () => {
    const monday = new Date(2026, 11, 7, 20).getTime();
    const tuesday = new Date(2026, 11, 8, 20).getTime();
    const sitting = (language: string, bulk: { at: number; words: string[] }[]) =>
      ({ id: language + bulk.length, language, book: 'b', title: 'B', start: monday, end: tuesday, startSection: 0, endSection: 0, words: [], bulk: bulk.map((m) => ({ ...m, level: 2 })) }) as Sitting;
    const days = bulkWordsByDay([sitting('es', [{ at: monday, words: ['el', 'la'] }, { at: tuesday, words: ['de'] }]), sitting('fr', [{ at: monday, words: ['le'] }])], 'es');
    expect([...days.get(dayOf(monday))!]).toEqual(['el', 'la']);
    expect([...days.get(dayOf(tuesday))!]).toEqual(['de']);
  });
});
