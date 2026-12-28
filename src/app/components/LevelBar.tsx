/**
 * A book's text in its levels, as one bar of rounded pieces (Ane, 14 Dec; chosen for three places 27 Dec 2026): in the
 * bottom bar while reading (BookLevels.tsx), at the end of a chapter and under the books in the shelf. Known comes
 * first, from the side the book starts on, then each middle level, nearest Known first, then Unknown. Its look is in
 * level-bar.css, which the book's shadow root has too.
 */
import type { HTMLAttributes, JSX } from 'preact';
import { displayLevel } from '../../levels/config';
import { levelSample } from '../../levels/sample';
import { percentOf } from '../../percent';
import { KNOWN, UNKNOWN, type Level } from '../../types';
import type { Coverage } from '../../vocab/coverage';
import { offPath } from '../level-order';
import { language, levels } from '../state';
import { LevelMark, levelName } from './LevelMark';

export interface Part {
  level: Level;
  share: number;
}

/** Each level but Unknown with its share of the book's text, Known first; Unknown is the bar's own last piece. */
export function levelParts(coverage: Coverage): Part[] {
  const config = levels.value;
  const aside = offPath.value;
  const order = [...new Set([...config].reverse().map((level) => displayLevel(config, level.id)))];
  return order
    .filter((level) => level !== UNKNOWN && !aside.has(level))
    .map((level) => ({ level, share: coverage.total === 0 ? 0 : (coverage.shares.find((share) => share.level === level)?.words ?? 0) / coverage.total }));
}

/** The shares of a book with no Unknown words left add up to more than this: a sum of fractions is not quite 1. */
const ALL = 0.9995;

const sharesOf = (parts: readonly Part[]): number => parts.reduce((sum, part) => sum + part.share, 0);

/**
 * Each level's share as whole percent, Unknown last. Every level but Unknown is rounded down as everywhere else
 * (percent.ts); Unknown is what is left of 100, since every reader who was shown three figures added them up and asked
 * about the 99 (five simulated readers, 27 Dec 2026).
 */
export function levelPercents(parts: readonly Part[]): { level: Level; percent: number }[] {
  const others = parts.map(({ level, share }) => ({ level, percent: percentOf(share) }));
  const nothingLeft = sharesOf(parts) > ALL;
  const left = nothingLeft ? 0 : 100 - others.reduce((sum, { percent }) => sum + percent, 0);
  return [...others, { level: UNKNOWN, percent: left }];
}

/** The bar: a piece for each level in `parts`, and Unknown last; no Unknown when the whole book is further along. */
export function LevelBar({ parts, class: className = '', ...rest }: { parts: readonly Part[]; class?: string } & Omit<HTMLAttributes<HTMLSpanElement>, 'class'>): JSX.Element {
  const allKnown = sharesOf(parts) > ALL;
  return (
    <span aria-hidden="true" {...rest} class={['level-bar', className, allKnown && 'all-known'].filter(Boolean).join(' ')}>
      {parts.map(({ level, share }) => (
        <i key={level} data-level={level} style={{ width: `${share * 100}%` }} />
      ))}
    </span>
  );
}

/** A line for each level: the book's letters as a word at that level looks on the page, its name and its share. */
export function LevelRows({ parts }: { parts: readonly Part[] }): JSX.Element {
  const config = levels.value;
  return (
    <ul class="level-rows" dir="ltr">
      {levelPercents(parts).map(({ level, percent }) => (
        <li key={level} data-level={level}>
          <span class="known-share-sample" aria-hidden="true">
            <LevelMark level={level}>{levelSample(language.value)}</LevelMark>
          </span>
          <span class="level-rows-name">{levelName(config, level)}</span> <b>{percent}%</b>
        </li>
      ))}
    </ul>
  );
}

/** "62% Known", "8% Learning" and "30% Unknown" under the bar; a middle level with no text is left out. */
export function LevelShares({ parts }: { parts: readonly Part[] }): JSX.Element {
  const config = levels.value;
  const said = levelPercents(parts).filter(({ level, percent }) => percent > 0 || level === KNOWN);
  return (
    <ul class="level-shares">
      {said.map(({ level, percent }) => (
        <li key={level} dir="ltr">
          <b>{percent}%</b> {levelName(config, level)}
        </li>
      ))}
    </ul>
  );
}
