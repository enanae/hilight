/** The grouped word list of the vocabulary panel: flat rows for single words, collapsible groups for the rest. */
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { displayLevel, readerLevels } from '../../../levels/config';
import { KNOWN, type Level, type WordLevel } from '../../../types';
import type { WordGroup } from '../../../vocab/groups';
import { formatCount } from '../../format';
import { levels } from '../../state';
import { Icon } from '../Icon';
import { LevelMark, levelWord } from '../LevelMark';

/**
 * A status as its name wearing the words' mark (style.css, .level-mark): a line, a tint, coloured text, nothing.
 * `all`: "All learning", for a group's buttons. `quiet`: the name alone in muted text, for a row whose word already
 * wears the mark.
 */
function Badge({ level, all = false, quiet = false }: { level: Level; all?: boolean; quiet?: boolean }): JSX.Element {
  const name = levelWord(levels.value, level);
  if (quiet) return <span class="vb-badge vb-badge-quiet">{name}</span>;
  return (
    <span class="vb-badge" data-level={level}>
      {all && 'All '}
      <LevelMark level={level}>{name}</LevelMark>
    </span>
  );
}

interface Props {
  groups: WordGroup[];
  /** The words' language, so that each is set in the book's typeface for it. */
  language?: string;
  /** Each word's occurrences in the book, shown next to its badge; null hides them. */
  counts: ReadonlyMap<string, number> | null;
  /** The word whose detail is open, if any. */
  expanded: string | null;
  onExpand: (word: string) => void;
  onCycle: (entry: WordLevel) => void;
  onMark: (group: WordGroup, level: Level) => void;
  /** The detail shown under the expanded word. */
  detail: (word: string) => JSX.Element;
  /** Whether the word has a note (marked with a small icon); none when absent. */
  hasNote?: (word: string) => boolean;
}

/** A list (ul) so that a screen reader says how many items it has; a group is an item holding a list of its words. */
export function WordList({ groups, ...rowProps }: Props): JSX.Element {
  return (
    <ul class="vb-list">
      {groups.map((group) =>
        group.words.length === 1 && group.words[0] ? (
          <WordRow key={group.key} entry={group.words[0]} flat {...rowProps} />
        ) : (
          <GroupView key={group.key} group={group} {...rowProps} />
        ),
      )}
    </ul>
  );
}

function GroupView({ group, onMark, ...rowProps }: Omit<Props, 'groups'> & { group: WordGroup }): JSX.Element {
  const [collapsed, setCollapsed] = useState(false);
  // The first of the reader's own levels (Learning, by default) and known; with no level between, known alone.
  const config = levels.value;
  const marks = [readerLevels(config)[0]?.id, KNOWN].filter((id): id is Level => id !== undefined);
  return (
    <li class={'vb-group' + (collapsed ? ' collapsed' : '')}>
      <div class="vb-group-header">
        <button
          type="button"
          class="vb-group-toggle"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed(!collapsed)}
        >
          <Icon name="chevron-down" size={16} class="vb-group-chevron" />
          <span class="vb-group-stem" lang={rowProps.language}>
            {group.key}
          </span>
          <span class="vb-group-count">{formatCount(group.words.length)}</span>
          {group.count !== undefined && <span class="vb-occurrences">×{formatCount(group.count)}</span>}
        </button>
        <span class="vb-group-actions">
          {marks.map((level) => (
            <button
              key={level}
              type="button"
              class="vb-group-mark"
              title={`Mark all words in this group as ${levelWord(config, level)}`}
              aria-label={`Mark the ${group.key} group as ${levelWord(config, level)}`}
              onClick={() => onMark(group, level)}
            >
              <Badge level={level} all />
            </button>
          ))}
        </span>
      </div>
      {!collapsed && (
        <ul class="vb-group-body">
          {group.words.map((entry) => (
            <WordRow key={entry.word} entry={entry} {...rowProps} />
          ))}
        </ul>
      )}
    </li>
  );
}

type RowProps = Omit<Props, 'groups' | 'onMark'> & { entry: WordLevel; flat?: boolean };

function WordRow({ entry, flat, language, counts, expanded, onExpand, onCycle, detail, hasNote }: RowProps): JSX.Element {
  const open = expanded === entry.word;
  const count = counts?.get(entry.word);
  const name = levelWord(levels.value, entry.level);
  return (
    // data-word: the panel looks up the dictionary form of the rows on screen (VocabPanel.tsx).
    <li class="vb-item" data-word={entry.word}>
      <div class={'vb-word-row' + (flat ? ' vb-flat-row' : '')}>
        <button
          type="button"
          class="vb-expand-btn"
          title="Show definition and examples from this book"
          aria-expanded={open}
          onClick={() => onExpand(entry.word)}
        >
          <span class="vb-chevron" aria-hidden="true">
            <Icon name={open ? 'chevron-down' : 'chevron-right'} size={16} />
          </span>
          {/* The word wears its status's mark, as on the page. */}
          <LevelMark level={entry.level} class="vb-word-text" lang={language}>
            {entry.word}
          </LevelMark>
          {hasNote?.(entry.word) && (
            <span class="vb-note-mark" title="Has a note">
              <Icon name="note" size={16} />
              <span class="visually-hidden">Has a note</span>
            </span>
          )}
          {count !== undefined && <span class="vb-occurrences">×{formatCount(count)}</span>}
        </button>
        <button
          type="button"
          class="vb-cycle-btn"
          title={`Currently ${name} — tap to change`}
          aria-label={`Status of ${entry.word}: ${name}. Change`}
          onClick={() => onCycle(entry)}
        >
          <Badge level={displayLevel(levels.value, entry.level)} quiet />
        </button>
      </div>
      {open && detail(entry.word)}
    </li>
  );
}
