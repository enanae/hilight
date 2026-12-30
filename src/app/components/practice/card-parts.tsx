/** Pieces the practice cards share: the sentence with the word marked or blanked, the definitions, the placeholder. */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { formIn, missingSentence, type MissingSentence } from '../../card-sentence';
import { partOfSpeechLabel } from '../../../dictionary/wiktionary';
import { bookText } from '../../../text/script';
import { tokenize, wordKey } from '../../../text/tokenizer';
import type { Definition, DictionaryEntry, Level } from '../../../types';
import { standsFor } from '../../../vocab/stands-for';
import { LevelMark } from '../LevelMark';
import { patternPiecesIn } from '../../../phrases/also-seen';
import type { SentencePiece } from '../../../translate/marked';
import { phraseGapsIn, phrasePlacesIn } from '../../../practice/phrase-in-sentence';
import { isSavedPattern } from '../../../phrases/chunks';
import { forms } from '../../../phrases/forms';
import { loadPatterns } from '../../../phrases/grammar-patterns';
import type { SavedPhrase } from '../../../phrases/store';
import { reader } from '../../book-reader';
import { wordSplitting } from '../../state';
import { usePhrasePlaces } from '../use-phrase-places';
import { PanelWord } from '../vocab/PanelWord';
import { hintText, type FormHintParts } from '../word-panel/FormCard';

/** Finds a card's example sentence, at once or later; null when there is none. */
/** A card's sentence for the word; `warmUpTo`, for a warm-up: the section of the pages it is for (card-sentence.ts). */
export type FindSentence = (word: string, lang: string, signal: AbortSignal, warmUpTo?: number) => string | null | Promise<string | null>;

/** A card's sentence, as far as it is known. */
interface CardSentenceFound {
  text: string | null;
  /** The search for it is over (so that a card with none can say why). */
  searched: boolean;
  /** The word was found in it, so it can be marked there or left out as a gap. */
  wordFound: boolean;
}

/** The sentence for a word's card. */
export function useCardSentenceSearch(word: string, lang: string, find: FindSentence): CardSentenceFound {
  const [found, setFound] = useState<{ word: string; text: string | null } | null>(null);
  // Before the card is drawn: a sentence found at once came one picture after its word, which then jumped up to make room.
  useLayoutEffect(() => {
    const controller = new AbortController();
    const show = (text: string | null) => controller.signal.aborted || setFound({ word, text });
    const result = find(word, lang, controller.signal);
    if (result instanceof Promise) result.then(show, () => show(null));
    else show(result);
    return () => controller.abort();
  }, [word, lang, find]);
  // The words are cut again once the language pack is in use: only then is 寝る found in "妹は寝ている".
  void wordSplitting.value;
  if (found?.word !== word) return { text: null, searched: false, wordFound: false };
  return { text: found.text, searched: true, wordFound: found.text !== null && formIn(found.text, word, lang) !== null };
}

/**
 * Where a card's sentence would be, when none was found in the chapters read (Ane, 10 Dec): why, in one line, and,
 * when the book has the word further on, a button that shows a sentence from there. It may give the story away, so
 * it shows only when asked. The line says the word came from Sort only when it did; with no sentence anywhere in the
 * book, the line says so as an error.
 */
export function MissingSentenceLine({ word, lang, level, blank }: { word: string; lang: string; level: Level; blank: boolean }): JSX.Element | null {
  const [why, setWhy] = useState<{ word: string; missing: MissingSentence | null } | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setShown(null);
    void missingSentence(word, lang, controller.signal).then((missing) => controller.signal.aborted || setWhy({ word, missing }));
    return () => controller.abort();
  }, [word, lang]);
  const missing = why?.word === word ? why.missing : null;
  if (!missing) return null;
  if (shown !== null && shown === missing.later) return <CardSentence text={shown} word={word} lang={lang} level={level} blank={blank} />;
  // Not an error: the word may have been saved from another book (Ane, 10 Dec: the red line read as something broken).
  if (missing.why === 'none') return <p class="practice-no-sentence">This book has no sentence with this word.</p>;
  return (
    <div class="practice-no-sentence">
      <p>{missing.why === 'sorted' ? 'You marked this word in Sort. It is not in the chapters you have read yet.' : 'This word is not in the chapters you have read yet.'}</p>
      <button
        type="button"
        class="btn-secondary btn-small practice-later-sentence"
        onClick={(event) => {
          event.stopPropagation();
          setShown(missing.later);
        }}
      >
        Show a sentence from later in the book
      </button>
    </div>
  );
}

