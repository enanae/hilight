/**
 * A saved phrase's definition where it is listed or practised (stories PD6 and PD7): the definition with its source
 * label; with none, "No translation yet:" and why, with Get it and, when asked for or when nothing can be found,
 * Add a definition, which opens a one-line box in place (PD4's box).
 *
 * Get it looks the phrase up in the dictionary (PD2), then translates it as the phrase panel does, asking about a
 * download first where one is needed; what comes is kept with the phrase.
 */
import type { JSX } from 'preact';
import { whileWorking } from '../../while-working';
import { useState } from 'preact/hooks';
import { definitionOf, ownDefinition, withFound, type Found } from '../../../phrases/definition';
import { lookUpPhrase } from '../../../phrases/dictionary';
import { phraseStore, type SavedPhrase } from '../../../phrases/store';
import { noDefinitionYet, nothingFoundLine, type NoTranslation } from '../../../phrases/why-none';
import { languageName } from '../../state';
import { Icon } from '../Icon';
import { PhraseTranslation } from '../PhraseTranslation';
import { DefinitionBox, SourceLabel, useNoTranslation } from '../word-panel/PhraseDefinition';
import { deviceSaysOffline } from '../../../dictionary/network';
import { WaitWords } from '../WaitWords';

/** Keep what was found with the saved phrase, where it has nothing (PD1); the reader's own replaces a dictionary entry. */
async function keep(row: SavedPhrase, found: Found): Promise<void> {
  const now = phraseStore.get(row.language, row.id) ?? row;
  const next = withFound(now, found);
  if (next !== now) await phraseStore.put(next);
}

/** Why the phrase has none, said in the list (the past offline reason is now's). */
export function missingText(reason: NoTranslation | null, language: string): string {
  return reason ? noDefinitionYet(reason, languageName(language)) : 'No definition yet';
}

const stop = (event: Event) => event.stopPropagation();

type Getting = { kind: 'idle' } | { kind: 'looking' } | { kind: 'translating' } | { kind: 'offline' };

export function PhraseDefinitionLine({
  row,
  addAlways = false,
  brief = false,
  class: extra,
  onResize,
  plain = false,
  editable = false,
}: {
  row: SavedPhrase;
  /** Offer Add a definition beside Get it from the start (the list's No translation view, a Practice card's back). */
  addAlways?: boolean;
  /** Says only "No translation yet", without why (a Practice card's back). */
  brief?: boolean;
  class?: string;
  onResize?(): void;
  /** No label saying where the definition is from: the phrase's page, as the low panel (Ane, 10 Dec). */
  plain?: boolean;
  /** A button after the definition puts the reader's own in its place: the phrase's page (Ane, 10 Dec: a translation cut short, "Snagged his", could not be fixed). */
  editable?: boolean;
}): JSX.Element {
  const shown = definitionOf(row);
  const reason = useNoTranslation(row.language, shown === null && !brief);
  const [getting, setGetting] = useState<Getting>({ kind: 'idle' });
  const [box, setBox] = useState(false);
  const [nothing, setNothing] = useState(false);
  const cls = extra ? `phrase-definition-line ${extra}` : 'phrase-definition-line';

  if (shown && box && editable) {
    return (
      <DefinitionBox
        buttonClass="panel-button"
        initial={shown.text}
        onDone={(text) => {
          setBox(false);
          const definition = ownDefinition(text);
          if (definition) void keep(row, { definition, translation: null });
        }}
        onLeave={() => setBox(false)}
      />
    );
  }
  if (shown) {
    return (
      <span class={cls}>
        <span class="phrase-definition-line-text">{shown.shown}</span>
        {!plain && <SourceLabel source={shown.source} />}
        {editable && (
          <button type="button" class="practice-check-button phrase-definition-fix" aria-label="Write your own definition" title="Write your own definition" onClick={(event) => (event.stopPropagation(), setBox(true))}>
            <Icon name="tab-fix" size={20} />
          </button>
        )}
      </span>
    );
  }

  async function getIt(): Promise<void> {
    setGetting({ kind: 'looking' });
    const entry = await lookUpPhrase(row.language, row.text, row.words);
    if (entry.kind === 'found') {
      await keep(row, { definition: entry.definition, translation: null });
      return;
    }
    if (entry.kind === 'offline' && deviceSaysOffline()) {
      setGetting({ kind: 'offline' });
      return;
    }
    setGetting({ kind: 'translating' });
  }

  const add = (
    <button type="button" class="panel-button" onClick={() => setBox(true)}>
      Add a definition
    </button>
  );
  const boxView = box && (
    <DefinitionBox
      buttonClass="panel-button"
      initial=""
      onDone={(text) => {
        setBox(false);
        const definition = ownDefinition(text);
        if (definition) void keep(row, { definition, translation: null });
      }}
      onLeave={() => setBox(false)}
    />
  );
  return (
    // A press on the row's text opens the phrase, as on the rest of the row; its buttons and box are their own presses.
    <div class={`${cls} phrase-definition-missing`}>
      {getting.kind === 'translating' ? (
        <div class="phrase-definition-asking" onClick={stop}>
          <PhraseTranslation
            text={row.text}
            sentence={row.sentence}
            language={row.language}
            noun="phrase"
            saved
            labelled
            noneLine={(why) => nothingFoundLine(why, languageName(row.language))}
            onResize={onResize ?? (() => {})}
            onTranslated={(translation) => void keep(row, { definition: null, translation })}
            onNone={() => setNothing(true)}
            extra={() => !box && add}
          />
        </div>
      ) : (
        <>
          <span class="phrase-definition-line-missing">
            {getting.kind === 'looking' ? <WaitWords>Looking up…</WaitWords> : getting.kind === 'offline' ? 'You are offline. HiLight looks up this phrase again when you are back online.' : missingText(brief ? null : reason, row.language)}
          </span>
          {!box && (
            <span class="phrase-definition-actions" onClick={stop}>
              <button type="button" class="panel-button" disabled={getting.kind === 'looking'} onClick={whileWorking(() => getIt())}>
                Get definition
              </button>
              {(addAlways || nothing || getting.kind === 'offline') && add}
            </span>
          )}
        </>
      )}
      {boxView}
    </div>
  );
}
