/**
 * Check or fix the definition a Practice card uses (stories PD1 to PD7, round "practice-definition-check"): a button
 * after the definition opens a low sheet over the card with every definition of the word, the one in use ticked, where
 * they come from, and the ways to fix it: pick another (kept as the word panel keeps a pick), write your own in a note,
 * or report it. The card, its progress dots and its answer buttons stay where they are underneath.
 */
import { ACTION_KEYS } from '../../action-keys';
import type { JSX } from 'preact';
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { sourceOf } from '../../../dictionary/definition-memory';
import { partOfSpeechLabel, wiktionaryPageUrl } from '../../../dictionary/wiktionary';
import { notes } from '../../../notes/notes';
import type { Definition, DictionaryEntry } from '../../../types';
import { reportProblemUrl } from '../../feedback';
import { lastInput } from '../../input-modality';
import { languageName } from '../../state';
import { DefinitionText, NamingText } from '../BookPieces';
import { Icon } from '../Icon';
import { NoteEditor } from '../NoteField';
import { withHidden } from './card-parts';
import { forms } from '../../../phrases/forms';
import { normalizeWord } from '../../../text/tokenizer';
import { undoSet, vocabulary } from '../../../vocab/vocabulary';
import { standsFor } from '../../../vocab/stands-for';
import { splitAtWord } from '../../sentence-help';
import { showUndo } from '../../state';

/** How a pick was made: whether the card shows answers to pick from, and whether the card still hides the word. */
export interface DefinitionPicked {
  answersShown: boolean;
  wordHidden: boolean;
}

/** What the sheet is about: the word, its entry as the card uses it, and how the card shows it now. */
export interface DefinitionCheck {
  lang: string;
  word: string;
  entry: DictionaryEntry;
  /** The card's sentence, sent with a report. */
  sentence: string | null;
  /** Before Produce or Choose shows the word: the sheet must not name it. */
  wordHidden: boolean;
  /** The card has answers to pick from (Recognise, Choose): a pick waits for the next card. */
  answersShown: boolean;
  onPick(text: string, picked: DefinitionPicked): void;
}

/**
 * The senses the card can ask, in the order the card uses them: the word's own, then its dictionary form's. A line
 * that only points to another word ("alternative form of fôr") is left out while there is a definition: it is no
 * meaning to practise (Ane, 11 Dec 2026, Norwegian "for").
 */
export function sensesOf(entry: DictionaryEntry): Definition[] {
  const own = entry.definitions.filter((d) => !d.formOf);
  const lemma = (entry.lemmaDefinitions ?? []).filter((d) => !d.formOf && !own.some((o) => o.text === d.text));
  const all = [...own, ...lemma];
  const meanings = all.filter((d) => !ONLY_ANOTHER_SPELLING.test(d.text));
  return meanings.length > 0 ? meanings : all;
}

/** A line that only names another spelling of the word ("alternative form of fôr", "obsolete spelling of hvad"). */
const ONLY_ANOTHER_SPELLING = /^(?:[\p{L}-]+ ){1,2}(?:form|spelling) of \S+\.?$/iu;

/**
 * Each sense's label in the sheet, as the word panel's list gives it (MeaningsView): its word class where they differ,
 * and the word it belongs to where they come from more than one ("verb · fare" under Norwegian "for", whose own senses
 * are "preposition", "adverb"...: without it, fare's "go; travel" read as a meaning of for). A word the card still
 * hides is not named.
 */
export function senseLabels(senses: readonly Definition[], word: string, hide: readonly string[]): string[] {
  const kinds = senses.map((sense) => partOfSpeechLabel(sense.partOfSpeech));
  const mixed = new Set(kinds).size > 1;
  const ofSeveral = new Set(senses.map((sense) => sense.of ?? word)).size > 1;
  return senses.map((sense, i) => {
    const of = sense.of ?? word;
    return [mixed ? kinds[i] : '', ofSeveral && !hide.includes(of) ? of : ''].filter(Boolean).join(' · ');
  });
}

/** The round button after the definition that opens the sheet (PD1). */
/**
 * `later`: the button is not offered yet (a Recognise card before its pick, where the definitions would give the answer
 * away), but its room is kept, so that nothing on the card moves when it comes (Ane, 10 Dec).
 */
