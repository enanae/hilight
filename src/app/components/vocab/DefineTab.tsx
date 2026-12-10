/**
 * The Vocabulary word page's Define tab, its first (Ane, 10 Dec, option A of the round "Show all definitions on the
 * word page"): the reader's note at the top, then every definition of the word, grouped by word type, and by the
 * dictionary word they belong to where the word is also a form of another (bajo, bajar: "bajo is the yo form of
 * bajar, in the present (indicative)"). Each group is a pick-one column, as the word panel's Define tab draws it, the
 * definition the page shows outlined. Choosing one saves it as the word's pick everywhere, as the panel does (Ane's
 * choice, 10 Dec), and sets the line under the word, Forms, Family and History.
 */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { getDictionarySetting } from '../../../dictionary/settings';
import { wiktionaryPageUrl } from '../../../dictionary/wiktionary';
import { notes } from '../../../notes/notes';
import { notesVersion } from '../../../notes/store';
import type { DictionaryEntry, LookupResult } from '../../../types';
import { offerUndo } from '../../popup-undo';
import { cardHolding, placeWords, tablesFor } from '../word-panel/FormCard';
import { LookupFailed } from '../word-panel/LookupFailed';
import { NoteBox } from '../word-panel/NoteTab';
import { formLines } from '../word-panel/senses';
import type { ChosenSense, DefineGroup } from './define-groups';
import { useParadigms } from './use-paradigms';

export function DefineTab(props: {
  word: string;
  language: string;
  result: LookupResult | null;
  groups: readonly DefineGroup[];
  chosen: ChosenSense | null;
  onChoose(text: string): void;
}): JSX.Element {
  const { word, language, result, groups, chosen, onChoose } = props;
  const entry = result?.ok ? result.entry : null;
  return (
    <div class="vt-define">
      <WordNoteTop key={word} word={word} language={language} />
      {groups.length === 0 ? (
        result && !result.ok && result.reason !== 'not-found' ? (
          <LookupFailed reason={result.reason} />
        ) : (
          <p class="vt-word-empty">{result ? 'No definitions to show for this word.' : 'Looking up…'}</p>
        )
      ) : (
        groups.map((group) => (
          <section key={`${group.word}\n${group.kind}`} class="vt-define-group" aria-label={group.own ? group.kind || 'Definitions' : `${group.word}, ${group.kind}`}>
            {group.own ? (
              group.kind && <p class="vt-define-kind">{capital(group.kind)}</p>
            ) : (
              <>
                <p class="vt-define-word">
                  <span class="vt-define-other book-lang" lang={language}>
                    {group.word}
                  </span>
                  {group.kind && <span class="vt-define-kind-beside">{group.kind}</span>}
                </p>
                <FormOfLine word={word} other={group.word} entry={entry} language={language} />
              </>
            )}
            <div class="joined-row joined-column meanings-list" role="group" aria-label="Definitions">
              {group.senses.map((sense) => {
                const here = chosen?.sense === sense;
                return (
                  <button key={sense.text} type="button" class={here ? 'meanings-pick here' : 'meanings-pick'} aria-pressed={here} onClick={() => onChoose(sense.text)}>
                    {sense.text}
                  </button>
                );
              })}
            </div>
          </section>
        ))
      )}
      {entry && getDictionarySetting(language) === null && (
        <p class="vt-define-source">
          From{' '}
          <a href={wiktionaryPageUrl(entry.word, language)} target="_blank" rel="noopener noreferrer">
            Wiktionary
          </a>
        </p>
      )}
    </div>
  );
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * What form of the other word this word is, in a sentence: "bajo is the yo form of bajar, in the present
 * (indicative)", from the word's table where it has one, else the dictionary's own line ("first-person singular
 * present indicative of bajar"). Nothing when neither says.
 */
function FormOfLine({ word, other, entry, language }: { word: string; other: string; entry: DictionaryEntry | null; language: string }): JSX.Element | null {
  const paradigms = useParadigms(language);
  const lines = formLines(entry).filter((line) => !line.lemma || line.lemma === other);
  const described = lines.map((line) => line.text).join('; ');
  const found = paradigms && paradigms !== 'loading' ? tablesFor(paradigms, other, word, language) : null;
  const card = found && found.word === other ? cardHolding(found.tables, word, language, described) : null;
  const placed = card ? placeWords(card, other) : null;
  const said = placed ?? lines[0]?.text.trim().replace(/[.;:]+$/, '') ?? null;
  if (!said) return null;
  return (
    <p class="vt-define-line">
      <span class="book-lang" lang={language}>
        {word}
      </span>
      {/^(the|an?) /i.test(said) ? ` is ${said}` : /^\p{Ll}/u.test(said) ? ` is the ${said}` : `: ${said}`}
    </p>
  );
}

/**
 * The word's note, at the top of Define (the Note tab moved here, so that the word page keeps five tabs): the note
 * itself once there is one, else "Add a note", which opens the field. Saved as the Note tab saved it.
 */
function WordNoteTop({ word, language }: { word: string; language: string }): JSX.Element {
  notesVersion.value;
  useEffect(() => {
    void notes.load(language).then(() => notesVersion.value++);
  }, [language]);
  const stored = notes.get(language, word) ?? '';
  const [open, setOpen] = useState(false);
  if (!open && !stored.trim()) {
    return (
      <button type="button" class="btn btn-secondary btn-small vt-define-add-note" onClick={() => setOpen(true)}>
        Add a note
      </button>
    );
  }
  return (
    <div class="vt-define-note">
      <NoteBox
        stored={stored}
        printed={word}
        line="Saved with the word as you type."
        autoFocus={open && !stored.trim()}
        save={(text, before) =>
          void notes.set(language, word, text).then(() => {
            notesVersion.value++;
            if (before.trim() && !text.trim()) offerUndo('Note removed', () => notes.set(language, word, before).then(() => notesVersion.value++));
          })
        }
      />
    </div>
  );
}
