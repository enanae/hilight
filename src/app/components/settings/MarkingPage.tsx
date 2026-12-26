/**
 * Settings → Reading → Marking words (25 Dec 2026: readers looked for these under Reading, not under Study). What
 * happens as words are given a level, then stepping with Next and Previous: its switch, and one short sentence from the
 * reader's book with a numbered dot under every word the mode stops at, the first stop outlined, and a bar of levels
 * that marks the outlined word as the mode does (on to the next stop, or staying, as the first choice says).
 */
import { bookText } from '../../../text/script';
import { wordKeyOf } from '../../../text/word-key';
import type { JSX } from 'preact';
import { useId, useState } from 'preact/hooks';
import { blockOf } from '../../../text/blocks';
import { isVocabularySpan, wordSpans } from '../../../reader/highlighter';
import { KNOWN, UNKNOWN, type Level } from '../../../types';
import { readerLevels } from '../../../levels/config';
import { offPath } from '../../level-order';
import { vocabulary } from '../../../vocab/vocabulary';
import { reader } from '../../book-reader';
import { wordPieces } from '../../pressed-word';
import { levelSetBy } from '../../level-source';
import { fontSample, language, levels, showError, vocabularyVersion } from '../../state';
import { chooseLevelNames, levelNamesFit, levelNamesShown } from '../../level-names';
import { marksMoveOn, moveAfterMark, stopAtKnown } from '../../word-mode';
import { LevelMark } from '../LevelMark';
import { FocusFill } from '../FocusFill';
import { LevelSample } from '../LevelSample';
import { LevelBand } from '../word-panel/LevelBand';
import { PanelWord } from '../vocab/PanelWord';
import { BookSection, TickRow } from './parts';
import { definitionShown } from '../../word-sheet';
import { readPastKnown } from '../../read-past';

export function MarkingPage(): JSX.Element {
  return (
    <div class="book-page-body">
      <BookSection title="Setting a level">
        <AfterMarkChoice />
        <LevelButtonsChoice />
        <TickRow
          label="When I turn the page, mark the underlined words on it Known"
          hint="You can undo each page."
          checked={readPastKnown.value}
          onChange={(on) => (readPastKnown.value = on)}
        />
      </BookSection>
      <BookSection title="Next and previous word">
        <TickRow label="Next and Previous go to every word, Known words too" checked={stopAtKnown.value} onChange={(on) => (stopAtKnown.value = on)} />
        <TracedSentence />
      </BookSection>
    </div>
  );
}

/** The traced sentence ends at the first sentence end after this many words, or here. */
const TRACE_MAX_WORDS = 12;
const SENTENCE_END = /[.!?。！？]/;
const HEADING = /^H[1-6]$/;

/** Whether the level buttons show the levels' names, each choice with a drawing of its buttons (level-names.ts). */
function LevelButtonsChoice(): JSX.Element {
  const id = useId();
  const shown = readerLevels(levels.value).filter((level) => !offPath.value.has(level.id));
  const choices = [
    { names: true, label: 'With names' },
    { names: false, label: 'Without names' },
  ];
  return (
    <div class="try-field" role="group" aria-labelledby={id}>
      <p id={id} class="try-label">
        Level buttons
      </p>
      <div class="joined-row icon-cells level-names-choice">
        {choices.map(({ names, label }) => (
          <button key={label} type="button" aria-pressed={levelNamesShown() === names} onClick={() => chooseLevelNames(names)}>
            <span class="level-names-drawing" aria-hidden="true">
              {shown.slice(0, 2).map((level) => (
                names ? (
                  <LevelMark key={level.id} level={level.id} class="book-lang">
                    {level.name}
                  </LevelMark>
                ) : (
                  <LevelSample key={level.id} level={level.id} />
                )
              ))}
            </span>
            <span class="cell-label">{label}</span>
          </button>
        ))}
      </div>
      {levelNamesShown() && !levelNamesFit(shown) && <p class="try-hint">There are too many level names, or they are too long, to fit on the buttons.</p>}
    </div>
  );
}

/** A word in a drawing, too small to read: only its level's mark. */
function BlankWord({ level }: { level: Level }): JSX.Element {
  return (
    <LevelMark level={level} class="after-mark-word">
      {'\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0'}
    </LevelMark>
  );
}

