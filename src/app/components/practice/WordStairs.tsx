/**
 * What a session did to each word and phrase, drawn as stairs up to Known: one step for each right answer it takes
 * (src/practice/until-known.ts), and a flag on the top one. Each word stands on its step, wearing its level, with ↑
 * when it went up and ↓, a little tilted, when it was missed and went down. One with every answer still to come stands
 * on the ground in front of the stairs. When the screen is opened the words go from their old steps to their new ones
 * (word-moves.ts). Chosen by simulated readers over five rounds, 27 Dec 2026.
 */
import type { JSX } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Level } from '../../../types';
import { shownForm } from '../../../vocab/shown-forms';
import { formatCount } from '../../format';
import { LevelMark } from '../LevelMark';
import { PanelWord } from '../vocab/PanelWord';
import { moveFromOldSteps } from './word-moves';

export interface StairWord {
  item: string;
  text: string;
  lang: string;
  phrase: boolean;
  level: Level;
  /** How many right answers it still took until Known before the session, and how many now: none once it is Known. */
  leftBefore: number;
  left: number;
}

interface Props {
  words: readonly StairWord[];
  /** How many steps there are: the right answers it takes from the start until Known. */
  steps: number;
  /** What the reader calls the level Known. */
  knownName: string;
}

export function WordStairs({ words, steps, knownName }: Props): JSX.Element | null {
  const stairs = useRef<HTMLDivElement>(null);
  // Once, as the screen is opened: a level chosen later on this screen changes a word's step at once.
  useLayoutEffect(() => (stairs.current ? moveFromOldSteps(stairs.current) : undefined), []);
  if (words.length === 0) return null;
  // The steps from the top one, Known, down to the ground, each with the right answers left there.
  const places = Array.from({ length: steps + 1 }, (_, left) => ({ left, here: words.filter((word) => word.left === left) }));
  return (
    <div ref={stairs} class="word-stairs" style={{ '--steps': steps }}>
      {places.slice(0, -1).map(({ left }) => (
        <div key={left} class={`word-stairs-step${left === 0 ? ' known' : ''}`} style={{ gridColumn: steps - left + 1, gridRow: `${left + 2} / -1` }} aria-hidden="true">
          {left === 0 && knownName}
        </div>
      ))}
      <div class="word-stairs-flag" aria-hidden="true" />
      {places.map(({ left, here }) => (
        <div
          key={left}
          class="word-stairs-words"
          data-left={left}
          style={{ gridRow: left + 1, gridColumn: left === steps ? '1 / -1' : `1 / ${steps - left + 2}` }}
          {...(here.length > 0 && { role: 'group', 'aria-label': placeName(left, knownName) })}
        >
          {here.map((word) => (
            <StairChip key={word.item} word={word} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** A step's name as heard: the drawing shows it by its height. */
function placeName(left: number, knownName: string): string {
  if (left === 0) return knownName;
  return `${knownName} after ${formatCount(left)} more right ${left === 1 ? 'answer' : 'answers'}`;
}

/** Which way a word went, as heard after it. */
function wayName(leftBefore: number, left: number): string {
  const steps = Math.abs(leftBefore - left);
  return `went ${left < leftBefore ? 'up' : 'down'} ${steps === 1 ? 'a step' : `${formatCount(steps)} steps`}`;
}

/** A word on its step; it answers a tap as any marked word does. */
function StairChip({ word }: { word: StairWord }): JSX.Element {
  const { left, leftBefore } = word;
  const way = left < leftBefore ? 'up' : left > leftBefore ? 'down' : null;
  return (
    <span class={`word-stairs-word book-lang${word.phrase ? ' phrase' : ''}${way === 'down' ? ' down' : ''}`} data-level={word.level} data-left-before={leftBefore} lang={word.lang} dir="auto">
      {word.phrase ? (
        <LevelMark level={word.level}>{word.text}</LevelMark>
      ) : (
        <PanelWord word={word.text} level={word.level} lang={word.lang} opens>
          {shownForm(word.lang, word.text)}
        </PanelWord>
      )}
      {way && (
        <span class="word-stairs-way" role="img" aria-label={wayName(leftBefore, left)} lang="en">
          {way === 'up' ? '↑' : '↓'}
        </span>
      )}
    </span>
  );
}
