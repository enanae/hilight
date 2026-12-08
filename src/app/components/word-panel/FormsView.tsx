/**
 * The panel's Forms tab (story R8): what form this is ("rozaba: first-person
 * singular imperfect of rozar"), the word's forms met so far wearing their
 * marks (each answers a tap and a hold as in the book). The ways to correct the word, and the choice of which word its level follows, are on the Fix tab
 * (stories FX1 and FX4). Placeholder text, for the writer.
 */
import { useEffect, useState } from 'preact/hooks';
import { forms } from '../../../phrases/forms';
import { normalizeWord } from '../../../text/tokenizer';
import { chunksDrawn } from '../../../phrases/recognise';
import type { DictionaryEntry } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { language } from '../../state';
import { PanelWord } from '../vocab/PanelWord';
import { formLines, lemmaOf } from './senses';

export function FormsView(props: { word: string; printed: string; entry: DictionaryEntry | null }) {
  const { word, printed, entry } = props;
  const [, redraw] = useState(0);
  useEffect(() => vocabulary.subscribe(() => redraw((n) => n + 1)), []);
  chunksDrawn.value;
  const lang = language.value;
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
        ) : normalizeWord(lemma, lang) !== word || normalizeWord(printed, lang) !== word ? (
          // The dictionary's lemma, or the analyser's (Korean 듣고 is saved as 듣다): the printed word is a form of it.
          // A noun's lemma keeps its capital (Schwester, saved as schwester): it is the word itself (first-page check).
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
    </div>
  );
}