/**
 * The sentence with the word (in any form that shows its level) in its level's mark, as on the page, answering
 * tap and hold as there (design rule 8); or blanked out while it is the answer. `printed`: the one form that is the
 * answer, as printed (Choose), in place of every form of the word. `hint`: the form the gap asks for, shown in it.
 */
export function CardSentence({ text, word, lang, level, blank, printed, hint }: { text: string; word: string; lang: string; level: Level; blank: boolean; printed?: string; hint?: FormHintParts | undefined }) {
  const isAnswer = (token: ReturnType<typeof tokenize>[number]) => token.isWord && (printed !== undefined ? token.text === printed : standsFor(wordKey(token, lang), word, lang));
  const pieces = tokenize(text, lang).map((token, i) =>
    !isAnswer(token) ? (
      token.text
    ) : blank ? (
      // The gap says which form it asks for, as a worksheet does (Produce, Ane 10 Dec): the persons as chips, so
      // that "yo" "él" reads as either of them, then the tense in words (tense-hint round, 10 Dec).
      <span key={i} class={'practice-blank' + (hint ? ' practice-blank-hinted' : '')} aria-label={hint ? `missing word, ${hintText(hint)}` : 'missing word'}>
        {hint ? (
          <span class="practice-blank-hint" aria-hidden="true">
            {hint.persons.map((person) => (
              <span key={person} class="practice-person">
                {person}
              </span>
            ))}
            {hint.text && <span class="practice-blank-form">{hint.text}</span>}
          </span>
        ) : (
          '___'
        )}
      </span>
    ) : (
      <mark key={i} class="practice-mark">
        <PanelWord word={word} level={level} lang={lang}>
          {token.text}
        </PanelWord>
      </mark>
    ),
  );
  return (
    <p class="practice-sentence" {...bookText(lang)}>
      {withPunctuationKept(pieces)}
    </p>
  );
}

/** Letters of the scripts written without spaces between words. */
const UNSPACED = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Thai}ー';
const TOUCHING_BEFORE = new RegExp(`[^\\s${UNSPACED}]*$`, 'u');
const TOUCHING_AFTER = new RegExp(`^[^\\s${UNSPACED}]*`, 'u');

/**
 * The pieces of a sentence with each gap or marked word held on one line with the punctuation touching it (Ane, 10
 * Dec: a gap at a line's end left its full stop alone on the next line): "(", "¿" or a quote before it, and ".", ",",
 * "?" or a quote after it, up to the nearest space. A gap is an inline box, after which a line may break. In a script
 * written without spaces the nearest letter ends it too: a Japanese sentence was held on one line as a whole and ran
 * off the screen (a returning simulated reader, 25 Dec 2026).
 */
export function withPunctuationKept(given: readonly ComponentChildren[]): ComponentChildren[] {
  // Text next to text is one run (the tokenizer gives "«" and "¿" apart).
  const pieces: ComponentChildren[] = [];
  for (const piece of given) {
    if (typeof piece === 'string' && typeof pieces.at(-1) === 'string') pieces[pieces.length - 1] += piece;
    else pieces.push(piece);
  }
  const out: ComponentChildren[] = [];
  for (let i = 0; i < pieces.length; i++) {
    const piece = pieces[i];
    if (typeof piece === 'string') {
      out.push(piece);
      continue;
    }
    // The text before it, up to its last space, stays where it is; what touches the gap goes with it.
    const before = typeof out.at(-1) === 'string' ? (out.pop() as string) : '';
    const lead = TOUCHING_BEFORE.exec(before)![0];
    const next = typeof pieces[i + 1] === 'string' ? (pieces[i + 1] as string) : '';
    const trail = TOUCHING_AFTER.exec(next)![0];
    if (before.length > lead.length) out.push(before.slice(0, before.length - lead.length));
    out.push(
      lead || trail ? (
        <span key={`kept-${i}`} class="practice-kept">
          {lead}
          {piece}
          {trail}
        </span>
      ) : (
        piece
      ),
    );
    if (trail) {
      out.push(next.slice(trail.length));
      i++;
    }
  }
  return out;
}