/**
 * What the word panel does after you pick a level (Ane, 9 Dec: "a setting with a nice illustration"): a pick-one row
 * of two small drawings. Each is a line of text with the word just marked in its Learning highlight, and the word
 * panel under it. Going on, the panel holds the next word, which wears the fill of the word in focus, and the fill
 * left on the marked word fades; staying, the panel holds the marked word and the fill stays on it. A choice changes the setting at once and Settings stays as it is.
 */
function AfterMarkChoice(): JSX.Element {
  const id = useId();
  const learning = readerLevels(levels.value)[0]?.id ?? 1;
  const choices = [
    { on: true, label: 'Go to the next word' },
    { on: false, label: 'Stay on the word' },
  ];
  return (
    <div class="try-field" role="radiogroup" aria-labelledby={id}>
      <p id={id} class="try-label">
        After you pick a level
      </p>
      <div class="joined-row icon-cells after-mark-thumbs">
        {choices.map(({ on, label }) => (
          <label key={label} class="after-mark-thumb">
            <input type="radio" name={id} checked={moveAfterMark.value === on} onChange={() => (moveAfterMark.value = on)} />
            <span class="after-mark-drawing" aria-hidden="true">
              <span class="after-mark-line">
                <span class="after-mark-text after-mark-text-short" />
                <FocusFill fading={on}>
                  <BlankWord level={learning} />
                </FocusFill>
                {on ? (
                  <FocusFill>
                    <BlankWord level={UNKNOWN} />
                  </FocusFill>
                ) : (
                  <BlankWord level={UNKNOWN} />
                )}
                <span class="after-mark-text" />
              </span>
              <span class="after-mark-line">
                <span class="after-mark-text" />
              </span>
              <span class="after-mark-panel">
                <BlankWord level={on ? UNKNOWN : learning} />
                <span class="after-mark-text after-mark-text-gloss" />
              </span>
            </span>
            <span class="cell-label">{label}</span>
          </label>
        ))}
      </div>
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
  const [stayed, setStayed] = useState<false | 'off' | 'unknown'>(false);

  async function mark(level: Level): Promise<void> {
    if (at === null) return;
    const token = tokens[at]!;
    const before = vocabulary.level(lang, token.word);
    levelSetBy('button', null);
    try {
      await vocabulary.set(lang, [{ word: token.word, level }]);
    } catch {
      showError('Could not save that change. Please try again.');
      return;
    }
    const moves = marksMoveOn(level, before);
    // Why it stayed, when it did: the setting, or Unknown chosen for a word that has a level (the book does the same).
    setStayed(moves ? false : moveAfterMark.value ? 'unknown' : 'off');
    if (!moves) return setOutlined(at);
    const next = tokens.findIndex((t, i) => i > at && stopsAt(t, lang));
    setOutlined(next >= 0 ? next : at);
  }

  const word = at === null ? null : tokens[at]!.printed;
  return (
    <div class="trace">
      <p class="trace-text book-lang" {...bookText(lang)}>
        {tokens.map((token, i) => {
          const stop = stops.indexOf(i);
          const level = vocabulary.level(lang, token.word);
          const word =
            token.vocab && token.word ? (
              <PanelWord word={token.word} level={level} lang={lang}>
                {token.printed}
              </PanelWord>
            ) : (
              token.printed
            );
          return (
            <span key={i}>
              <span class="trace-word">
                {i === at ? <FocusFill>{word}</FocusFill> : word}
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
          label={word ? `Mark ${word}` : 'Mark the selected word'}
          keys={false}
          disabled={at === null}
          onChoose={(level) => void mark(level)}
        />
      </div>
      <p class="try-hint" role="status">
        {word === null ? 'There are no more words to step to in this sentence.' : stayed === 'off' ? `${word} stays selected because “Go to the next word” is off.` : stayed === 'unknown' ? `Unknown keeps ${word} selected, as it does in the book.` : <>Try it: mark <strong>{word}</strong>. This marks it in your book too.</>}
      </p>
      {/* What the phone's low sheet shows at each stop (LP6). */}
      <p class="try-hint">
        {definitionShown.value === 'tap' ? 'On a phone, you see the word first, then tap Show definition.' : 'On a phone, you see the word and its definition together.'}
      </p>
    </div>
  );
}
