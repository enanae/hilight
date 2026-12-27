/**
 * The book's strip (Ane, 14 Dec): the whole book's text in its levels, as a short bar of rounded pieces beside ⋯ in the
 * bottom bar, where the book's name is too (27 Dec 2026). Known from the side the book starts on, then each middle level nearest Known first, then Unknown.
 * Counted by occurrence from the open book's tally (book-coverage.ts), with the words inside saved phrases at the
 * phrase's level where that is further along, so marking a common phrase grows it too. A mark grows its level's part
 * gently (motion rule: shows what changed); the first fill is at once, so opening a book does not look like progress.
 * Its look is in book-strip.css.
 */
import type { HTMLAttributes, JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { displayLevel } from '../../levels/config';
import { UNKNOWN, type Level } from '../../types';
import type { Coverage } from '../../vocab/coverage';
import { reader } from '../book-reader';
import { openBookStripCoverage } from '../book-coverage';
import { offPath } from '../level-order';
import { percentText } from '../../percent';
import { levels } from '../state';
import { levelName } from './LevelMark';

/** The strip in the bottom bar. `id` names the bar, so that the button it lies in can point a screen reader to it. */
export function BookStrip({ id }: { id: string }): JSX.Element | null {
  const coverage = openBookStripCoverage();
  // Grows only once it has been drawn: the first fill comes at once.
  const [drawn, setDrawn] = useState(false);
  const counted = coverage !== null && coverage.total > 0;
  useEffect(() => {
    if (!counted || drawn) return;
    const frame = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(frame);
  }, [counted, drawn]);
  // Its room is kept while the book is counted, so that "64% known" beside it never moves.
  if (coverage === null) return <span class="book-strip-place" />;
  if (!counted) return null;
  const parts = stripParts(coverage);
  // In vertical text and right-to-left books it fills from the right, the way the book goes (as the bottom bar's, story V2).
  const fromRight = reader.vertical?.value === true || reader.rtl.value;
  const dir = fromRight ? 'rtl' : 'ltr';
  return (
    <span class="book-strip-place">
      {/* A pointer that rests on it shows it larger, with each level's share (Ane, 15 Dec). */}
      <StripBar id={id} class={drawn ? 'book-strip growing' : 'book-strip'} parts={parts} role="img" aria-label={stripSaid(parts)} dir={dir} />
      <StripDetail parts={parts} dir={dir} />
    </span>
  );
}

/**
 * The bar itself: a piece for each level in `parts`. Unknown is the last piece, drawn by the bar (book-strip.css);
 * there is none when the whole book is further along. Settings draws its pictures of the strip with it.
 */
export function StripBar({ parts, class: className, ...rest }: { parts: readonly Part[]; class: string } & Omit<HTMLAttributes<HTMLSpanElement>, 'class'>): JSX.Element {
  const allKnown = parts.reduce((sum, part) => sum + part.share, 0) > 0.9995;
  return (
    <span {...rest} class={`${className} known-share-bar${allKnown ? ' all-known' : ''}`}>
      {parts.map(({ level, share }) => (
        <i key={level} data-level={level} style={{ width: `${share * 100}%` }} />
      ))}
    </span>
  );
}

/** The strip drawn large over it, with a line for each level: its colour, its name and its share of the book's text. */
function StripDetail({ parts, dir }: { parts: Part[]; dir: 'rtl' | 'ltr' }): JSX.Element {
  const config = levels.value;
  const unknown = Math.max(0, 1 - parts.reduce((sum, part) => sum + part.share, 0));
  // Every level, at 0% too, so the card names them all.
  const rows: Part[] = [...parts, { level: UNKNOWN as Level, share: unknown }];
  return (
    <span class="book-strip-detail" aria-hidden="true">
      <span class="book-strip-detail-title" dir="ltr">Text in this book</span>
      <StripBar class="book-strip-big" parts={parts} dir={dir} />
      <span class="book-strip-key" dir="ltr">
        {rows.map(({ level, share }) => (
          <span key={level} class="book-strip-key-row" data-level={level}>
            <i />
            <span class="book-strip-key-name">{levelName(config, level)}</span>
            <span class="book-strip-key-share">{percentText(share)}</span>
          </span>
        ))}
      </span>
    </span>
  );
}

export interface Part {
  level: Level;
  share: number;
}

/** Each level but Unknown with its share of the book's text, Known first; Unknown is the strip's own last piece. */
export function stripParts(coverage: Coverage): Part[] {
  const config = levels.value;
  const aside = offPath.value;
  const order = [...new Set([...config].reverse().map((level) => displayLevel(config, level.id)))];
  return order
    .filter((level) => level !== UNKNOWN && !aside.has(level))
    .map((level) => ({ level, share: coverage.total === 0 ? 0 : (coverage.shares.find((share) => share.level === level)?.words ?? 0) / coverage.total }));
}

/** For screen readers: "This book's text: 31% Known, 4% Learning". */
function stripSaid(parts: Part[]): string {
  const config = levels.value;
  const said = parts.filter((part) => part.share > 0).map((part) => `${percentText(part.share)} ${levelName(config, part.level)}`);
  return said.length > 0 ? `Text in this book: ${said.join(', ')}` : 'Text in this book: no words marked yet';
}
