/**
 * The top of the word list (story V1): how much of the open book's text the
 * reader knows, as a number and a band with a part per level (known first),
 * with 95% and 98% marked where reading gets comfortable; and under it the
 * band's key, which is the filter. Each key names its level with the number
 * of words it lists ("109 known", design rule 4); a tap lists only that
 * level's words, a second tap all of them again. Without a book only the key
 * is shown, over the saved words.
 */
import type { JSX } from 'preact';
import { displayLevel, levelOf, type LevelConfig } from '../../../levels/config';
import type { Level } from '../../../types';
import { COMFORT_MARKS, knownShare, type Coverage } from '../../../vocab/coverage';
import { formatCount } from '../../format';
import { offPath } from '../../level-order';
import { LevelMark, levelWord } from '../LevelMark';

interface Props {
  config: LevelConfig;
  /** The book's running words by level; null without a book, or while it is read. */
  coverage: Coverage | null;
  /** The rows each level lists now (design rule 3: the number on a key is the rows its filter lists). */
  rows: ReadonlyMap<Level, number>;
  /** The level listed alone, or 'all'. */
  filter: 'all' | Level;
  onFilter: (filter: 'all' | Level) => void;
}

export function CoverageBand({ config, coverage, rows, filter, onFilter }: Props): JSX.Element {
  // Known first, then the reader's own levels from the furthest along, then unknown: the band fills from the left as the reader learns.
  // Levels off the path come last (levels/path.ts).
  const off = offPath.value;
  const order = [...config].reverse().map((level) => level.id).sort((a, b) => Number(off.has(a)) - Number(off.has(b)));
  const listed = (level: Level) => filter === 'all' || filter === level;
  return (
    <div class="vb-band">
      {coverage && coverage.total > 0 && (
        <>
          <p class="vb-band-line">
            <b>{Math.round(knownShare(coverage) * 100)}%</b> <span>of this book's words you know</span>
          </p>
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
        </>
      )}
      <div class={config.length > 3 ? 'vb-band-keys many' : 'vb-band-keys'} role="group" aria-label="Show words at level">
        {order.map((level) => (
          <button
            key={level}
            type="button"
            class="vb-band-key"
            aria-pressed={filter === level}
            data-dim={listed(level) ? undefined : ''}
            title={filter === level ? 'Show the words at every level' : `Show only the ${levelWord(config, level)} words`}
            onClick={() => onFilter(filter === level ? 'all' : level)}
          >
            <span class="vb-band-count">{formatCount(rows.get(displayLevel(config, level)) ?? 0)}</span>{' '}
            <LevelMark level={level}>{levelWord(config, levelOf(config, level).id)}</LevelMark>
          </button>
        ))}
      </div>
    </div>
  );
}