/** The sentence a phrase came from, with each place of the phrase under one mark, or blanked out while it is the answer. */
export function PhraseSentence({ text, phrase, lang, level, blank }: { text: string; phrase: string; lang: string; level: Level; blank: boolean }) {
  const places = blank ? phraseGapsIn(text, phrase, lang) : phrasePlacesIn(text, phrase);
  const pieces: ComponentChildren[] = [];
  let at = 0;
  for (const [i, place] of places.entries()) {
    pieces.push(
      text.slice(at, place.start),
      blank ? (
        <span key={`gap-${i}`} class="practice-blank" aria-label="hidden phrase">
          ___
        </span>
      ) : (
        <mark key={`mark-${i}`} class="practice-mark">
          <LevelMark level={level}>{text.slice(place.start, place.end)}</LevelMark>
        </mark>
      ),
    );
    at = place.end;
  }
  pieces.push(text.slice(at));
  return (
    <p class="practice-sentence" {...bookText(lang)}>
      {places.length === 0 ? text : withPunctuationKept(pieces)}
    </p>
  );
}

/** A text with every verbatim occurrence of the hidden words (any case) replaced by a blank. */
export function withHidden(text: string, hide: readonly string[]): JSX.Element | string {
  const words = hide.filter((w) => w.length > 0).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (words.length === 0) return text;
  // Only the word standing whole (Ane, 10 Dec: "moto" was blanked inside "motorcycle", leaving "___rcycle"): letters
  // or digits on either side make it part of another word, which gives nothing away.
  const parts = text.split(new RegExp(`(?<![\\p{L}\\p{N}])(${words.join('|')})(?![\\p{L}\\p{N}])`, 'giu'));
  // A definition that is only the word itself (rumor: "rumor", a word spelled alike in English) would be all gap, a
  // card with nothing to go on (Ane, 10 Dec): it is shown whole.
  if (!parts.some((part, i) => i % 2 === 0 && /\p{L}/u.test(part))) return text;
  return (
    <>
      {withPunctuationKept(
        parts.map((part, i) =>
          i % 2 === 1 ? (
            <span key={i} class="practice-blank" aria-label="missing word">
              ___
            </span>
          ) : (
            part
          ),
        ),
      )}
    </>
  );
}

