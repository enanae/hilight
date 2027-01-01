/**
 * Levels move from printed forms to their dictionary form, once that is known: when a language's words are read, when a
 * table of forms or a lookup tells which word a form belongs to, and when rows come in from a file.
 */
import { slicePauses } from '../reader/slices';
import type { Level, LevelMerge, VocabChange, WordLevel } from '../types';
import { joinLevels } from './join-levels';
import type { UnsavedChanges } from './unsaved-changes';
import type { WordForms } from './vocabulary';
import type { WordsInMemory } from './words-in-memory';

/** From this many saved words in a language, the dictionary forms of all of them are worked out in slices (formsChangedAll). */
const WORK_OUT_IN_SLICES_FROM = 300;

/** What moved: the changed levels, the forms that show them, and where each level went. */
export type JoinedForms = Required<Omit<VocabChange, 'language' | 'all' | 'before' | 'elsewhere' | 'imported' | 'joined'>>;

interface Needs {
  forms: WordForms | undefined;
  /** Dictionary forms whose forms the reader chose to leave at their own levels. */
  left(language: string): ReadonlySet<string>;
  /** A level's place in the reader's order. */
  rank(level: Level): number;
  memory: WordsInMemory;
  unsaved: UnsavedChanges;
}

export type Consolidate = (language: string, words: Map<string, Level>, candidates: Iterable<string>, match?: ReadonlySet<string> | 'all') => JoinedForms | null;

export function createConsolidate({ forms, left, rank, memory, unsaved }: Needs): Consolidate {
  const { under, hows, keyOf, heldOf, datesOf, apply, formsShowing } = memory;

  /** The candidates that are printed forms with a row of their own, by their dictionary form. The others have nothing to be kept apart from. */
  function formsByWord(language: string, words: ReadonlyMap<string, Level>, candidates: Iterable<string>): Map<string, string[]> {
    const groups = new Map<string, string[]>();
    for (const word of candidates) {
      const key = words.has(word) ? keyOf(language, word) : word;
      if (key === word) {
        heldOf(language).delete(word);
        continue;
      }
      const group = groups.get(key);
      if (group) group.push(word);
      else groups.set(key, [word]);
    }
    return groups;
  }

  /**
   * Move the levels of the given words that are printed forms with a known
   * dictionary form, and a row of their own, to that dictionary form, in
   * memory, noted for the next write. Where the dictionary form and its forms
   * have different levels, the one the reader set last wins (one with a
   * date); where none has a date, the one further along. With a set to
   * `match` (an import, or the chapter end's question), only those dictionary
   * forms join; the others' forms are kept apart.
   * Returns the change to announce, or null when nothing moved.
   */
  return function consolidate(language: string, words: Map<string, Level>, candidates: Iterable<string>, match: ReadonlySet<string> | 'all' = 'all'): JoinedForms | null {
    if (!forms || under.isGuess(language)) return null;
    const apart = heldOf(language);
    const leftAlone = match === 'all' ? left(language) : new Set<string>();
    const groups = formsByWord(language, words, candidates);
    if (groups.size === 0) return null;
    const entries: WordLevel[] = [];
    const moved: { from: string; to: string }[] = [];
    const merged: LevelMerge[] = [];
    const known = datesOf(language);
    for (const [key, members] of groups) {
      const joined = joinLevels(key, members, words, known, rank);
      // Forms at different levels that HiLight found to be one word (a table, a lookup or a rule of forms that came
      // later) are joined at once, to the level set last (Ane, 10 Dec). Rows brought in from a backup or another device
      // wait for the reader: the chapter's end asks about them. Forms the reader left as they are stay so.
      if (joined.merge && (match === 'all' ? leftAlone.has(key) : !match.has(key))) {
        for (const word of members) apart.set(word, key);
        continue;
      }
      if (words.get(key) !== joined.level) {
        entries.push({ word: key, level: joined.level });
        hows.forget(language, key);
      }
      if (joined.changed !== undefined) known.set(key, joined.changed);
      for (const word of members) {
        apart.delete(word);
        known.delete(word);
        hows.forget(language, word);
        entries.push({ word, level: 0 });
        moved.push({ from: word, to: key });
      }
      if (joined.merge) merged.push(joined.merge);
    }
    if (entries.length === 0) return null;
    apply(words, entries);
    unsaved.remember(language, entries);
    for (const { from } of moved) forms.keep(language, from);
    return { entries, forms: formsShowing(language, groups.keys(), new Set(entries.map((e) => e.word))), moved, merged };
  };
}

