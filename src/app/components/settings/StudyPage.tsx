/**
 * How you study (story S6). Word by word: its two switches, then one short
 * sentence from the reader's book with a numbered dot under every word the
 * mode stops at, the first stop outlined, and a bar of levels that marks the
 * outlined word as the mode does (on to the next stop, or staying, as the
 * second switch says). Practice: one sentence of ink pills, short enough that
 * both fit a phone's screen, and the rarer card types behind a link.
 */
import type { JSX } from 'preact';
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { blockOf } from '../../../text/blocks';
import { isVocabularySpan, wordSpans } from '../../../reader/highlighter';
import { phraseWordCards, type PhraseWordKind } from '../../../practice/phrase-words';
import { CARD_COUNTS, practiceCards, practiceDirection, practicePhrases, practiceSentence, practiceSetsLevel, type Direction, type PhraseOrder } from '../../../practice/settings';
import { KNOWN, UNKNOWN, type Level } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { reader, wordPieces } from '../../actions';
import { levelSetBy } from '../../level-source';
import { fontSample, language, levels, showError, vocabularyVersion } from '../../state';
import { moveAfterMark, stopAtKnown } from '../../word-mode';
import { LevelMark } from '../LevelMark';
import { PanelWord } from '../vocab/PanelWord';
import { InkPill, openPill, placeMenu, useClosesOutside } from './InkPill';
import { BookSection, BookSwitch } from './parts';

/** The traced sentence ends at the first sentence end after this many words, or here. */
const TRACE_MAX_WORDS = 12;
const SENTENCE_END = /[.!?。！？]/;
const HEADING = /^H[1-6]$/;

export function StudyPage(): JSX.Element {
  return (
    <div class="book-page-body">
      <BookSection title="Word by word">
        <BookSwitch label="Stop at known words too" checked={stopAtKnown.value} onChange={(on) => (stopAtKnown.value = on)} />
        <BookSwitch label="Go to the next word after marking" checked={moveAfterMark.value} onChange={(on) => (moveAfterMark.value = on)} />
        <TracedSentence />
      </BookSection>
      <BookSection title="Practice">
        <PracticeSentence />
      </BookSection>
    </div>
  );
}

/** One word of the traced sentence, and the text after it up to the next word. */
interface Token {
  printed: string;
  word: string;
  vocab: boolean;
  after: string;
}

/** The words from the first on screen to the end of that sentence, or the language's sample sentence without a book. */
function traceTokens(lang: string): Token[] {
  const first = reader.book.value ? reader.firstWordOnScreen() : null;
  if (!first) return sampleTokens(lang);
  const root = first.getRootNode() as ShadowRoot;
  const spans = wordSpans(root.getElementById('hilight-book') ?? root);
  const tokens: Token[] = [];
  // From the first word on screen that is in a paragraph (not a chapter's heading), to the end of its sentence or paragraph.
  let at = spans.indexOf(first);
  while (at >= 0 && at < spans.length && HEADING.test(blockOf(spans[at]!).tagName)) at++;
  for (let i = at; i >= 0 && i < spans.length; i++) {
    const span = spans[i]!;
    const pieces = wordPieces(span);
    const next = spans[i + 1];
    const sameBlock = next !== undefined && blockOf(next) === blockOf(span);
    const after = sameBlock ? textBetween(pieces.at(-1)!, next) : '';
    tokens.push({ printed: pieces.map((p) => p.textContent).join(''), word: span.dataset.word ?? '', vocab: isVocabularySpan(span), after });
    if (!sameBlock || SENTENCE_END.test(after) || tokens.length >= TRACE_MAX_WORDS) break;
  }
  return tokens.length > 0 ? tokens : sampleTokens(lang);
}

/** The text between two words; a word's later pieces (a word cut by markup) are skipped by the caller. */
function textBetween(from: Node, to: Node): string {
  const range = from.ownerDocument!.createRange();
  range.setStartAfter(from);
  range.setEndBefore(to);
  return range.toString().replace(/\s+/g, ' ');
}

