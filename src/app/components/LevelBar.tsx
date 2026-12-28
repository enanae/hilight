/**
 * A book's text in its levels, as one bar of rounded pieces (Ane, 14 Dec; chosen for three places 27 Dec 2026): in the
 * bottom bar while reading (BookLevels.tsx), at the end of a chapter and under the books in the shelf. Known comes
 * first, from the side the book starts on, then each middle level, nearest Known first, then Unknown. Its look is in
 * level-bar.css, which the book's shadow root has too.
 */
import type { HTMLAttributes, JSX } from 'preact';
import { displayLevel } from '../../levels/config';
import { levelSample } from '../../levels/sample';
import { percentOf, shareText } from '../../percent';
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

/** The share of the book's text at Unknown: what the other levels leave. A sum of fractions is not quite 1. */
function unknownShare(parts: readonly Part[]): number {
  const left = 1 - parts.reduce((sum, part) => sum + part.share, 0);
  return left < 1e-9 ? 0 : left;
}

/**
 * Each level's share as it is said, Unknown last. Every level but Unknown is said as everywhere else (percent.ts);
 * Unknown is what is left of 100, since every reader who was shown three figures added them up and asked about the 99
 * (five simulated readers, 27 Dec 2026). It is "Over 99%", not "100%", as soon as another level has a word.
 */
export function levelShares(parts: readonly Part[]): { level: Level; said: string }[] {
  const others = parts.map(({ level, share }) => ({ level, said: shareText(share) }));
  return [...others, { level: UNKNOWN, said: unknownSaid(parts) }];
}

function unknownSaid(parts: readonly Part[]): string {
  const share = unknownShare(parts);
  const left = 100 - parts.reduce((sum, part) => sum + percentOf(part.share), 0);
  if (percentOf(share) === 0) return shareText(share);
  return left === 100 && share < 1 ? 'Over 99%' : `${left}%`;
}

/** The bar: a piece for each level in `parts`, and Unknown last; no Unknown when the whole book is further along. */
export function LevelBar({ parts, class: className = '', ...rest }: { parts: readonly Part[]; class?: string } & Omit<HTMLAttributes<HTMLSpanElement>, 'class'>): JSX.Element {
  const allKnown = unknownShare(parts) === 0;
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
      {levelShares(parts).map(({ level, said }) => (
        <li key={level} data-level={level}>
          <span class="known-share-sample" aria-hidden="true">
            <LevelMark level={level}>{levelSample(language.value)}</LevelMark>
          </span>
          <span class="level-rows-name">{levelName(config, level)}</span> <b>{said}</b>
        </li>
      ))}
    </ul>
  );
}

const NOTHING = shareText(0);

/** "62% Known", "8% Learning" and "30% Unknown" under the bar; a middle level with no text is left out. */
export function LevelShares({ parts }: { parts: readonly Part[] }): JSX.Element {
  const config = levels.value;
  const shown = levelShares(parts).filter(({ level, said }) => said !== NOTHING || level === KNOWN);
  return (
    <ul class="level-shares">
      {shown.map(({ level, said }) => (
        <li key={level} dir="ltr">
          <b>{said}</b> {levelName(config, level)}
        </li>
      ))}
    </ul>
  );
}
