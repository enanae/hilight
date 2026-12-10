/**
 * The vocabulary panel's list of saved phrases (story VT9): one line each, as the word rows are: the phrase in its
 * level's mark (a small icon when it has a note) and its definition at the end, or "No translation yet". A tap opens
 * its sheet. In the "No translation" view (PD6) each row keeps the line that offers Get it and Add a definition.
 */
import type { JSX } from 'preact';
import { definitionOf } from '../../../phrases/definition';
import { shownRow } from '../../../phrases/dictionary-form';
import type { SavedPhrase } from '../../../phrases/store';
import { Icon } from '../Icon';
import { LevelMark } from '../LevelMark';
import { PhraseDefinitionLine } from './PhraseDefinitionLine';

/** `shown`: the phrase pointed at in the book (story W5), marked as the chosen row. */
export function PhraseList({
  phrases,
  formOf,
  language,
  onOpen,
  shown = null,
  missingView = false,
}: {
  phrases: SavedPhrase[];
  /** The phrase's dictionary form, shown in its row (Ane, 10 Dec), with the definition of that form. */
  formOf(row: SavedPhrase): string;
  language: string;
  onOpen(row: SavedPhrase): void;
  shown?: string | null;
  /** The list shows only the phrases with no translation (PD6): each offers Get it and Add a definition. */
  missingView?: boolean;
}): JSX.Element {
  return (
    <ul class="vb-list vb-phrases">
      {phrases.map((saved) => {
        const row = shownRow(saved, formOf(saved));
        const definition = definitionOf(row);
        return (
          <li key={row.id} class={'vb-row vb-item' + (row.id === shown ? ' shown kb' : '')} data-id={row.id}>
            <button type="button" class="vb-row-btn vb-phrase-head" onClick={() => onOpen(saved)}>
              <span class="vb-row-line">
                <LevelMark level={row.level} class="vb-row-word vb-phrase-text" lang={language}>
                  {row.text}
                </LevelMark>
                {row.note && (
                  <span class="vb-note-mark" title="Has a note">
                    <Icon name="note" size={16} />
                    <span class="visually-hidden">Has a note</span>
                  </span>
                )}
                <span class={'vb-row-gloss' + (definition ? '' : ' vb-row-gloss-missing')} dir="auto">
                  {definition ? definition.text : 'No definition yet'}
                </span>
                <Icon name="chevron-right" size={18} class="vb-row-open" />
              </span>
            </button>
            {missingView && <PhraseDefinitionLine row={saved} addAlways class="vb-phrase-translation vt-phrase-missing" />}
          </li>
        );
      })}
    </ul>
  );
}
