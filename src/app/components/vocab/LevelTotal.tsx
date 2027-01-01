/**
 * Over Vocabulary's list once a level is chosen (R21 B, lucia-9: "How many words do I know in Spanish?" had no
 * answer but the end of a practice): how many words (or phrases) the language has at that level, in all its books,
 * each counted once, as the start page and Practice's end count them. All has no count, and the level row carries
 * none (one thing per cell, SP2); Unknown has no total, as the words never marked are only the open book's.
 */
import type { JSX } from 'preact';
import { displayLevel, type LevelConfig } from '../../../levels/config';
import type { Level } from '../../../types';
import { formatCount } from '../../format';
import { languageName } from '../../state';
import { LevelMark, levelName } from '../LevelMark';

/** How many of `items` show at `level`. */
export function levelTotal(config: LevelConfig, items: readonly { level: Level }[], level: Level): number {
  return items.reduce((n, item) => n + (displayLevel(config, item.level) === level ? 1 : 0), 0);
}

interface Props {
  config: LevelConfig;
  lang: string;
  level: Level;
  count: number;
  what: 'words' | 'phrases';
  /** With a book open, how many of them the list under it holds: that book's (B-010). */
  inBook?: number | null;
  /** With a book open, the list holds the words of every book. */
  everyBook?: boolean;
}

export function LevelTotal({ config, lang, level, count, what, inBook = null, everyBook = false }: Props): JSX.Element {
  const noun = count === 1 ? what.slice(0, -1) : what;
  return (
    <span class="vt-level-total">
      <span class="vt-level-total-count">
        {formatCount(count)} <LevelMark level={level}>{levelName(config, level)}</LevelMark> {noun}
      </span>
      <span class="vt-level-total-where">
        In all your {languageName(lang)} books{everyBook ? ', not only this one' : inBook === null ? '' : `, ${formatCount(inBook)} of them in this book`}
      </span>
    </span>
  );
}