function sampleTokens(lang: string): Token[] {
  const { text } = fontSample(lang);
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((piece) => {
      const printed = piece.replace(/[.,!?;:«»"“”。、]+$/, '');
      return { printed, word: printed.toLowerCase(), vocab: true, after: piece.slice(printed.length) + ' ' };
    });
}

/** Whether Word by word stops at a word now. */
function stopsAt(token: Token, lang: string): boolean {
  return token.vocab && token.word !== '' && (stopAtKnown.value || vocabulary.level(lang, token.word) !== KNOWN);
}

function TracedSentence(): JSX.Element {
  const lang = language.value;
  const [tokens] = useState(() => traceTokens(lang));
  void vocabularyVersion.value;
  const stops = tokens.flatMap((token, i) => (stopsAt(token, lang) ? [i] : []));
  const [outlined, setOutlined] = useState<number | null>(null);
  const at = outlined !== null && stops.includes(outlined) ? outlined : (stops[0] ?? null);
  const [stayed, setStayed] = useState(false);

  async function mark(level: Level): Promise<void> {
    if (at === null) return;
    const token = tokens[at]!;
    levelSetBy('button', null);
    try {
      await vocabulary.set(lang, [{ word: token.word, level }]);
    } catch {
      showError('Could not save that change. Please try again.');
      return;
    }
    const moves = moveAfterMark.value && level !== UNKNOWN;
    setStayed(!moves);
    if (!moves) return setOutlined(at);
    const next = tokens.findIndex((t, i) => i > at && stopsAt(t, lang));
    setOutlined(next >= 0 ? next : at);
  }

  const word = at === null ? null : tokens[at]!.printed;
  return (
    <div class="trace">
      <p class="trace-text book-lang" lang={lang}>
        {tokens.map((token, i) => {
          const stop = stops.indexOf(i);
          const level = vocabulary.level(lang, token.word);
          return (
            <span key={i}>
              <span class={'trace-word' + (i === at ? ' trace-word-outlined' : '')}>
                {token.vocab && token.word ? (
                  <PanelWord word={token.word} level={level} lang={lang}>
                    {token.printed}
                  </PanelWord>
                ) : (
                  token.printed
                )}
                {stop >= 0 && (
                  <span class={'trace-dot' + (level === KNOWN ? ' trace-dot-known' : '')} aria-hidden="true">
                    {stop + 1}
                  </span>
                )}
              </span>
              {token.after}
            </span>
          );
        })}
      </p>
      <div class="mark-bar" role="group" aria-label={word ? `Mark ${word}` : 'Mark the outlined word'}>
        {levels.value.map((level) => (
          <button key={level.id} type="button" class="mark-bar-button" disabled={at === null} onClick={() => void mark(level.id)}>
            <LevelMark level={level.id}>{level.name}</LevelMark>
          </button>
        ))}
      </div>
      <p class="try-hint" role="status">
        {word === null ? 'Word by word has no stop in this sentence.' : stayed ? `The outline stays on ${word}, as Go to the next word is off.` : <>Try it: mark <strong>{word}</strong>. This marks it in your book too.</>}
      </p>
    </div>
  );
}

const CARD_OPTIONS = CARD_COUNTS.map((n) => ({ value: String(n), label: `${n} cards` }));
const DIRECTION_OPTIONS: { value: Direction; label: string }[] = [
  { value: 'word', label: 'word first' },
  { value: 'meaning', label: 'meaning first' },
  { value: 'mixed', label: 'word or meaning, mixed' },
];
const SENTENCE_OPTIONS = [
  { value: 'on', label: 'a sentence from the book' },
  { value: 'off', label: 'no sentence' },
] as const;
const PHRASE_OPTIONS: { value: PhraseOrder; label: string }[] = [
  { value: 'after', label: 'after single words' },
  { value: 'mixed', label: 'mixed in with words' },
  { value: 'off', label: 'never' },
];

function PracticeSentence(): JSX.Element {
  const known = levels.value.at(-1)!.name;
  return (
    <div class="ink-sentence">
      <p class="ink-sentence-text">
        Practise{' '}
        <InkPill name="Cards per session" question="How many cards in a session?" options={CARD_OPTIONS} value={String(practiceCards.value)} onChange={(v) => (practiceCards.value = Number(v))} />
        , showing the{' '}
        <InkPill name="Front of a card" question="What does the front of a card show?" options={DIRECTION_OPTIONS} value={practiceDirection.value} onChange={(v) => (practiceDirection.value = v)} />
        . Put{' '}
        <InkPill
          name="Sentence on cards"
          question="Show the sentence you met the word in?"
          options={SENTENCE_OPTIONS}
          value={practiceSentence.value ? 'on' : 'off'}
          onChange={(v) => (practiceSentence.value = v === 'on')}
        />{' '}
        on each card, and bring in saved phrases{' '}
        <InkPill name="Saved phrases" question="When do saved phrases come up?" options={PHRASE_OPTIONS} value={practicePhrases.value} onChange={(v) => (practicePhrases.value = v)} />
        . When I know a word again and again,{' '}
        <InkPill
          name="Answers change levels"
          question="What happens when you know a word again and again?"
          options={[
            { value: 'on', label: `move it to ${known}` },
            { value: 'off', label: 'leave its level alone' },
          ]}
          value={practiceSetsLevel.value ? 'on' : 'off'}
          onChange={(v) => (practiceSetsLevel.value = v === 'on')}
        />
        .
      </p>
      <CardTypes />
    </div>
  );
}

const CARD_TYPES: readonly { kind: PhraseWordKind; label: string }[] = [
  { kind: 'gap', label: 'A word missing from a saved phrase' },
  { kind: 'meaning', label: 'A word’s meaning in a saved phrase' },
  { kind: 'side', label: 'A word’s saved phrases side by side' },
];

/** "More card types": a small action whose menu ticks the card types of a "Words in phrases" session. */
function CardTypes(): JSX.Element {
  const id = useId();
  const link = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const open = openPill.value === id;
  useClosesOutside(open, link, menu, id);
  useLayoutEffect(() => {
    if (open) placeMenu(link.current!, menu.current!);
  }, [open]);
  const toggle = (kind: PhraseWordKind) => {
    const on = phraseWordCards.value.includes(kind);
    phraseWordCards.value = on ? phraseWordCards.value.filter((k) => k !== kind) : [...phraseWordCards.value, kind];
  };
  return (
    <div class="try-actions">
      <button ref={link} type="button" class="btn btn-secondary settings-action" aria-haspopup="menu" aria-expanded={open} onClick={() => (openPill.value = open ? null : id)}>
        More card types
      </button>
      {open && (
        <div
          ref={menu}
          class="ink-menu"
          role="menu"
          aria-label="Words in phrases"
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            event.stopPropagation();
            openPill.value = null;
            link.current?.focus();
          }}
        >
          <p class="ink-menu-question" aria-hidden="true">
            Cards in a “Words in phrases” session
          </p>
          {CARD_TYPES.map(({ kind, label }) => (
            <button key={kind} type="button" role="menuitemcheckbox" aria-checked={phraseWordCards.value.includes(kind)} class="ink-menu-option" onClick={() => toggle(kind)}>
              <span class="ink-menu-tick" aria-hidden="true">
                {phraseWordCards.value.includes(kind) ? '✓' : ''}
              </span>
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
