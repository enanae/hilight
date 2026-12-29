/** What follows when words, the language or the book change: joined levels, splitting the page again. */
import { dropChanged } from '../vocab/quick-marks';
import { effect, untracked } from '@preact/signals';
import { particleEndings } from '../text/particle-verbs';
import { formTable, onFormTable } from '../forms/registry';
import type { Level, LevelMerge } from '../types';
import { levelOf as levelDef } from '../levels/config';
import { countSavedWords } from './home-screen-invite';
import { vocabulary } from '../vocab/vocabulary';
import { forgetChange, recordChange, takeBackChange } from '../vocab/changes';
import { bookHoldsBlock } from '../vocab/book-scan';
import { moveRecords } from '../practice/store';
import { analyserBookText } from '../text/analysers/index';
import { followVariantSpellings } from './variant-spellings';
import { allJustSaved } from './join-words';
import { openChange, openCopies } from './copies';
import { formatCount } from './format';
import { matchingAt } from './forms-apart';
import {
  dismissUndo,
  language,
  levels,
  modal,
  languageName,
  showUndo,
  tellUpdateChange,
  wordSplitting,
} from './state';
import { primaryLanguage } from '../text/word-key';
import { reader } from './book-reader';
import { keepOpenWordThrough } from './keep-open-word';
// The reader's answers to taps, given as this file loads.
import './taps';
// What changed since the last backup, counted as this file loads.
import './saved-changes';

// A word whose level changed since a tap gave it its first one leaves the note.
vocabulary.subscribe(({ language: lang }) => dropChanged(lang, (word) => vocabulary.level(lang, word)));

// The Home Screen invitation counts the words saved.
vocabulary.subscribe(({ entries, elsewhere }) => {
  if (!elsewhere) countSavedWords(entries.filter((entry) => entry.level !== 0).length);
});

// A Chinese level kept under the dictionary's variant spelling (閑逛) moves to the printed one (閒逛) once the page shows it.
followVariantSpellings(() => untracked(() => language.value));

// ─── Levels joined under a dictionary form (vocabulary.ts) ───────────

vocabulary.subscribe(({ language: lang, moved, merged, joined }) => {
  // A form's place in practice goes with its level, unless the dictionary form has one of its own.
  if (moved && moved.length > 0) void moveRecords(lang, moved);
  if (joined && moved && moved.length > 0 && !allJustSaved(moved, (word) => vocabulary.changedAt(lang, word), Date.now())) sayJoined(lang, moved);
  if (!merged || merged.length === 0) return;
  const n = merged.length;
  // The level kept is the one the reader set last, or, where none was set, the one further along.
  const message = joinedLevelsMessage(merged, (id) => levelDef(levels.peek(), id).name);
  // At the chapter's end, in the card that asked (forms-apart.ts); in Practice, on that word's card, not over the
  // round.
  const onCard = matchingAt.current ?? (untracked(() => modal.value) === 'practice' && n === 1 ? { place: 'practice-card' as const, key: merged[0]!.word } : undefined);
  const kept: 'set' | 'both' | 'further' = merged.every((m) => m.kept === 'set') ? 'set' : merged.some((m) => m.kept === 'set') ? 'both' : 'further';
  const cause = n === 1 ? { kind: 'forms' as const, into: merged[0]!.word, forms: merged[0]!.forms, kept } : { kind: 'forms' as const, kept };
  const levelAfter = new Map(merged.flatMap((m) => m.before.map(({ word }) => [word, m.level] as const)));
  const before = merged.flatMap((m) => m.before);
  // Kept in Changes too, where it can be undone for 30 days.
  const recorded = recordChange(lang, cause, before, (word) => levelAfter.get(word) ?? 0);
  const takeBack = async () => {
    const words = before.map(({ word, level, changed }) => ({ word, before: level, ...(changed !== undefined && { changed }), after: levelAfter.get(word)! }));
    const back = await takeBackChange({ language: lang, cause, words }, vocabulary);
    const id = await recorded;
    if (id) await forgetChange(id);
    return back;
  };
  // Forms joined as the whole list was tidied (an update's table of forms came into use) are one of the update's
  // changes, told on the What's new card with the others; forms met while reading are said where they were met.
  if (joined && !onCard) tellUpdateChange({ key: `${lang}-forms-levels`, message, undo: takeBack });
  else showUndo(message, takeBack, onCard);
});
/**
 * What joining forms at different levels says (promise D-004): the level they have now, by name for one word, and how
 * it was chosen in plain words: the level the reader set last, or else the higher one.
 */
