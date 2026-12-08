/**
 * How you study (story S6). Stepping with the arrows: its two switches, then one short
 * sentence from the reader's book with a numbered dot under every word the
 * mode stops at, the first stop outlined, and a bar of levels that marks the
 * outlined word as the mode does (on to the next stop, or staying, as the
 * second switch says). Practice: one sentence with an ink pill for saved
 * phrases, and one for where each level's words start (FS3).
 */
import { wordKeyOf } from '../../../text/word-key';
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { blockOf } from '../../../text/blocks';
import { isVocabularySpan, wordSpans } from '../../../reader/highlighter';
import { practicePhrases, type PhraseOrder } from '../../../practice/settings';
import { KNOWN, UNKNOWN, type Level } from '../../../types';
import { readerLevels } from '../../../levels/config';
import { vocabulary } from '../../../vocab/vocabulary';
import { reader, wordPieces } from '../../actions';
import { levelSetBy } from '../../level-source';
import { coverLearning, fontSample, language, levels, showError, vocabularyVersion } from '../../state';
import { moveAfterMark, stopAtKnown } from '../../word-mode';
import { LevelMark } from '../LevelMark';
import { LevelBand } from '../word-panel/LevelBand';
import { PanelWord } from '../vocab/PanelWord';
import { InkPill } from '../InkPill';
import { PracticeStart } from './PracticeStart';
import { BookChoice, BookSection, BookSwitch } from './parts';
import { definitionShown, readingHand, type DefinitionShown, type ReadingHand } from '../../word-sheet';
import { readPastKnown } from '../../read-past';

/** Stories LP6 and LP7: whether a phone's low sheet shows the definition at once, and which end › and ‹ take. */
const DEFINITION_OPTIONS: { value: DefinitionShown; label: string }[] = [
  { value: 'always', label: 'Always' },
  { value: 'tap', label: 'When I tap' },
];
const HAND_OPTIONS: { value: ReadingHand; label: string }[] = [
  { value: 'right', label: 'Right hand' },
  { value: 'left', label: 'Left hand' },
];

/** The traced sentence ends at the first sentence end after this many words, or here. */
const TRACE_MAX_WORDS = 12;
const SENTENCE_END = /[.!?。！？]/;
const HEADING = /^H[1-6]$/;

export function StudyPage(): JSX.Element {
  return (
    <div class="book-page-body">
      <BookSection title="Next and previous word">
        <BookSwitch label="Stop at known words too" checked={stopAtKnown.value} onChange={(on) => (stopAtKnown.value = on)} />
        <BookSwitch label="Go to the next word after marking" checked={moveAfterMark.value} onChange={(on) => (moveAfterMark.value = on)} />
        <BookChoice label="Show the definition" options={DEFINITION_OPTIONS} value={definitionShown.value} onChange={(v) => (definitionShown.value = v)} />
        <BookChoice label="I read with my" options={HAND_OPTIONS} value={readingHand.value} onChange={(v) => (readingHand.value = v)} />
        <TracedSentence />
      </BookSection>
      <BookSection title="While you read">
        <BookSwitch
          label="Turning the page marks new words known"
          hint="You can undo each page"
          checked={readPastKnown.value}
          onChange={(on) => (readPastKnown.value = on)}
        />
      </BookSection>
      <BookSection title="Test yourself">
        <BookSwitch
          label="Cover the definition of Learning words"
          sample={coverLearning.value && <CoveredSample />}
          checked={coverLearning.value}
          onChange={(on) => (coverLearning.value = on)}
        />
      </BookSection>
      <BookSection title="Practice">
        <PracticeSentence />
      </BookSection>
    </div>
  );
}

/** What a covered definition looks like, shown while the setting is on: a Learning word, a covered stripe, and Show definition. */
function CoveredSample(): JSX.Element {
  const learning = readerLevels(levels.value)[0]?.id ?? 1;
  return (
    <span class="covered-sample" aria-label="For example: a Learning word with its definition covered, and Show definition">
      <LevelMark level={learning} class="covered-sample-word">
        casa
      </LevelMark>
      <span class="covered-sample-stripe" aria-hidden="true" />
      <span class="covered-sample-button" aria-hidden="true">
        Show definition
      </span>
    </span>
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
      return { printed, word: wordKeyOf(printed, lang), vocab: true, after: piece.slice(printed.length) + ' ' };
    });
}

/** Whether the arrows stop at a word now. */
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
      {/* The word panel's own level row (CS2): the same order, marks and joined cells as in the book. */}
      <div class="mark-bar">
        <LevelBand
          current={at === null ? null : vocabulary.level(lang, tokens[at]!.word)}
          label={word ? `Mark ${word}` : 'Mark the outlined word'}
          keys={false}
          disabled={at === null}
          onChoose={(level) => void mark(level)}
        />
      </div>
      <p class="try-hint" role="status">
        {word === null ? 'There are no more words to step to in this sentence.' : stayed ? `${word} stays selected because “Go to the next word” is off.` : <>Try it: mark <strong>{word}</strong>. This marks it in your book too.</>}
      </p>
      {/* What the phone's low sheet shows at each stop (LP6). Placeholder text, for the writer. */}
      <p class="try-hint">
        {definitionShown.value === 'tap' ? 'On a phone, you see the word first, then tap Show definition.' : 'On a phone, you see the word and its definition together.'}
      </p>
    </div>
  );
}

const PHRASE_OPTIONS: { value: PhraseOrder; label: string }[] = [
  { value: 'mixed', label: 'mixed in with words' },
  { value: 'off', label: 'never' },
];

/**
 * Practice's choices here: whether saved phrases come up, and where each level's words start (only here, story
 * DD10), so a level can be kept out of practice from here. How many words a session
 * takes is chosen at its start. The levels keep their own order, so a row doesn't move from under the finger.
 */
export function PracticeSentence(): JSX.Element {
  const practisable = levels.value.filter((level) => level.id !== UNKNOWN && level.id !== KNOWN);
  return (
    <div class="ink-sentence">
      <p class="ink-sentence-text">
        Include saved phrases in practice{' '}
        <InkPill name="Saved phrases" question="When do saved phrases come up?" options={PHRASE_OPTIONS} value={practicePhrases.value} onChange={(v) => (practicePhrases.value = v)} />
        .
      </p>
      {practisable.map((level) => (
        <PracticeStart key={level.id} level={level} lead={<><LevelMark level={level.id}>{level.name}</LevelMark> words start at</>} />
      ))}
    </div>
  );
}
