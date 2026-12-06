/**
 * The vocabulary panel's list of saved phrases: the phrase (a small icon when it has a note), its definition with its
 * source (PD1) or "No translation yet" with Get it (PD6), the note, its sentence, and the other shapes kept with it; a
 * tap opens its sheet. The definition's buttons are their own presses; a filled definition is changed in the sheet.
 */
import type { JSX } from 'preact';
import { displayLevel } from '../../../levels/config';
import type { SavedPhrase } from '../../../phrases/store';
import { levels } from '../../state';
import { Icon } from '../Icon';
import { LevelMark, levelName } from '../LevelMark';
import { PhraseDefinitionLine } from './PhraseDefinitionLine';

/** `shown`: the phrase pointed at in the book (story W5), marked as the chosen row. */
export function PhraseList({
  phrases,
  language,
  onOpen,
  shown = null,
  missingView = false,
}: {
  phrases: SavedPhrase[];
  language: string;
  onOpen(row: SavedPhrase): void;
  shown?: string | null;
  /** The list shows only the phrases with no translation (PD6): each offers Add a definition beside Get it. */
  missingView?: boolean;
}): JSX.Element {
  const config = levels.value;
  return (
    <ul class="vb-list vb-phrases">
      {phrases.map((row) => (
        <li key={row.id} class={row.id === shown ? 'vb-item shown' : 'vb-item'} data-id={row.id}>
          {/* The whole row opens the phrase; its head is the button for the keyboard and for screen readers. */}
          <div class="vb-phrase-row" onClick={() => onOpen(row)}>
            <button type="button" class="vb-phrase-head" title="Open this phrase" onClick={(event) => (event.stopPropagation(), onOpen(row))}>
              <LevelMark level={row.level} class="vb-phrase-text" lang={language}>
                {row.text}
              </LevelMark>
              {row.note && (
                <span class="vb-note-mark" title="Has a note">
                  <Icon name="note" size={16} />
                  <span class="visually-hidden">Has a note</span>
                </span>
              )}
              <span class="vb-badge vb-badge-quiet">{levelName(config, displayLevel(config, row.level))}</span>
            </button>
            <PhraseDefinitionLine row={row} addAlways={missingView} class="vb-phrase-translation" />
            {row.note && (
              <span class="vb-note-text" dir="auto">
                {row.note}
              </span>
            )}
            {row.sentence && (
              <span class="vb-phrase-sentence" lang={language} dir="auto">
                {row.sentence}
              </span>
            )}
            {/* Other shapes kept as the same expression (src/phrases/variants.ts). */}
            {row.variants?.map((variant) => (
              <span key={variant.forms.join(' ')} class="vb-phrase-variant">
                Also as{' '}
                <span lang={language} dir="auto">
                  {variant.text}
                </span>
                {variant.sentence && (
                  <span class="vb-phrase-sentence" lang={language} dir="auto">
                    {variant.sentence}
                  </span>
                )}
              </span>
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}