export function joinedLevelsMessage(merged: readonly Pick<LevelMerge, 'word' | 'level' | 'kept'>[], name: (id: Level) => string): string {
  const set = merged.filter((m) => m.kept === 'set').length;
  if (merged.length === 1) {
    const only = merged[0]!;
    return `Forms of “${only.word}” had different levels. They are now all ${name(only.level)}, ${set === 1 ? 'the level you set last' : 'the higher level'}.`;
  }
  const which = set === merged.length ? 'the level you set last' : set > 0 ? 'the level you set last, or else the higher one' : 'the higher of its levels';
  return `Forms of ${formatCount(merged.length)} words had different levels. Each word now has ${which}.`;
}

/**
 * Saved forms joined under their dictionary form all at once (the table of forms came into use when a book opened):
 * said once, with one example, and kept under Backups, Recent changes, where the forms are listed (the count of words
 * went down with no word, and readers thought words were lost). Nothing to undo: the forms had one level, and a form
 * and its dictionary form are one word.
 */
function sayJoined(lang: string, moved: readonly { from: string; to: string }[]): void {
  const n = moved.length;
  const [first] = moved;
  if (!first) return;
  const recorded = recordChange(lang, { kind: 'joined', example: first }, moved.map(({ from, to }) => ({ word: from, level: vocabulary.level(lang, to) })), () => 0);
  const message =
    n === 1
      ? `Your saved word ${first.from} is now listed under its dictionary form, ${first.to}.`
      : // Short, as it stays beside its button on a small phone until put away.
        `${formatCount(n)} saved ${languageName(lang)} words are now listed under their dictionary forms, such as ${first.from} under ${first.to}.`;
  // A row on the What's new card, with the update's other changes (Ane, 21 Dec 2026), until the card is closed. Its
  // button opens the list of those words, wherever it is kept, so that no place has to be named ("Backups, under Recent
  // changes" is not where a reader looks for words).
  tellUpdateChange({
    key: `${lang}-listed-under`,
    message,
    action: { label: n === 1 ? 'Show the word' : 'Show the words', run: () => void recorded.then((id) => (id ? openChange(id) : openCopies())) },
  });
}

// The reading page's undo ("Rosa: Ignored · Undo") goes when a place opens over the book (Sort, Practice, the diary...):
// it is about the page left behind, and would cover the bottom of the place's own buttons.
let shownModal: typeof modal.value = null;
effect(() => {
  const now = modal.value;
  if (now !== null && shownModal === null) untracked(dismissUndo);
  shownModal = now;
});

/** Every block of the book shown, for an analyser that splits a whole book while it starts (Kiwi). */
analyserBookText.holdsAny = (texts) => {
  const book = reader.book.peek();
  return book !== null && bookHoldsBlock(book, texts);
};

analyserBookText.blocks = async () => {
  const book = reader.book.peek();
  if (!book) return [];
  const blocks: string[] = [];
  for (let i = 0; i < book.sectionCount; i++) blocks.push(...(await book.textBlocks(i).catch(() => [])));
  return blocks;
};

// When the shown language's analyser is loaded or unloaded, split the shown section again in place.
effect(() => {
  const { language: changed, texts } = wordSplitting.value;
  untracked(() => {
    if (changed !== null && changed === language.value) keepOpenWordThrough(() => (texts ? reader.setLanguage(changed, texts) : reader.setLanguage(changed)));
  });
});

/**
 * The table of word forms joins a verb with its particle at the end of the clause ("fängt … an" is anfangen, see
 * text/particle-verbs.ts). Once it is in, the blocks of the shown section that end a clause with a particle are split
 * again, after the marking under way: blocks marked after the table came in have their joins already.
 */
onFormTable((code) => {
  const endings = formTable(code) ? particleEndings(code) : [];
  if (endings.length === 0) return;
  const splitAgain = effect(() => {
    if (reader.marking.value) return;
    queueMicrotask(() => splitAgain());
    untracked(() => {
      const shown = language.value;
      if (primaryLanguage(shown) === code) wordSplitting.value = { count: wordSplitting.value.count + 1, language: shown, texts: endings };
    });
  });
});

