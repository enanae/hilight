/**
 * The cards of a "Words in phrases" session (src/practice/phrase-words.ts):
 * a gap in a saved phrase, a word's meaning in its phrase, and a word's saved
 * phrases side by side. Each shows its front, the reader turns it ("Show
 * answer", Space) and grades it (Did not know 1, Knew it 2); the grade goes to
 * the card's own record, never to a level. Placeholder text throughout, for
 * the writer.
 */
import { formArrow } from '../../text/script';
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { peekDefinition } from '../../dictionary/definition-memory';
import { lookupWord } from '../../dictionary/lookup';
import { partOfSpeechLabel } from '../../dictionary/wiktionary';
import type { SavedPhrase } from '../../phrases/db';
import { phraseStore } from '../../phrases/store';
import type { WordIndex } from '../../phrases/word-index';
import { PHRASE_WORD_KINDS, type PhraseWordKind } from '../../practice/phrase-words';
import { tokenize, wordKey } from '../../text/tokenizer';
import type { DictionaryEntry, LookupResult } from '../../types';

/** A card's key read back: its kind, the word's dictionary form and (gap, meaning) the phrase's id. */
export function parseCardKey(key: string): { kind: PhraseWordKind; form: string; phraseId?: string } | null {
  const [kind, form, phraseId] = key.split('\n');
  if (!kind || !form || !(PHRASE_WORD_KINDS as readonly string[]).includes(kind)) return null;
  return phraseId === undefined ? { kind: kind as PhraseWordKind, form } : { kind: kind as PhraseWordKind, form, phraseId };
}

/** Where a word stands in a printed text: its start and end, or null when it cannot be found. */
export function locateWord(text: string, lang: string, word: { place: number; key: string; form: string }, formOf: (key: string) => string): { start: number; end: number } | null {
  let at = 0;
  const words: { start: number; end: number; key: string }[] = [];
  for (const token of tokenize(text, lang)) {
    if (token.isWord) words.push({ start: at, end: at + token.text.length, key: wordKey(token, lang) });
    at += token.text.length;
  }
  const found =
    (words[word.place]?.key === word.key ? words[word.place] : undefined) ??
    words.find((w) => w.key === word.key) ??
    words.find((w) => formOf(w.key) === word.form);
  return found ? { start: found.start, end: found.end } : null;
}

/** A text with one stretch blanked, marked, or left as it is. */
function Marked({ text, range, as, lang, class: className }: { text: string; range: { start: number; end: number } | null; as: 'blank' | 'mark'; lang: string; class: string }) {
  return (
    <p class={className} lang={lang} dir="auto">
      {range ? (
        <>
          {text.slice(0, range.start)}
          {as === 'blank' ? (
            <span class="practice-blank" aria-label="missing word">
              ___
            </span>
          ) : (
            <mark class="practice-mark">{text.slice(range.start, range.end)}</mark>
          )}
          {text.slice(range.end)}
        </>
      ) : (
        text
      )}
    </p>
  );
}

/** Where the word stands in the phrase, and in the sentence when the phrase is found in it. */
function placesOf(row: SavedPhrase, place: number, form: string, formOf: (key: string) => string) {
  const key = row.words[place] ?? form;
  const inPhrase = locateWord(row.text, row.language, { place, key, form }, formOf);
  const at = row.sentence ? row.sentence.indexOf(row.text) : -1;
  const inSentence = inPhrase && at >= 0 ? { start: at + inPhrase.start, end: at + inPhrase.end } : row.sentence ? locateWord(row.sentence, row.language, { place: -1, key, form }, formOf) : null;
  return { inPhrase, inSentence, printed: inPhrase ? row.text.slice(inPhrase.start, inPhrase.end) : key };
}

/** The first meanings of an entry, as the popup lists them: its own, else its dictionary form's. */
function firstMeanings(entry: DictionaryEntry): DictionaryEntry['definitions'] {
  const own = entry.definitions.filter((d) => !d.formOf);
  return (own.length > 0 ? own : (entry.lemmaDefinitions ?? entry.definitions)).slice(0, 3);
}

/** The dictionary's meaning of the word, looked up when the card comes (from memory at once when this session has it). */
function useEntry(lang: string, form: string, wanted: boolean): LookupResult | null {
  const [result, setResult] = useState<LookupResult | null>(() => {
    const entry = peekDefinition(lang, form);
    return entry ? { ok: true, entry } : null;
  });
  useEffect(() => {
    if (!wanted || result) return;
    let live = true;
    void lookupWord(lang, form).then((found) => live && setResult(found));
    return () => {
      live = false;
    };
  }, [lang, form, wanted]);
  return result;
}

function DictionaryMeaning({ result }: { result: LookupResult | null }) {
  if (!result) return <p class="practice-note">Looking up…</p>;
  if (!result.ok) return <p class="practice-note">{result.reason === 'not-found' ? 'No definition found.' : 'Could not reach the dictionary.'}</p>;
  return (
    <ul class="hl-popup-defs practice-defs">
      {firstMeanings(result.entry).map((d, i) => {
        const label = partOfSpeechLabel(d.partOfSpeech);
        return (
          <li key={i}>
            {label && <><em>{label}</em> </>}
            {d.text}
          </li>
        );
      })}
    </ul>
  );
}

export interface PhraseWordCardProps {
  lang: string;
  item: string;
  position: string;
  index: WordIndex;
  formOf(word: string): string;
  showSentence: boolean;
  revealed: boolean;
  onReveal(): void;
  onGrade(correct: boolean): void;
  onSkip(): void;
}

