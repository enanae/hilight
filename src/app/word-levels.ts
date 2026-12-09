/**
 * The reader's word levels in the running app: their marks on the page and
 * in the book, and the changes in Settings that touch saved words (removing
 * a level that has some). The configuration itself is `levels` in state.ts.
 */
import { effect, signal } from '@preact/signals';
import { addLevel, MAX_READER_LEVELS, removeLevel, type LevelConfig, type LevelDef } from '../levels/config';
import { levelsCss } from '../levels/marks';
import { setLevelStyles } from '../reader/level-styles';
import type { Level, WordLevel } from '../types';
import { undoSet, vocabulary } from '../vocab/vocabulary';
import { formatCount } from './format';
import { LANGUAGES, levels, showUndo } from './state';

const STYLE_ID = 'hilight-levels';

/** Keep the level rules in the document and in every book view in step with the configuration; returns a function that stops. */
export function startLevelMarks(): () => void {
  return effect(() => {
    const css = levelsCss(levels.value);
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      // First in the head: style.css comes later and its rules (a filter in use takes no marks) win.
      document.head.prepend(style);
    }
    style.textContent = css;
    setLevelStyles(css);
  });
}

/** Saved words at a level id, per language of the app's list (only languages that have some). */
export async function wordsAtLevel(id: Level): Promise<Map<string, WordLevel[]>> {
  const found = new Map<string, WordLevel[]>();
  await Promise.all(LANGUAGES.map(({ code }) => vocabulary.load(code)));
  for (const { code } of LANGUAGES) {
    const words = vocabulary.saved(code).filter((w) => w.level === id);
    if (words.length > 0) found.set(code, words);
  }
  return found;
}

/** The level ids that saved words have, in any of the app's languages. */
export async function levelsInUse(): Promise<Set<Level>> {
  await Promise.all(LANGUAGES.map(({ code }) => vocabulary.load(code)));
  return new Set(LANGUAGES.flatMap(({ code }) => vocabulary.saved(code).map((w) => w.level)));
}

/** Where in the level list the level just removed was, so that its message can stand there (MA4). */
export const removedLevelAt = signal(0);

/** Add a level, with an id no saved word has where one is free. */
export async function addReaderLevel(): Promise<void> {
  const inUse = await levelsInUse();
  levels.value = addLevel(levels.value, inUse);
}

/**
 * Remove a reader-defined level, first moving its saved words to another
 * level: one change per language, with one undo that puts the words back
 * and the level with them, where it was.
 */
export async function removeReaderLevel(id: Level, moveTo: Level): Promise<void> {
  const before: LevelConfig = levels.value;
  const words = await wordsAtLevel(id);
  const undos: (() => Promise<unknown>)[] = [];
  let moved = 0;
  for (const [language, entries] of words) {
    const previous = await vocabulary.set(language, entries.map(({ word }) => ({ word, level: moveTo })));
    moved += previous.length;
    if (previous.length > 0) undos.push(undoSet(vocabulary, language, previous));
  }
  levels.value = removeLevel(levels.value, id);
  if (moved === 0) return;
  const at = before.findIndex((level) => level.id === id);
  const removed = before[at];
  if (!removed) return;
  // Said in the level list, where the level was (MA4). Placeholder text, for the writer's review.
  removedLevelAt.value = at;
  showUndo(
    `Removed level “${removed.name}” and moved ${moved === 1 ? '1 word' : `${formatCount(moved)} words`}`,
    async () => {
      // The level comes back where it was, unless the reader has used its id for a new level since.
      levels.value = restoreLevel(levels.value, removed, at);
      for (const undo of undos) await undo();
    },
    { place: 'level-list', key: 'removed' },
  );
}

/** A removed level put back at its place in the order (or as near as the levels now allow); unchanged when its id is taken. */
export function restoreLevel(config: LevelConfig, level: LevelDef, at: number): LevelConfig {
  if (config.some((l) => l.id === level.id) || config.length >= MAX_READER_LEVELS + 2) return config;
  const index = Math.min(Math.max(1, at), config.length - 1);
  return [...config.slice(0, index), level, ...config.slice(index)];
}
