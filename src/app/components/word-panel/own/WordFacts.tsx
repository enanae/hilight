/**
 * Word forms, word family and word history on the reader's own word panel: each in one line, and in a button that says the
 * most important of it. The word's page in Vocabulary has all of them in full. A word's
 * history is fetched only when the part is shown.
 */
import type { ComponentChildren, JSX } from 'preact';
import { useState } from 'preact/hooks';
import { familyOf } from '../../../../families/families';
import { circleGloss } from '../../../../families/tree';
import { countForms, fewForms, formCards } from '../../../../forms/few-forms';
import type { LaidTable } from '../../../../forms/paradigm-layout';
import type { PartId } from '../../../../word-panel/parts';
import { readableHistory } from '../../../../dictionary/wiktionary-history';
import { isChangingPanel } from '../../../own-word-panel';
import { useFamilyFile } from '../../../use-language-file';
import { useParadigms } from '../../vocab/use-paradigms';
import { useWordHistory, type ShownHistory } from '../../vocab/WordHistory';
import { tablesFor } from '../FormCard';
import type { WordShown } from '../LowLine';
import { WaitWords } from '../../WaitWords';

export type FactId = 'forms' | 'family' | 'history';
export const isFact = (id: PartId): id is FactId => id === 'forms' || id === 'family' || id === 'history';

interface Fact {
  /** In a button, in place of its name. */
  short: string;
  full: ComponentChildren;
}

/** Undefined while it is looked for, null when nothing was found. */
type Found = Fact | null | undefined;

/** The word as the dictionary has it. */
const headwordOf = ({ facts, result, word }: WordShown): string => facts.base ?? (result?.ok ? result.entry.word : word);

const FINDING: Record<FactId, (shown: WordShown) => Found> = { forms: useForms, family: useFamily, history: useHistory };

const NOTHING: Record<FactId, string> = {
  forms: 'No other forms of this word were found.',
  family: 'No words in the same family were found.',
  history: 'No history of this word was found.',
};

/**
 * `asked`: the reader has pressed its button, so what was not found is said. Shown for every word, it leaves no line, except
 * while the panel is edited: a reader who adds it at such a word would think that it was not added (Ane, 29 Dec 2026).
 */
export function FactInFull({ id, shown, asked }: { id: FactId; shown: WordShown; asked: boolean }): JSX.Element | null {
  const found = FINDING[id](shown);
  if (found) return <>{found.full}</>;
  return asked || isChangingPanel() ? <p class="own-panel-nothing">{found === null ? NOTHING[id] : <WaitWords>Looking up…</WaitWords>}</p> : null;
}

/** What its button says: the most important of it, or its name until that is found. */
export function FactInShort({ id, shown, name }: { id: FactId; shown: WordShown; name: string }): JSX.Element {
  const found = FINDING[id](shown);
  return found ? (
    <span class="book-lang" lang={shown.lang}>
      {found.short}
    </span>
  ) : (
    <span>{name}</span>
  );
}

/** The most important of it, for the list of what can be added. */
export function FactSample({ id, shown }: { id: FactId; shown: WordShown }): JSX.Element | null {
  const found = FINDING[id](shown);
  return found ? <span lang={shown.lang}>{found.short}</span> : null;
}

function useForms(shown: WordShown): Found {
  const paradigms = useParadigms(shown.lang);
  if (paradigms === 'loading') return undefined;
  const tables = paradigms && tablesFor(paradigms, headwordOf(shown), shown.word, shown.lang)?.tables;
  if (!tables || countForms(tables) < 2) return null;
  const others = fewForms(tables).filter((form) => form !== shown.word);
  return { short: others.slice(0, 2).join(', '), full: <Forms tables={tables} shown={shown} /> };
}

function Forms({ tables, shown: { lang, actions } }: { tables: readonly LaidTable[]; shown: WordShown }): JSX.Element {
  const [all, setAll] = useState(false);
  const few = fewForms(tables);
  const count = countForms(tables);
  if (all) {
    return (
      <dl class="own-panel-forms">
        {formCards(tables).map(({ title, cells }, i) => (
          <div key={i}>
            <dt>{title}</dt>
            <dd class="book-lang" lang={lang}>
              {[...new Set(cells.map(({ form }) => form))].join(', ')}
            </dd>
          </div>
        ))}
      </dl>
    );
  }
  return (
    <>
      <span class="book-lang" lang={lang}>
        {few.join(', ')}
      </span>
      {count > few.length && (
        <button
          type="button"
          class="panel-button own-panel-rest"
          onClick={() => {
            actions?.onHold?.();
            setAll(true);
          }}
        >
          Show all {count} forms
        </button>
      )}
    </>
  );
}

const RELATIVES = 4;

function useFamily(shown: WordShown): Found {
  const data = useFamilyFile(shown.lang);
  if (data === undefined) return undefined;
  const relatives = (data && familyOf(data, headwordOf(shown))?.relatives.slice(0, RELATIVES)) ?? [];
  if (relatives.length === 0) return null;
  const full = (
    <ul class="own-panel-family">
      {relatives.map(({ word, v, g }) => (
        <li key={word}>
          <span class="book-lang" lang={shown.lang}>
            {v ?? word}
          </span>{' '}
          <span class="own-panel-gloss">{circleGloss(g)}</span>
        </li>
      ))}
    </ul>
  );
  return { short: relatives[0]!.v ?? relatives[0]!.word, full };
}

function useHistory(shown: WordShown): Found {
  const history = useWordHistory(shown.lang, headwordOf(shown), shown.sense?.partOfSpeech || null);
  if (!history) return history;
  const { short, full } = historyLine(history, shown.lang);
  return short ? { short, full } : null;
}

/** "Latin focus, Old Spanish fogar", oldest first; the parts it was put together from; or what the dictionary says in a sentence. */
function historyLine({ steps, parts, first }: ShownHistory, lang: string): Fact {
  if (parts.length > 1) {
    const words = parts.map(({ word }) => word).join(' + ');
    return { short: words, full: <span class="book-lang" lang={lang}>{words}</span> };
  }
  if (steps.length === 0) return { short: '', full: null };
  const full = (
    <ol class="own-panel-history" aria-label={readableHistory(first)}>
      {steps.map(({ language, word, gloss }) => (
        <li key={language + word}>
          {language} <i dir="auto">{word}</i>
          {gloss && <span class="own-panel-gloss"> {gloss}</span>}
        </li>
      ))}
    </ol>
  );
  return { short: `${steps[0]!.language} ${steps[0]!.word}`, full };
}
