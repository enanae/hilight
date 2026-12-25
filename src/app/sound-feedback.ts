/**
 * What a reader hears and feels, and when. Reading itself stays mostly
 * silent: scrolling, menus and errors make no sound. Sound follows what the
 * reader decides or opens, each moment with a thing from a desk:
 *
 * - a word's (or a phrase's) level: a soft marker stroke, longer the further
 *   along the level is (a dab for Unknown); Known, the last, a pencil tick;
 * - a phrase saved: one long, slower stroke, as highlighting a line;
 * - a word's meaning opened, or a practice card's answer shown: a page turning;
 * - practice, knew it: a pencil tick; missed it: the pen touching the paper;
 * - a practice round finished: a page turning.
 *
 * Vibration is kept for two moments: a finished round (a small celebration),
 * and a held finger whose hold took (the menu of levels opened under it,
 * where the finger hides the word). An iPhone ticks only inside a tap, so
 * there only the finished round (which a tap finishes) can be felt.
 */
import { levelRank } from '../levels/config';
import { levels } from './state';
import { onLevelSet } from './level-source';
import { playClip, preloadClips } from '../sound/player';
import { soundsOn, vibrationOn } from '../sound/settings';
import { vibrate, type Pattern } from '../sound/vibration';

/** The share of the stroke the first level (Unknown) plays; the stroke grows from there, level by level. */
const SHORTEST_STROKE = 0.3;
/** A saved phrase's stroke is played this much slower: longer and a little lower than a level's. */
const PHRASE_STROKE_RATE = 0.9;
/** The page waits for the last answer's tick to finish. */
const ROUND_DONE_DELAY_SECONDS = 0.35;
const ROUND_DONE_PATTERN: Pattern = [12, 70, 12, 70, 30];
const HOLD_PATTERN: Pattern = [12];

/** The share of the stroke for the level at `rank` of `count` levels (0 is Unknown). */
export function strokeShare(rank: number, count: number): number {
  if (count < 2) return 1;
  return SHORTEST_STROKE + ((1 - SHORTEST_STROKE) * Math.max(0, rank)) / (count - 1);
}

export function levelSet(level: number): void {
  if (!soundsOn.value) return;
  const rank = levelRank(levels.value, level);
  const count = levels.value.length;
  if (rank === count - 1) void playClip('tick');
  else void playClip('stroke', { share: strokeShare(rank, count) });
}

export function phraseSaved(): void {
  if (soundsOn.value) void playClip('stroke', { rate: PHRASE_STROKE_RATE });
}

export function meaningOpened(): void {
  if (soundsOn.value) void playClip('page');
}

export function answerShown(): void {
  if (soundsOn.value) void playClip('page');
}

export function practiceAnswered(correct: boolean): void {
  if (soundsOn.value) void playClip(correct ? 'tick' : 'touch');
}

export function practiceRoundDone(): void {
  if (soundsOn.value) void playClip('page', { delay: ROUND_DONE_DELAY_SECONDS });
  if (vibrationOn.value) vibrate(ROUND_DONE_PATTERN);
}

export function holdTook(): void {
  if (vibrationOn.value) vibrate(HOLD_PATTERN);
}

/** Sounds switched on in Settings: the clips are loaded, and the reader hears a whole stroke as a sample. */
export function turnSoundsOn(): void {
  soundsOn.value = true;
  preloadClips();
  void playClip('stroke');
}

/** Sound each level the reader sets on the page (a tap, the menu of levels, a key, a popup button). Returns a function that stops. */
export function startSoundFeedback(): () => void {
  return onLevelSet(({ level }) => levelSet(level));
}