interface NeedsToFollow {
  forms: WordForms | undefined;
  memory: WordsInMemory;
  unsaved: UnsavedChanges;
  consolidate: Consolidate;
  /** The read of a language's words that is under way, if any. */
  readInFlight(language: string): Promise<unknown> | undefined;
  notify(change: VocabChange): void;
}

/** Follow the store of dictionary forms: levels move, and are shown, as it learns more of them. */
export function followForms({ forms, memory, unsaved, consolidate, readInFlight, notify }: NeedsToFollow): void {
  const { loaded, unread, under, hows, heldOf, datesOf, keyOf, shownLevel, apply } = memory;
  const { remember, flush } = unsaved;

  /**
   * Any word's dictionary form may have changed (a table of forms came or
   * went): every saved printed form whose dictionary form is known now moves
   * to it, in one write (one transaction), and every word on the page is
   * shown again. After a read in flight, which may have missed the change.
   */
  function formsChangedAll(language: string): void {
    const run = () => {
      const words = loaded.get(language);
      if (!words || unread.has(language)) return;
      under.settle(language, { words, dates: datesOf(language), held: heldOf(language) }, (entries) => {
        for (const { word } of entries) hows.forget(language, word);
        apply(words, entries);
        remember(language, entries);
      });
      const tidied = consolidate(language, words, [...words.keys()]);
      void flush(language);
      notify({ language, entries: tidied?.entries ?? [], all: true, ...(tidied && { moved: tidied.moved, merged: tidied.merged, joined: true }) });
    };
    const pending = readInFlight(language);
    if (pending) void pending.then(() => runAfterWorkingOut(language, run), () => {});
    else runAfterWorkingOut(language, run);
  }

  /**
   * A large vocabulary's dictionary forms are worked out a few milliseconds at a time before `run` joins them, so that
   * the join itself only reads answers already known (the forms keep them, see phrases/forms.ts). Asked all at once,
   * 4,000 saved words held a phone for half a second each time the app opened, as the table of forms arrived.
   */
  function runAfterWorkingOut(language: string, run: () => void): void {
    const words = loaded.get(language);
    if (!forms || !words || words.size < WORK_OUT_IN_SLICES_FROM) {
      run();
      return;
    }
    void (async () => {
      const pause = slicePauses();
      for (const word of [...words.keys()]) {
        keyOf(language, word);
        await pause();
      }
      run();
    })();
  }

  /** Dictionary forms became known: levels of those printed forms move, and the forms on the page take their word's level. */
  function formsLearned(language: string, learned: readonly string[], reread: boolean): void {
    const words = loaded.get(language);
    if (!words || unread.has(language) || readInFlight(language) !== undefined) return;
    // What each word showed before: its own row, as it had none followed before. Words the reader now reads as another
    // word (forms.readAs) may have shown that of the word they followed until now, so they are always shown again.
    const before = new Map(learned.map((word) => [word, words.get(word) ?? 0]));
    const tidied = consolidate(language, words, learned);
    const changedWords = new Set(tidied?.entries.map((e) => e.word));
    const shown = learned.filter((word) => !changedWords.has(word) && (reread || shownLevel(language, words, word) !== before.get(word)));
    if (!tidied && shown.length === 0) return;
    if (tidied) void flush(language);
    notify({
      language,
      entries: tidied?.entries ?? [],
      forms: [...new Set([...(tidied?.forms ?? []), ...shown])],
      ...(tidied && { moved: tidied.moved, merged: tidied.merged }),
    });
  }

  forms?.subscribe((language, learned, all, reread = false) => (all ? formsChangedAll(language) : formsLearned(language, learned, reread)));
}
