/** The grouped word list of the vocabulary panel: flat rows for single words, collapsible groups for the rest. */
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { KNOWN, LEARNING, type Level, type WordLevel } from '../../../types';
import type { WordGroup } from '../../../vocab/groups';
import { formatCount } from '../../format';
import { Icon } from '../Icon';

const LEVEL_CLASSES = ['vb-unknown', 'vb-learning', 'vb-known'] as const;
const LEVEL_NAMES = ['unknown', 'learning', 'known'] as const;

const LEVEL_MARKS = ['word-mark-unknown', 'word-mark-learning', undefined] as const;

/** A status as its name wearing the words' mark (style.css, .word-mark-*): a line, a tint, nothing. */
function Badge({ level }: { level: Level }): JSX.Element {
  return (
    <span class={'vb-badge ' + LEVEL_CLASSES[level]}>
      <span class={LEVEL_MARKS[level]}>{LEVEL_NAMES[level]}</span>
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
          <button
            type="button"
            class="vb-group-mark vb-learning"
            title="Mark group as learning"
            aria-label={`Mark the ${group.key} group as learning`}
            onClick={() => onMark(group, LEARNING)}
          >
            <Badge level={LEARNING} />
          </button>
          <button
            type="button"
            class="vb-group-mark vb-known"
            title="Mark group as known"
            aria-label={`Mark the ${group.key} group as known`}
            onClick={() => onMark(group, KNOWN)}
          >
            <Badge level={KNOWN} />
          </button>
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

function WordRow({ entry, flat, language, counts, expanded, onExpand, onCycle, detail }: RowProps): JSX.Element {
  const open = expanded === entry.word;
  const count = counts?.get(entry.word);
  return (
    <li class="vb-item">
      <div class={'vb-word-row' + (flat ? ' vb-flat-row' : '')}>
        <button
          type="button"
          class="vb-expand-btn"
          title="Show details"
          aria-expanded={open}
          onClick={() => onExpand(entry.word)}
        >
          <span class="vb-chevron" aria-hidden="true">
            <Icon name={open ? 'chevron-down' : 'chevron-right'} size={16} />
          </span>
          <span class="vb-word-text" lang={language}>
            {entry.word}
          </span>
          {count !== undefined && <span class="vb-occurrences">×{formatCount(count)}</span>}
        </button>
        <button
          type="button"
          class="vb-cycle-btn"
          title={`${LEVEL_NAMES[entry.level]}: click to change`}
          aria-label={`Status of ${entry.word}: ${LEVEL_NAMES[entry.level]}. Change`}
          onClick={() => onCycle(entry)}
        >
          <Badge level={entry.level} />
        </button>
      </div>
      {open && detail(entry.word)}
    </li>
  );
}