export function DefinitionCheckButton({ onOpen, later = false }: { onOpen(): void; later?: boolean }): JSX.Element {
  return (
    <button
      type="button"
      class={later ? 'practice-check-button practice-check-later' : 'practice-check-button'}
      aria-hidden={later ? 'true' : undefined}
      tabIndex={later ? -1 : undefined}
      disabled={later}
      aria-label="Check or fix the definition"
      title={`Check or fix the definition (${ACTION_KEYS.fix})`}
      aria-keyshortcuts={ACTION_KEYS.fix}
      onClick={(event) => {
        // The card shows its answer on a tap; this button only opens the sheet.
        event.stopPropagation();
        onOpen();
      }}
    >
      <Icon name="tab-fix" size={22} />
    </button>
  );
}

/** Where the definitions come from, as the sheet names it (PD2). */
function sourceName(lang: string): string {
  return sourceOf(lang).template ? 'your dictionary' : 'Wiktionary';
}

/** A new GitHub issue about the definition, filled in so that the reader only has to send it (PD7). */
export function reportUrl(check: Pick<DefinitionCheck, 'lang' | 'word' | 'entry' | 'sentence'>): string {
  return reportProblemUrl(`Wrong definition: ${check.word} (${languageName(check.lang)})`, [
    `Word: ${check.word}`,
    ...(check.sentence ? [`Sentence: ${check.sentence}`] : []),
    `Definition shown: ${sensesOf(check.entry)[0]?.text ?? ''}`,
    `From: ${sourceName(check.lang)}`,
    '',
    'What it should be:',
  ]);
}

/** The definition being checked now, or null: one sheet for the Practice place, opened from its card's button. */
const checking = signal<DefinitionCheck | null>(null);

/** Open the sheet for a card's definition. */
export function openDefinitionCheck(check: DefinitionCheck): void {
  checking.value = check;
}

/** Close the sheet; the card is as it was. */
export function closeDefinitionCheck(): void {
  checking.value = null;
}

/** The sheet, in the Practice place over its card while a definition is being checked (PD2); closed with the place. */
export function DefinitionsSheet(): JSX.Element | null {
  useEffect(() => closeDefinitionCheck, []);
  const check = checking.value;
  return check ? <OpenSheet key={check.word} check={check} onClose={closeDefinitionCheck} /> : null;
}

