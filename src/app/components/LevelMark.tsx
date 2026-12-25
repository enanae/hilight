import type { ComponentChildren } from 'preact';
import { DEFAULT_LEVELS, levelOf, lowerName, type LevelConfig } from '../../levels/config';
import type { Level } from '../../types';
import { formatCount } from '../format';

/**
 * Text wearing a level's mark, as that level's words wear it on the page
 * (base.css, .level-mark, and the generated level rules): a line, a tint,
 * coloured text or nothing. `level` is a stored id; one the configuration
 * does not have wears the mark of the level it is shown as.
 */
export function LevelMark(props: { level: Level; class?: string; lang?: string; children: ComponentChildren }) {
  return (
    <span class={props.class ? `level-mark ${props.class}` : 'level-mark'} data-level={props.level} lang={props.lang}>
      {props.children}
    </span>
  );
}

/** A level's name as the reader set it ("Learning"), for a stored id. */
export function levelName(config: LevelConfig, id: Level): string {
  return levelOf(config, id).name;
}

/** A level's name inside a sentence: the default names in lower case as the interface writes them ("learning"), the reader's own as typed. */
export function levelWord(config: LevelConfig, id: Level): string {
  return lowerName(levelOf(config, id));
}

/** Whether a level still has its default name, so that the interface's existing sentence for it applies. */
export function hasDefaultName(config: LevelConfig, id: Level): boolean {
  const level = levelOf(config, id);
  return DEFAULT_LEVELS.some((d) => d.id === level.id && d.name === level.name);
}

/** The first names, and "7 more" for the rest, to be joined with listOf. */
export function firstNamed(names: readonly string[], most: number): string[] {
  return names.length <= most ? [...names] : [...names.slice(0, most), `${formatCount(names.length - most)} more`];
}

/** "a", "a and b", "a, b and c". */
export function listOf(words: string[], last = 'and'): string {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} ${last} ${words.at(-1)}`;
}
