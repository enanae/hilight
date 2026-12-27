/**
 * "Practise 7 words" beside words the reader is looking at: over Vocabulary's list and at the end of a chapter. Four of
 * five returning readers had to search for Practice, and looked in those two places (Ane, 27 Dec 2026; 26 simulated
 * readers chose among fifteen drawings). Which words such a button asks for, and what it says, is decided here.
 *
 * It takes the words that are due, then those never practised, then those due on a later day, at most ROUND_SIZE. The
 * reader asks for these words by name, so the day's number of new words holds none back (docs/numbers.md, rule 9), and
 * a reader back the next morning finds yesterday's words though none is due yet. The button says how many come, never
 * how many there are beyond them: a large number was "a debt" to the readers asked.
 */
import { displayLevel } from '../levels/config';
import { phraseStore } from '../phrases/store';
import { roundOf } from '../practice/new-words';
import { answeredToday, dueParts, type PracticeRecord } from '../practice/schedule';
import { PHRASE_PRACTICE_KEY, practiceLoaded, records } from '../practice/store';
import type { Level } from '../types';
import { vocabulary } from '../vocab/vocabulary';
import { formatCount } from './format';
import { ROUND_SIZE } from './practice-round';
import { levels } from './state';
import { isPractised, phraseItem, practisedStarts } from './warm-up';

/** Whether words at a stored level are practised, as the levels and Practice's settings are now. */
function practisedNow(): (level: Level) => boolean {
  const config = levels.value;
  const starts = practisedStarts(config);
  return (level) => isPractised(starts, displayLevel(config, level));
}

/** At most ROUND_SIZE of the items: the due, then those never practised (the newest first), then the soonest due. */
function roundFrom(items: readonly string[], recordOf: (item: string) => PracticeRecord | undefined, markedAt: (item: string) => number, now: number): string[] {
  const { due, fresh } = dueParts(items, recordOf, now);
  const newest = [...fresh].sort((a, b) => markedAt(b) - markedAt(a));
  const round = roundOf(due, newest, ROUND_SIZE);
  const taken = new Set([...due, ...fresh]);
  const later = items.filter((item) => !taken.has(item)).sort((a, b) => recordOf(a)!.due - recordOf(b)!.due);
  return [...round.due, ...round.fresh, ...later].slice(0, ROUND_SIZE);
}

/** The words of `words` at a practised level that a round takes, in the order they come; none until the records are read. */
export function wordsToPractise(language: string, words: Iterable<string>, now = Date.now()): string[] {
  if (!practiceLoaded.value) return [];
  const practised = practisedNow();
  const saved = new Set<string>();
  for (const word of words) if (practised(vocabulary.level(language, word))) saved.add(vocabulary.levelWord(language, word));
  const kept = records(language);
  return roundFrom([...saved], (word) => kept[word], (word) => vocabulary.changedAt(language, word) ?? 0, now);
}

/** As wordsToPractise, without the words practised today: at a chapter's end the button goes once they have been. */
export function wordsNotPractisedToday(language: string, words: readonly string[], now = Date.now()): string[] {
  if (!practiceLoaded.value) return [];
  const kept = records(language);
  const waiting = words.filter((word) => !answeredToday(kept[vocabulary.levelWord(language, word)], now));
  return wordsToPractise(language, waiting, now);
}

/** The phrases that a round takes, as Practice's items (phraseItem). */
export function phrasesToPractise(language: string, ids: Iterable<string>, now = Date.now()): string[] {
  if (!practiceLoaded.value) return [];
  const practised = practisedNow();
  const saved = [...ids].filter((id) => {
    const row = phraseStore.get(language, id);
    return row !== undefined && practised(row.level);
  });
  const kept = records(language, PHRASE_PRACTICE_KEY);
  const markedAt = (id: string) => Date.parse(phraseStore.get(language, id)?.saved ?? '') || 0;
  return roundFrom(saved, (id) => kept[id], markedAt, now).map(phraseItem);
}

/** "Practise 7 words", "Practise 1 phrase". */
export function practiseLabel(count: number, what: 'words' | 'phrases' = 'words'): string {
  return `Practise ${formatCount(count)} ${count === 1 ? what.slice(0, -1) : what}`;
}
