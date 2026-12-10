/**
 * The panel's Forms tab (story R8): what form this is ("rozaba: first-person
 * singular imperfect of rozar"), the word's forms met so far wearing their
 * marks (each answers a tap and a hold as in the book). The ways to correct the word, and the choice of which word its level follows, are on the Fix tab
 * (stories FX1 and FX4). Under the pair, the tense or grid that holds this form (FormCard.tsx, 9 Dec). Placeholder text, for the writer.
 */
import { useEffect, useState } from 'preact/hooks';
import { forms } from '../../../phrases/forms';
import { normalizeWord } from '../../../text/tokenizer';
import { chunksDrawn } from '../../../phrases/recognise';
import type { Definition, DictionaryEntry } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { language } from '../../state';
import { PanelWord } from '../vocab/PanelWord';
import { formLines, lemmaOf, type Sense } from './senses';
import { useParadigms } from '../vocab/use-paradigms';
import { cardHolding, FormCard, placeWords, tablesFor } from './FormCard';

/** `shown`: the meaning the panel shows; the forms named are those of its dictionary entry (see formLines). */
export function FormsView(props: { word: string; printed: string; entry: DictionaryEntry | null; shown?: Sense | null }) {
  const { word, printed, entry, shown = null } = props;
  const [, redraw] = useState(0);
  useEffect(() => vocabulary.subscribe(() => redraw((n) => n + 1)), []);
  chunksDrawn.value;
  const lang = language.value;
  const paradigms = useParadigms(lang);
  const lines = formLines(entry, shown);
  const described = lines.map((line) => line.text).join('; ');
  const named = linesLemma(entry, lines, word) ?? (lines.length < formLines(entry).length ? null : lemmaOf(entry, word)) ?? word;
  // The tense or grid that holds this form (puedo: the present, yo puedo beside nosotros podemos).
  const found = paradigms && paradigms !== 'loading' ? tablesFor(paradigms, named, printed, lang) : null;
  const card = found ? cardHolding(found.tables, printed, lang, described) : null;
  // Where the dictionary named no other word, the table's word is the dictionary form (ocupadas: ocupado).
  const lemma = card && found && normalizeWord(named, lang) === normalizeWord(printed, lang) ? found.word : named;
  const known = [...new Set([lemma, ...forms.formsOf(lang, lemma), word])];
  // The dictionary form and this one, drawn big (word panel tabs round, 9 Dec: "lesen → lese"), when they differ; the
  // other forms met so far follow as before.
  const pair = normalizeWord(lemma, lang) !== normalizeWord(printed, lang);
  const vague = lines.every((line) => /^(an? )?(inflection|form) of\b/i.test(line.text.trim()));
  const placed = card && pair && vague ? placeWords(card, lemma) : null;
  // With the card, the forms met so far need no list of their own: the card's forms wear their marks.
  const others = card ? [] : pair ? known.filter((form) => form !== lemma && form !== word) : known;
  return (
    <div class="forms-view">
      {pair && (
        <p class="forms-pair book-lang" lang={lang} dir="auto">
          <PanelWord word={lemma} level={vocabulary.level(lang, lemma)} lang={lang} class="forms-chip">
            {lemma}
          </PanelWord>
          <span class="forms-arrow" aria-label="becomes">
            →
          </span>
          {/* The form in the book wears its level, as everywhere, and an ink ring that picks it out (Ane, 10 Dec). */}
          <PanelWord word={printed} level={vocabulary.level(lang, printed)} lang={lang} class="forms-chip forms-this">
            {printed}
          </PanelWord>
        </p>
      )}
      <p class="forms-what">
        {placed ? (
          // The table says more than a dictionary line that only names the word (Ane, 9 Dec: more than "inflection of").
          <>
            <span lang={lang}>{printed}</span> is {placed}.
          </>
        ) : lines.length > 0 ? (
          <>
            <span lang={lang}>{printed}</span>: {described}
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
      {card && <FormCard found={card} printed={printed} lang={lang} />}
      {others.length > 0 && (
      <div class="forms-chips book-lang" lang={lang}>
        {others.map((form) => (
          <PanelWord key={form} word={form} level={vocabulary.level(lang, form)} lang={lang} class="forms-chip">
            {form}
          </PanelWord>
        ))}
      </div>
      )}
    </div>
  );
}

/** The dictionary form the lines name, other than the word: the entry's own pick when they name it (vive: vivir). */
function linesLemma(entry: DictionaryEntry | null, lines: readonly Definition[], word: string): string | null {
  const named = lines.flatMap((line) => (line.lemma && line.lemma !== word ? [line.lemma] : []));
  return named.find((lemma) => lemma === entry?.lemma) ?? named[0] ?? null;
}
