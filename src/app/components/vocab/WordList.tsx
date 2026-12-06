/**
 * The vocabulary panel's list (story V1): one row per word, by its dictionary
 * form where known. A row shows the word in the book's typeface wearing its
 * level's mark, a short meaning (looked up once the row is on screen), and the forms met.
 * A tap on the row opens its peek in place (story V2), and another row's
 * closes it. Every marked word in it answers as in the book (PanelWord).
 */
import { PlacedMessage } from '../PlacedMessage';
import type { JSX } from 'preact';
import { useRef } from 'preact/hooks';
import type { Level } from '../../../types';
import type { WordGroup } from '../../../vocab/groups';
import { formatCount } from '../../format';
import { Icon } from '../Icon';
import { useRowGloss } from './meaning';
import { PanelWord } from './PanelWord';

/** How many forms a row shows before "and N more". */
const ROW_FORMS = 4;

interface Props {
  groups: WordGroup[];
  language: string;
  /** Each row's level: its dictionary form's. */
  levelOf: (group: WordGroup) => Level;
  /** The row whose peek is open, by its key. */
  open: string | null;
  /** The row the list's keys are on (story W2), shown with a blue edge. */
  focused?: string | null;
  onToggle: (key: string) => void;
  /** The peek shown under the open row. */
  peek: (group: WordGroup) => JSX.Element;
  hasNote: (word: string) => boolean;
}

/** A list (ul) so that a screen reader says how many words it holds. */
export function WordList({ groups, ...rowProps }: Props): JSX.Element {
  return (
    <ul class="vb-list">
      {groups.map((group) => (
        <WordRow key={group.key} group={group} {...rowProps} />
      ))}
    </ul>
  );
}

function WordRow({ group, language, levelOf, open, focused, onToggle, peek, hasNote }: Omit<Props, 'groups'> & { group: WordGroup }): JSX.Element {
  const isOpen = open === group.key;
  const rowElement = useRef<HTMLLIElement>(null);
  const gloss = useRowGloss(language, group.key, rowElement);
  const forms = group.words.filter((w) => w.word !== group.key || group.words.length > 1);
  const shown = forms.slice(0, ROW_FORMS);
  const others = group.words.map((w) => w.word).filter((w) => w !== group.key);
  return (
    // data-word: the panel looks up the dictionary form of the rows on screen; data-key: it scrolls to a row (VocabPanel.tsx).
    <li ref={rowElement} class={'vb-row' + (isOpen ? ' open' : '') + (focused === group.key ? ' kb' : '')} data-word={group.words[0]?.word ?? group.key} data-key={group.key}>
      <button type="button" class="vb-row-btn" aria-expanded={isOpen} onClick={() => onToggle(group.key)}>
        <span class="vb-row-line">
          <PanelWord word={group.key} level={levelOf(group)} alsoWords={others} lang={language} class="vb-row-word" onMeaning={() => onToggle(group.key)} inRow>
            {group.key}
          </PanelWord>
          {hasNote(group.key) && (
            <span class="vb-note-mark" title="Has a note">
              <Icon name="note" size={16} />
              <span class="visually-hidden">Has a note</span>
            </span>
          )}
          <span class="vb-row-gloss">{gloss}</span>
        </span>
        {!isOpen && shown.length > 0 && (
          <span class="vb-row-forms" lang={language}>
            {shown.map((form, i) => (
              <span key={form.word}>
                {i > 0 && ', '}
                <PanelWord word={form.word} level={form.level}>
                  {form.word}
                </PanelWord>
              </span>
            ))}
            {forms.length > shown.length && <span class="vb-quiet">, and {formatCount(forms.length - shown.length)} more</span>}
          </span>
        )}
      </button>
      <PlacedMessage place="vocab-row" itemKey={group.key} class="vb-row-message" />
      {isOpen && peek(group)}
    </li>
  );
}