export function PhraseWordCard(props: PhraseWordCardProps) {
  const { lang, item, revealed, formOf } = props;
  const reveal = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  // Focus on "Show answer", then on the card itself, as on the other cards.
  useLayoutEffect(() => {
    (revealed ? card : reveal).current?.focus({ preventScroll: true });
  }, [revealed]);
  const parsed = parseCardKey(item);
  const row = parsed?.phraseId !== undefined ? phraseStore.get(lang, parsed.phraseId) : undefined;
  const wantsEntry = parsed?.kind === 'meaning';
  const entry = useEntry(lang, parsed?.form ?? '', wantsEntry);

  let body: ComponentChildren = null;
  if (parsed && (parsed.kind === 'gap' || parsed.kind === 'meaning') && row) {
    // The word may have been saved under its printed form before its dictionary form became known.
    const place = row.words.findIndex((w) => w === parsed.form || formOf(w) === parsed.form);
    const { inPhrase, inSentence, printed } = placesOf(row, Math.max(0, place), parsed.form, formOf);
    const sentence = row.sentence && row.sentence !== row.text ? row.sentence : null;
    if (parsed.kind === 'gap') {
      // In its sentence when sentences are on (and the phrase is found in it), else the phrase.
      const inContext = props.showSentence && sentence !== null && inSentence !== null && row.sentence!.includes(row.text);
      const main = inContext ? { text: sentence!, range: inSentence } : { text: row.text, range: inPhrase };
      body = (
        <>
          <p class="practice-note practice-prompt">Which word is missing?</p>
          <Marked class={inContext ? 'practice-sentence' : 'practice-word practice-phrase'} text={main.text} range={main.range} as={revealed ? 'mark' : 'blank'} lang={lang} />
          {/* The hint: the phrase's translation; without one, its sentence. */}
          {row.translation ? (
            <p class="practice-note practice-translation">{row.translation}</p>
          ) : sentence && !inContext ? (
            <Marked class="practice-sentence" text={sentence} range={inSentence} as={revealed ? 'mark' : 'blank'} lang={lang} />
          ) : null}
          {revealed && (
            <div class="practice-back">
              <div class="practice-word" lang={lang} dir="auto">
                {printed}
                {printed.toLowerCase() !== parsed.form.toLowerCase() && <span class="practice-reading"> {formArrow(lang)} {parsed.form}</span>}
              </div>
            </div>
          )}
        </>
      );
    } else {
      body = (
        <>
          <p class="practice-note practice-prompt">
            What does “<span lang={lang}>{printed}</span>” mean in this phrase?
          </p>
          <Marked class="practice-word practice-phrase" text={row.text} range={inPhrase} as="mark" lang={lang} />
          {props.showSentence && sentence && <Marked class="practice-sentence" text={sentence} range={inSentence} as="mark" lang={lang} />}
          {revealed && (
            <div class="practice-back practice-side-by-side">
              <div>
                <p class="practice-note practice-back-label">The phrase</p>
                <p class="practice-translation-text">{row.translation}</p>
              </div>
              <div>
                <p class="practice-note practice-back-label">
                  <span lang={lang}>{parsed.form}</span> in the dictionary
                </p>
                <DictionaryMeaning result={entry} />
              </div>
            </div>
          )}
        </>
      );
    }
  } else if (parsed?.kind === 'side') {
    const entries = props.index.get(parsed.form) ?? [];
    const seen = new Set<string>();
    const lines: { key: string; text: string; range: { start: number; end: number } | null; translation: string | null }[] = [];
    for (const e of entries) {
      const phrase = phraseStore.get(lang, e.id);
      if (!phrase || seen.has(e.id)) continue;
      seen.add(e.id);
      const variant = e.variant === undefined ? undefined : phrase.variants?.[e.variant];
      const text = variant?.text ?? phrase.text;
      const key = (variant ? variant.words[e.place] : phrase.words[e.place]) ?? parsed.form;
      lines.push({ key: e.id, text, range: locateWord(text, lang, { place: e.place, key, form: parsed.form }, formOf), translation: phrase.translation });
    }
    if (lines.length >= 2) {
      body = (
        <>
          <p class="practice-note practice-prompt">
            What does “<span lang={lang}>{parsed.form}</span>” mean in each phrase?
          </p>
          <ul class="practice-side-list">
            {lines.map((line) => (
              <li key={line.key}>
                <Marked class="practice-sentence" text={line.text} range={line.range} as="mark" lang={lang} />
                {revealed && <p class="practice-translation-text">{line.translation ?? 'No translation was saved for this phrase.'}</p>}
              </li>
            ))}
          </ul>
        </>
      );
    }
  }

  return (
    <>
      <p class="practice-position">{props.position}</p>
      <div ref={card} class="practice-card practice-phrase-word" tabIndex={-1} data-kind={parsed?.kind}>
        {body ?? <p class="practice-note">The phrase for this card is no longer saved.</p>}
      </div>
      <div class="practice-actions">
        {body === null ? (
          <button type="button" class="btn-secondary" onClick={props.onSkip}>
            Skip
          </button>
        ) : !revealed ? (
          <button ref={reveal} type="button" class="btn-primary practice-reveal" onClick={props.onReveal}>
            Show answer <kbd>Space</kbd>
          </button>
        ) : (
          <>
            <button type="button" class="btn-secondary practice-missed" onClick={() => props.onGrade(false)}>
              Did not know <kbd>1</kbd>
            </button>
            <button type="button" class="btn-primary practice-knew" onClick={() => props.onGrade(true)}>
              Knew it <kbd>2</kbd>
            </button>
          </>
        )}
      </div>
    </>
  );
}