/** The room of a typical card's definitions, as grey bars (definition-popup.css, .hl-ph-line); a screen reader hears "Looking up". `lines`: fewer, where the definitions have less room. */
export function CardPlaceholder({ lines = 3 }: { lines?: number }) {
  return (
    <div class="practice-defs hl-placeholder">
      <span class="visually-hidden">Looking up…</span>
      <ul class="hl-popup-defs hl-ph-list" aria-hidden="true">
        {['90%', '75%', '55%'].slice(0, lines).map((width) => (
          <li key={width}>
            <span class="hl-ph-line" style={{ width }} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The entry's definitions as the popup lists them: its senses, its dictionary form's senses, then the forms it is. */
/** The word class of the entry's first definition, shown small beside the headword once the answer shows. */
export function firstWordClass(entry: DictionaryEntry): string {
  const first = entry.definitions.find((d) => !d.formOf) ?? entry.definitions[0];
  return first ? partOfSpeechLabel(first.partOfSpeech) : '';
}

/** The most senses a card lists, and of one word class; the entry keeps them all, for choosing the one that fits. */
const SHOWN_SENSES = 6;
const SHOWN_PER_WORD_CLASS = 3;

/**
 * The senses a card lists: the first (the one that fits the sentence, when one was chosen), then the others in the
 * dictionary's order, a few of each word class, so that a long list of one class does not hide the others.
 */
function shownSenses(definitions: readonly Definition[]): Definition[] {
  const perClass = new Map<string, number>();
  return definitions.filter((d, i) => {
    const count = perClass.get(d.partOfSpeech) ?? 0;
    if (i > 0 && count >= SHOWN_PER_WORD_CLASS) return false;
    perClass.set(d.partOfSpeech, count + 1);
    return true;
  }).slice(0, SHOWN_SENSES);
}

/**
 * The answer, set like the word popup: the first definition at 18 px, the others smaller under it, without their
 * word class (the first one's sits beside the headword); then the dictionary form's and the forms' lines.
 * `heading`: the word the card is already headed with; the dictionary form's own heading is left out when it is that word.
 */
export function CardDefinitions({ lang, entry, hide, heading }: { lang: string; entry: DictionaryEntry; hide: readonly string[]; heading?: string }) {
  const senses = shownSenses(entry.definitions.filter((d) => !d.formOf));
  const forms = entry.definitions.filter((d) => d.formOf);
  const lemma = entry.lemma && entry.lemma !== entry.word ? shownSenses(entry.lemmaDefinitions ?? []) : [];
  const list = (definitions: Definition[], extra = '') =>
    definitions.length > 0 && (
      <ul class={`hl-popup-defs${extra}`}>
        {definitions.map((d, i) => {
          const label = partOfSpeechLabel(d.partOfSpeech);
          return (
            <li key={i}>
              {label && <><em>{label}</em> </>}
              {withHidden(d.text, hide)}
            </li>
          );
        })}
      </ul>
    );
  return (
    <div class="practice-defs">
      {hide.length === 0 && entry.phonetic && <p class="practice-reading">{entry.phonetic}</p>}
      {senses.length > 0 && <p class="practice-def-main">{withHidden(senses[0]!.text, hide)}</p>}
      {senses.length > 1 && (
        <ul class="practice-def-more">
          {senses.slice(1).map((d, i) => (
            <li key={i}>{withHidden(d.text, hide)}</li>
          ))}
        </ul>
      )}
      {lemma.length > 0 && (
        <div class={senses.length > 0 ? 'hl-popup-related' : undefined}>
          {hide.length === 0 && entry.lemma !== heading && <div class="hl-popup-word book-lang" lang={lang}>{entry.lemma}</div>}
          {list(lemma)}
        </div>
      )}
      {list(forms, ' hl-popup-forms')}
    </div>
  );
}

/**
 * A sentence holding a grammar pattern, its own words in the level's mark, or each run of them blanked (pattern
 * leftovers round, 17 Dec 2026): the reader's own verb stays, so the card asks about the pattern, not one sentence.
 */
export function PatternSentence({ pieces, lang, level, blank }: { pieces: readonly SentencePiece[]; lang: string; level: Level; blank: boolean }) {
  return (
    <p class="practice-sentence" {...bookText(lang)}>
      {withPunctuationKept(pieces.map((piece, i) =>
        !piece.own ? (
          piece.text
        ) : blank ? (
          <span key={i} class="practice-blank" aria-label="hidden words">
            ___
          </span>
        ) : (
          <mark key={i} class="practice-mark">
            <LevelMark level={level}>{piece.text}</LevelMark>
          </mark>
        ),
      ))}
    </p>
  );
}

/**
 * The sentence a grammar pattern is practised in: a place of it in the chapters of the open book read so far, another at each card, preferring one
 * that is not the sentence it was saved from (17 readers: "a new sentence each time"); else that sentence. Null for a
 * phrase that is not a pattern, or a pattern in neither.
 */
export function usePatternSentence(row: SavedPhrase | null): SentencePiece[] | null {
  const pattern = row !== null && Array.isArray(row.words) && isSavedPattern(row);
  const book = pattern ? reader.book.value : null;
  const places = usePhrasePlaces(book, row?.language ?? '', pattern ? row : null);
  const [pick] = useState(() => Math.random());
  const [, arrived] = useState(0);
  useEffect(() => {
    if (!pattern || !row) return;
    let live = true;
    void Promise.all([loadPatterns(row.language), forms.load(row.language)]).then(() => live && arrived((n) => n + 1));
    return () => void (live = false);
  }, [pattern, row?.language]);
  if (!pattern || !row) return null;
  const piecesIn = (sentence: string) => patternPiecesIn(sentence, row.language, row, (word) => forms.formOf(row.language, word), (printed) => forms.candidates(row.language, printed));
  // Only from the chapters read, as a word's card sentence (card-sentence.ts): one further on may give the story away.
  const readUpTo = reader.sectionIndex.value;
  const fresh = (places ?? []).filter((place) => place.sectionIndex <= readUpTo && place.sentence !== row.sentence);
  const chosen = fresh.length > 0 ? fresh[Math.floor(pick * fresh.length)]!.sentence : null;
  return (chosen ? piecesIn(chosen) : null) ?? (row.sentence ? piecesIn(row.sentence) : null);
}
