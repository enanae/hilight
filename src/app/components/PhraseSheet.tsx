/**
 * The phrase's sheet, in the definition popup's place (DefinitionPopup.tsx
 * draws the sheet or card around it): the phrase as printed, its translation,
 * and one line per word in order, each opening that word's definition.
 * Placeholder text throughout, for the writer.
 */
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { peekDefinition } from '../../dictionary/definition-memory';
import { limiter } from '../../dictionary/limit';
import { lookupWord } from '../../dictionary/lookup';
import { backToPhrase, phrase as phraseSignal, piecesOf, viewPhraseWord, type Phrase, type PhraseLimit } from '../../phrases/selection';
import { isVocabularySpan } from '../../reader/highlighter';
import { normalizeWord } from '../../text/tokenizer';
import { KNOWN, type DictionaryEntry, type LookupResult } from '../../types';
import { vocabulary } from '../../vocab/vocabulary';
import { defineWord, pressedWordSpan } from '../actions';
import { language } from '../state';
import { LevelMark } from './LevelMark';
import { SentenceTranslation } from './SentenceTranslation';

/** Lines shown before "N more words". */
const SHOWN_LINES = 8;
/** At most two lookups at once for the lines, as fetch-ahead does: the dictionary refuses bursts. */
const lineLookups = limiter(2);

/** What the sheet says when the phrase was cut short. */
export function limitText(limit: PhraseLimit): string {
  return limit === 'words' ? 'A phrase can have up to 12 words.' : 'A phrase stays within one paragraph.';
}

export function PhraseSheet({ phrase, onResize }: { phrase: Phrase; onResize(): void }) {
  useLayoutEffect(onResize, [phrase.limit, phrase.words]);
  return (
    <>
      <div class="hl-popup-word phrase-text" lang={language.value} dir="auto">
        {phrase.text}
      </div>
      {phrase.limit && <p class="hl-popup-step">{limitText(phrase.limit)}</p>}
      <SentenceTranslation key={phrase.text} phrase={phrase.text} onResize={onResize} />
      <PhraseWords key={phrase.words.map((w) => w.dataset.word).join(' ')} words={phrase.words} onResize={onResize} />
    </>
  );
}

/** "Back to phrase", at the top of the definition of a word opened from the phrase's sheet. */
export function PhraseBack() {
  const p = phraseSignal.value;
  const span = pressedWordSpan();
  if (!p?.viewing || !span || !p.words.includes(span)) return null;
  return (
    <button type="button" class="hl-popup-more phrase-back" onClick={backToPhrase}>
      ← Back to the phrase
    </button>
  );
}

/** One word's line: the entry once looked up, or the analyser's gloss; null while waiting. */
type Line = { entry: DictionaryEntry | null; gloss?: string; missing?: boolean };

function PhraseWords({ words, onResize }: { words: HTMLElement[]; onResize(): void }) {
  // Names and grammar words (Japanese particles) have no line; they are in the phrase above.
  const shown = words.filter(isVocabularySpan);
  const [all, setAll] = useState(false);
  const [lines, setLines] = useState<Map<HTMLElement, Line>>(() => new Map());
  const [, redraw] = useState(0);
  useEffect(() => vocabulary.subscribe(() => redraw((n) => n + 1)), []);
  useLayoutEffect(onResize, [all, lines]);

  useEffect(() => {
    const lang = language.value;
    const controller = new AbortController();
    const set = (span: HTMLElement, line: Line) => {
      if (!controller.signal.aborted) setLines((old) => new Map(old).set(span, line));
    };
    for (const span of shown) {
      const gloss = piecesOf([span]).find((piece) => piece.dataset.gloss)?.dataset.gloss;
      const key = lookupKey(span);
      // The analyser's gloss (Chinese, Japanese) and an entry this session has read show at once.
      const known = peekDefinition(lang, key);
      if (gloss || known) {
        set(span, { entry: known, ...(gloss && { gloss }) });
        continue;
      }
      // A word marked known is not looked up: its line shows the word alone.
      if (vocabulary.level(lang, span.dataset.word ?? '') === KNOWN) continue;
      void lineLookups(async () => {
        if (controller.signal.aborted) return;
        const result: LookupResult = await lookupWord(lang, key, { signal: controller.signal });
        set(span, result.ok ? { entry: result.entry } : { entry: null, missing: result.reason === 'not-found' });
      });
    }
    return () => controller.abort();
  }, []);

  const visible = all ? shown : shown.slice(0, SHOWN_LINES);
  const hidden = shown.length - visible.length;
  return (
    <>
      <ul class="phrase-words">
        {visible.map((span, i) => (
          <li key={i}>
            <WordLine span={span} line={lines.get(span) ?? null} />
          </li>
        ))}
      </ul>
      {hidden > 0 && (
        <button type="button" class="hl-popup-more" onClick={() => setAll(true)}>
          {hidden} more {hidden === 1 ? 'word' : 'words'}
        </button>
      )}
    </>
  );
}

/** What the dictionary is asked for: the analyser's lookup form where it gives one, else the saved word. */
function lookupKey(span: HTMLElement): string {
  return piecesOf([span]).find((piece) => piece.dataset.lookup)?.dataset.lookup ?? span.dataset.word ?? '';
}

/** The first meaning of an entry: its own, else its dictionary form's, else the form it is ("plural of casa"). */
function firstMeaning(entry: DictionaryEntry): string | null {
  return (
    entry.definitions.find((d) => !d.formOf)?.text ??
    entry.lemmaDefinitions?.[0]?.text ??
    entry.definitions[0]?.text ??
    null
  );
}

function WordLine({ span, line }: { span: HTMLElement; line: Line | null }) {
  const lang = language.value;
  const word = span.dataset.word ?? '';
  const printed = piecesOf([span]).map((piece) => piece.textContent ?? '').join('');
  const level = vocabulary.level(lang, word);
  // The dictionary form: the analyser's saved form (Japanese 食べる for 食べた), else the entry's lemma.
  const lemma = normalizeWord(printed, lang) !== word ? word : (line?.entry?.lemma ?? null);
  const showLemma = lemma !== null && lemma.toLowerCase() !== printed.toLowerCase();
  const meaning = line?.gloss?.split('\n')[0]?.split('\t').at(-1) ?? (line?.entry ? firstMeaning(line.entry) : null);
  const waiting = line === null && level !== KNOWN;
  return (
    <button type="button" class="phrase-word" onClick={() => viewPhraseWord(span, defineWord)}>
      <span class="phrase-word-head" lang={lang}>
        <LevelMark level={level}>{printed}</LevelMark>
        {showLemma && <span class="hl-popup-lemma"> → {lemma}</span>}
      </span>
      {meaning ? (
        <span class="phrase-word-meaning">{meaning}</span>
      ) : waiting ? (
        <span class="phrase-word-meaning hl-placeholder" aria-hidden="true">
          <span class="hl-ph-line" style={{ width: '70%' }} />
        </span>
      ) : line?.missing ? (
        <span class="phrase-word-meaning">No definition found</span>
      ) : line && !line.entry ? (
        <span class="phrase-word-meaning">Could not look this word up</span>
      ) : null}
    </button>
  );
}