function OpenSheet({ check, onClose }: { check: DefinitionCheck; onClose(): void }): JSX.Element {
  const { lang, word, entry, wordHidden } = check;
  const sheet = useRef<HTMLDivElement>(null);
  const [writing, setWriting] = useState(false);
  const discard = useRef(false);
  useSheetCloses(sheet, writing ? () => ((discard.current = true), setWriting(false)) : onClose);
  const senses = sensesOf(entry);
  const hide = wordHidden ? [word] : [];
  const labels = senseLabels(senses, word, hide);
  const wiktionary = !sourceOf(lang).template;
  const pick = (sense: Definition, at: number) => {
    if (at > 0) check.onPick(sense.text, { answersShown: check.answersShown, wordHidden });
    onClose();
  };
  return (
    <div class="practice-sheet-scrim" onClick={onClose}>
      <div
        ref={sheet}
        class="practice-definitions-sheet"
        role="dialog"
        aria-modal="false"
        aria-labelledby="practice-definitions-title"
        onClick={(event) => event.stopPropagation()}
        // Keys pressed in the sheet stay in it: 1 or 2 on one of its buttons never answers the card behind it.
        onKeyDown={(event) => event.key !== 'Escape' && event.stopPropagation()}
      >
        <span class="practice-sheet-handle" aria-hidden="true" />
        <div class="practice-sheet-head">
          <h3 id="practice-definitions-title" class="practice-sheet-title">
            {wordHidden ? 'Definitions' : <>Definitions of <span lang={lang}>{word}</span></>}
          </h3>
          <p class="practice-sheet-source">
            <span>From {sourceName(lang)}</span>
            {wiktionary && !wordHidden && (
              <a class="btn btn-secondary btn-small" href={wiktionaryPageUrl(entry.word, lang)} target="_blank" rel="noopener noreferrer">
                Open the page
                <Icon name="out" class="btn-arrow" />
              </a>
            )}
          </p>
        </div>
        {writing ? (
          <div class="practice-sheet-note">
            <NoteEditor
              text={notes.get(lang, word)}
              onSave={(text) => void notes.set(lang, word, text)}
              onDone={() => setWriting(false)}
              discard={discard}
            />
          </div>
        ) : (
          <>
            <ul class="practice-sheet-senses" aria-label="Pick the definition to practise">
              {senses.map((sense, at) => (
                <li key={at}>
                  <button type="button" class="fix-row practice-sense" aria-current={at === 0 ? 'true' : undefined} onClick={() => pick(sense, at)}>
                    {sense.readings && sense.readings.length > 0 && (
                      <span class="practice-sense-reading" lang={`${lang}-Latn-pinyin`}>
                        {sense.readings[0]}
                      </span>
                    )}
                    <span class="practice-sense-text">
                      {/* The word it belongs to, and the book's words in a definition, in the book's face (style guide 6). */}
                      {labels[at] && (
                        <em class="practice-sense-label">
                          <NamingText text={labels[at]} words={[sense.of ?? word]} lang={lang} />{' '}
                        </em>
                      )}
                      {hide.length > 0 ? withHidden(sense.text, hide) : <DefinitionText text={sense.text} word={word} lang={lang} />}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {!wordHidden && <OtherWords check={check} onDone={onClose} />}
            <div class="practice-sheet-actions">
              <button type="button" class="btn btn-secondary" onClick={() => setWriting(true)}>
                Write your own
              </button>
              <a class="btn btn-secondary" href={reportUrl(check)} target="_blank" rel="noopener noreferrer">
                Report on GitHub
                <Icon name="out" class="btn-arrow" />
              </a>
            </div>
            {/* The report is a public GitHub issue with the card's sentence in it: said before it opens (C-050). */}
            <p class="hint">{check.sentence ? 'Anyone can read the report, and it includes the sentence.' : 'Anyone can read the report.'}</p>
          </>
        )}
        <button type="button" class="btn btn-secondary practice-sheet-close" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}

/**
 * The other dictionary forms the word as printed in the card's sentence can belong to: "botas" was saved as the
 * adjective boto, "blunt", and the sheet offered only boto's definitions, so the noun bota, boot, could not be picked
 * (Ane, 10 Dec 2026). Picking one reads that spelling as it from now on and moves the word's level there, with Undo.
 */
function OtherWords({ check, onDone }: { check: DefinitionCheck; onDone(): void }): JSX.Element | null {
  const { lang, word, sentence } = check;
  const around = sentence ? splitAtWord(sentence, lang, (key) => standsFor(key, word, lang)) : null;
  const printed = around ? normalizeWord(around.word, lang) : null;
  const others = printed ? forms.candidates(lang, printed).filter((form) => form !== word && form !== printed) : [];
  if (!printed || others.length === 0) return null;
  const pick = async (other: string) => {
    const level = vocabulary.level(lang, word);
    const changed = vocabulary.changedAt(lang, word);
    forms.readAs(lang, printed, other);
    const previous = await vocabulary.set(lang, [{ word: other, level, ...(changed !== undefined && { changed }) }, { word, level: 0 }], { exact: true, dated: true });
    const undo = undoSet(vocabulary, lang, previous);
    showUndo(`HiLight now reads “${printed}” as a form of ${other}.`, async () => {
      forms.readAs(lang, printed, word);
      await undo();
    }, { place: 'practice-card', key: word });
    onDone();
  };
  return (
    <div class="practice-sheet-others">
      <p class="practice-sheet-others-title">
        Or is <span lang={lang}>{printed}</span> a form of another word?
      </p>
      <div class="practice-sheet-others-words">
        {others.map((other) => (
          <button key={other} type="button" class="btn btn-secondary book-lang" lang={lang} onClick={() => void pick(other)}>
            {other}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Escape closes the sheet (or leaves the note being written) and nothing behind it, and the card's own keys (1, 2,
 * Space) wait while it is open; opened from the keyboard, focus starts in the sheet.
 */
function useSheetCloses(sheet: { current: HTMLElement | null }, close: () => void): void {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (lastInput() === 'keyboard') sheet.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        event.preventDefault();
        latest.current();
        return;
      }
      // Keys pressed in the sheet do their own work there; no key reaches the card behind it.
      if (event.key !== 'Tab' && !sheet.current?.contains(event.target as Node)) event.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);
}
