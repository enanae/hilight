/**
 * The panel's Forms tab (story R8): what form this is ("rozaba: first-person
 * singular imperfect of rozar"), the word's forms met so far wearing their
 * marks (each answers a tap and a hold as in the book), which word its level
 * follows when there is a choice ("Counts as"), a saved phrase in another shape
 * it is part of, and the ways to correct the word: "Fix this word" and
 * "This is a name". Placeholder text, for the writer.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { entryForms, forms } from '../../../phrases/forms';
import { chunksDrawn } from '../../../phrases/recognise';
import { normalizeWord } from '../../../text/tokenizer';
import type { DictionaryEntry } from '../../../types';
import { isNotForMe, notForMeVersion, setNotForMe } from '../../../vocab/not-for-me';
import { vocabulary } from '../../../vocab/vocabulary';
import { pressedWordSpan } from '../../actions';
import { setDictionaryForm } from '../../corrections';
import { language } from '../../state';
import { keepWordAfter, toggleName } from '../../word-mode';
import { PanelWord } from '../vocab/PanelWord';
import { formLines, lemmaOf } from './senses';

export function FormsView(props: { word: string; printed: string; entry: DictionaryEntry | null; marks: boolean; nameLabel: string | null; onFix: (() => void) | null }) {
  const { word, printed, entry, marks, nameLabel, onFix } = props;
  const [, redraw] = useState(0);
  useEffect(() => vocabulary.subscribe(() => redraw((n) => n + 1)), []);
  chunksDrawn.value;
  const lang = language.value;
  void notForMeVersion.value;
  const aside = isNotForMe(lang, word);
  const lines = formLines(entry);
  const lemma = lemmaOf(entry, word) ?? word;
  const known = [...new Set([lemma, ...forms.formsOf(lang, lemma), word])];
  return (
    <div class="forms-view">
      <p class="forms-what">
        {lines.length > 0 ? (
          <>
            <span lang={lang}>{printed}</span>: {lines.join('; ')}
          </>
        ) : lemma !== word || normalizeWord(printed, lang) !== word ? (
          // The dictionary's lemma, or the analyser's (Korean 듣고 is saved as 듣다): the printed word is a form of it.
          <>
            <span lang={lang}>{printed}</span> is a form of <span lang={lang}>{lemma}</span>.
          </>
        ) : (
          <>
            <span lang={lang}>{printed}</span> is the dictionary form.
          </>
        )}
      </p>
      <div class="forms-chips book-lang" lang={lang}>
        {known.map((form) => (
          <PanelWord key={form} word={form} level={vocabulary.level(lang, form)} lang={lang} class="forms-chip">
            {form}
          </PanelWord>
        ))}
      </div>
      {marks && statusOwner(word, entry)}
      {(onFix || nameLabel || aside) && (
        <div class="forms-fixes">
          {onFix && (
            <button type="button" class="panel-button" onClick={onFix}>
              Fix this word
            </button>
          )}
          {nameLabel && (
            <button type="button" class="panel-button" aria-keyshortcuts="I" onClick={toggleName}>
              {nameLabel}
            </button>
          )}
          {aside && (
            // Put aside with Not for me in a sort (story SP11): this gives it back to the levels, unknown.
            <button type="button" class="panel-button" onClick={() => setNotForMe(lang, [word], false)}>
              Undo: {word} is Not for me
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Which word the level belongs to, when the entry or the table of forms gives
 * the word more than one dictionary form ("dragen": drage, dra): the reader
 * chooses which one the level follows; the choice is kept as a correction (the
 * word is then saved and looked up as that form). Null when there is no choice.
 */
function statusOwner(word: string, entry: DictionaryEntry | null): ComponentChildren {
  const lang = language.value;
  const owner = vocabulary.levelWord(lang, word);
  // The word as printed: a word saved under a corrected dictionary form is corrected again from its printed form.
  const span = pressedWordSpan();
  const printed = (span && span.dataset.word === word && normalizeWord(span.textContent ?? '', lang)) || word;
  const fromEntry = entry ? entryForms(word, entry).map((form) => normalizeWord(form, lang)) : [];
  const offered = [...new Set([...fromEntry, ...forms.candidates(lang, printed)])];
  if (offered.length <= 1) return null;
  const current = offered.includes(owner) ? owner : offered[0];
  return (
    <div class="hl-popup-owner" role="group" aria-label="Counts as" title="Which word this is a form of. It shares that word's level.">
      <span>Counts as</span>
      {offered.map((form) => (
        <button
          key={form}
          type="button"
          class="panel-button hl-popup-owner-form"
          lang={lang}
          aria-pressed={form === current}
          onClick={() => {
            // Kept as "Fix this word" is: the words are split again, and the panel opens anew on the same word.
            if (form !== current) keepWordAfter(() => setDictionaryForm(lang, printed, form, { itself: form === printed }));
          }}
        >
          {form}
        </button>
      ))}
    </div>
  );
}
