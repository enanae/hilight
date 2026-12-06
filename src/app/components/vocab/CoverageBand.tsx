/**
 * The top of the word list (story V1): how much of the open book's text the
 * reader knows (the Known level only, story RK4), and with the reader's middle levels too when that differs, as
 * numbers and a band with a part per level (known first),
 * with 95% and 98% marked where reading gets comfortable; and under it the
 * band's key, which is the filter. Each key is a chip naming its level with
 * the number of words it lists ("109 Known", design rule 4), under a heading that says each word counts once (RK5), and a dot in the
 * level's colour; a tap lists only that level's words, a
 * second tap all of them again. Every key looks alike whatever its level's
 * mark (Ane, 2026-12-03): the dot, not the mark, tells them apart. Without a
 * book only the key is shown, over the saved words.
 */
import type { JSX } from 'preact';
import { displayLevel, levelOf, type LevelConfig } from '../../../levels/config';
import type { Level } from '../../../types';
import { COMFORT_MARKS, knownShare, type Coverage } from '../../../vocab/coverage';
import { useId } from 'preact/hooks';
import { formatCount } from '../../format';
import { knownOrMiddleShare, withMiddleLabel } from '../../known-words';
import { percentOf, percentText } from '../../percent';
import { offPath } from '../../level-order';
import { levelName, levelWord } from '../LevelMark';

interface Props {
  config: LevelConfig;
  /** The book's running words by level; null without a book, or while it is read. */
  coverage: Coverage | null;
  /** The rows each level lists now (design rule 3: the number on a key is the rows its filter lists). */
  rows: ReadonlyMap<Level, number>;
  /** The level listed alone, or 'all'. */
  filter: 'all' | Level;
  onFilter: (filter: 'all' | Level) => void;
  /** The share of the book's words known when the reader first opened it (0..1), when that was kept. */
  startKnown?: number | null;
}

export function CoverageBand({ config, coverage, rows, filter, onFilter, startKnown = null }: Props): JSX.Element {
  // Known first, then the reader's own levels from the furthest along, then unknown: the band fills from the left as the reader learns.
  // Levels off the path come last (levels/path.ts).
  const off = offPath.value;
  const order = [...config].reverse().map((level) => level.id).sort((a, b) => Number(off.has(a)) - Number(off.has(b)));
  const listed = (level: Level) => filter === 'all' || filter === level;
  const keysId = useId();
  const known = coverage ? knownShare(coverage) : 0;
  const middle = withMiddleLabel(config, off);
  const withMiddle = coverage && middle ? { label: middle, share: knownOrMiddleShare(coverage) } : null;
  return (
    <div class="vb-band">
      {coverage && coverage.total > 0 && (
        <>
          <p class="vb-band-line">
            You know <b>{percentText(known)}</b> of this book’s text
            {/* How it changed, once it has: the same number twice says nothing. */}
            {startKnown !== null && percentOf(startKnown) !== percentOf(known) && <> · {percentText(startKnown)} when you began it</>}
          </p>
          {/* The second number, for "can I read this?" (RK4): shown only when it says something the first does not. */}
          {withMiddle && percentOf(withMiddle.share) !== percentOf(known) && (
            <p class="vb-band-line vb-band-second">
              {withMiddle.label}, <b>{percentText(withMiddle.share)}</b>.
            </p>
          )}
          <div class="vb-band-bar" aria-hidden="true">
            {order.map((level) => {
              const words = coverage.shares.find((share) => share.level === level)?.words ?? 0;
              if (words === 0) return null;
              return <i key={level} data-level={level} class={listed(level) ? '' : 'off'} style={{ flexGrow: words }} />;
            })}
            {COMFORT_MARKS.map((mark) => (
              <span key={mark} class="vb-band-mark" style={{ left: `${mark * 100}%` }} />
            ))}
          </div>
          {/* The footline's "N% known" is this number (study D1-A): say how it is counted. */}
          <p class="vb-band-how">Counted by how often each word comes up, so a common word counts more than a rare one.</p>
        </>
      )}
      {/* A plain number counts words, each once (RK5): not the share above, so that nobody adds the keys up to it. */}
      {coverage && coverage.total > 0 && (
        <p id={keysId} class="vb-band-keys-heading">
          Words in this book, each counted once
        </p>
      )}
      <div class="joined-row vb-band-keys" role="group" {...(coverage && coverage.total > 0 ? { 'aria-labelledby': keysId } : { 'aria-label': 'Show words at level' })}>
        {order.map((level) => (
          <LevelKey
            key={level}
            config={config}
            level={level}
            count={rows.get(displayLevel(config, level)) ?? 0}
            pressed={filter === level}
            title={filter === level ? 'Show the words at every level' : `Show only the ${levelWord(config, level)} words`}
            onPress={() => onFilter(filter === level ? 'all' : level)}
          />
        ))}
      </div>
    </div>
  );
}

interface LevelKeyProps {
  config: LevelConfig;
  level: Level;
  count: number;
  pressed: boolean;
  title?: string;
  onPress: () => void;
}

/** One level's filter chip: a dot in its colour, the number it lists, and its name as the reader set it. */
export function LevelKey({ config, level, count, pressed, title, onPress }: LevelKeyProps): JSX.Element {
  return (
    <button type="button" class="vb-band-key" aria-pressed={pressed} title={title} onClick={onPress}>
      <i class="vb-band-dot" data-level={level} aria-hidden="true" />
      <span class="vb-band-count" data-text={formatCount(count)}>{formatCount(count)}</span>{' '}
      <span class="vb-band-name" data-text={levelName(config, levelOf(config, level).id)}>{levelName(config, levelOf(config, level).id)}</span>
    </button>
  );
}
