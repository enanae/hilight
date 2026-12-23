/**
 * Parts shared by the screens of a sort (stories SP4 to SP7): the top line with its dots and Undo, the word's
 * sentence and a short piece of it, the strip of where it is met, and the row of answers outside the levels.
 */
import { ACTION_KEYS, dataKey, keyLabel } from '../../action-keys';
import { bookText } from '../../../text/script';
import type { ComponentChildren, JSX } from 'preact';
import { tokenize, wordKey } from '../../../text/tokenizer';
import { standsFor } from '../../../vocab/stands-for';
import { shownWord, type Answer, type Outcome, type SortItem } from '../../../pile/pile';
import { KNOWN } from '../../../types';
import { levelName } from '../LevelMark';
import { levels } from '../../state';
import { SortBar, shownSentence } from './SortBar';
import { FrameSlot } from '../frame/FrameSlot';
import { undoLabel } from '../../message-words';
import { SentenceText } from '../vocab/SentenceText';

/** Longer than this, a card's sentence is shown as a piece around the word. */
const LONG_SENTENCE_CHARS = 120;
/** The piece: this many words before the word, and the word with this many after it. */
const PIECE_BEFORE = 3;
const PIECE_WORDS = 7;

/**
 * The top line: what this screen is and a dot per word; Undo, named with the word it takes back ("Undo de"), at the end
 * of the frame's title row (GR3), near at hand and away from the thumb (D8). Greyed out until there is something to undo.
 */
export function TopLine({
  label,
  count,
  done,
  last,
  onUndo,
}: {
  label: string;
  count: number;
  done: number;
  last: string | null;
  onUndo: (() => void) | null;
}): JSX.Element {
  return (
    <div class="sort-top">
      {label && <span class="sort-top-label">{label}</span>}
      <span class="sort-dots" aria-label={`${Math.min(done, count)} of ${count} sorted`} role="img">
        {Array.from({ length: count }, (_, i) => (
          <i key={i} class={i < done ? 'done' : i === done ? 'now' : undefined} />
        ))}
      </span>
      <FrameSlot name="head-end">
        <button
          type="button"
          class="btn-secondary btn-small sort-undo"
          data-key={dataKey('undo')}
          aria-keyshortcuts={ACTION_KEYS.undo}
          title={last ?? undefined}
          // Nothing to undo: gone, not greyed out (style guide, Close, Back, Undo), keeping its room so the title row
          // never moves; a greyed Undo was read as broken.
          hidden={onUndo === null}
          onClick={() => onUndo?.()}
        >
          {last && onUndo ? undoLabel(last) : 'Undo'}
          <Key>{keyLabel('undo')}</Key>
        </button>
      </FrameSlot>
    </div>
  );
}

const matcher = (item: SortItem, lang: string) => (key: string) => standsFor(key, item.word, lang);

/** The word's sentence wearing its level, whole when short, else the piece around it (D2). */
export function CardSentence({ item, lang }: { item: SortItem; lang: string }): JSX.Element | null {
  // The sentence at the place picked on the bar, when one is (R21 C).
  const sentence = shownSentence(item);
  if (!sentence) return null;
  const text = sentence.length > LONG_SENTENCE_CHARS ? pieceOf(sentence, lang, matcher(item, lang)) : sentence;
  return (
    <p class="sort-sentence book-lang" {...bookText(lang)}>
      <SentenceText text={text} language={lang} matches={matcher(item, lang)} />
    </p>
  );
}

/** The longest of the item's other sentences as a card would show it (whole, or the piece), when it is longer than its own. */
export function longestPiece(item: SortItem, lang: string): string | null {
  const shown = (sentence: string) => (sentence.length > LONG_SENTENCE_CHARS ? pieceOf(sentence, lang, matcher(item, lang)) : sentence);
  const own = item.sentence ? shown(item.sentence).length : 0;
  let longest: string | null = null;
  for (const { sentence } of item.samples ?? []) {
    const text = shown(sentence);
    if (text.length > own && text.length > (longest?.length ?? 0)) longest = sentence;
  }
  return longest;
}

/** A short piece of the sentence around the word, the word in bold, for the check (D2). */
export function Snippet({ item, lang }: { item: SortItem; lang: string }): JSX.Element | null {
  if (!item.sentence) return null;
  const matches = matcher(item, lang);
  const piece = pieceOf(item.sentence, lang, matches);
  return (
    <span class="sort-snippet book-lang" {...bookText(lang)}>
      {tokenize(piece, lang).map((token, i) => (token.isWord && !token.isName && matches(wordKey(token, lang)) ? <b key={i}>{token.text}</b> : token.text))}
    </span>
  );
}

/** "…pie sobre la almohada, un ratón muy…": a few words either side of the word, with ellipses where it was cut. */
export function pieceOf(sentence: string, lang: string, matches: (key: string) => boolean): string {
  const tokens = tokenize(sentence.replace(/^…/, ''), lang);
  const words = tokens.map((t, i) => (t.isWord ? i : -1)).filter((i) => i >= 0);
  const matching = words.filter((i) => !tokens[i]!.isName && matches(wordKey(tokens[i]!, lang)));
  // Centred on the word as the card shows it: a form printed with a capital inside the sentence (doña Rosa) gives way
  // to one printed in lower case (color rosa) when there is one.
  const lower = (i: number) => tokens[i]!.text.charAt(0) === tokens[i]!.text.charAt(0).toLocaleLowerCase();
  const chosen = matching.find((i) => i === words[0] || lower(i)) ?? matching[0];
  const hit = chosen === undefined ? -1 : words.indexOf(chosen);
  if (hit < 0) return sentence;
  const first = words[Math.max(0, hit - PIECE_BEFORE)]!;
  const lastWord = Math.min(words.length - 1, Math.max(0, hit - PIECE_BEFORE) + PIECE_WORDS - 1);
  const last = words[lastWord]!;
  const text = tokens
    .slice(first, last + 1)
    .map((t) => t.text)
    .join('');
  return `${first > 0 ? '…' : ''}${text}${last < tokens.length - 1 ? '…' : ''}`;
}

/**
 * The word in large type and the bar of where it is met in the book (R21 C: the ticks say how often and where; no line
 * of text repeats it, Ane 8 Dec). `children` (a Not sure card's definition, once asked for) go right under the word,
 * where the Vocabulary word page and the word panel put a definition. `live`: the card on top, whose bar a finger can
 * move along; the card under it and the unseen cards that keep the room only draw theirs.
 */
export function WordHead({ item, lang, live = false, children }: { item: SortItem; lang: string; live?: boolean; children?: ComponentChildren }): JSX.Element {
  return (
    <>
      <div class="sort-word">{shownWord(item)}</div>
      {children}
      {item.stretches.some((count) => count > 0) && <SortBar item={item} lang={lang} live={live} />}
    </>
  );
}

/**
 * Ignore under the levels (SP11): one button for a name and a word in another language alike. A word once sorted
 * as "A name" counts as ignored too.
 */
export function OutsideRow({ current, onChoose, keys = false }: { current: Outcome | null; onChoose(outcome: Outcome): void; keys?: boolean }): JSX.Element {
  return (
    <div class="sort-outside">
      <button type="button" class="btn-secondary btn-small" data-key={keys ? dataKey('ignore') : undefined} aria-pressed={isIgnored(current)} onClick={() => onChoose('skip')}>
        Ignore{keys && <Key>{keyLabel('ignore')}</Key>}
      </button>
    </div>
  );
}

/** Whether an outcome leaves the word ignored: Ignore, or "A name" from before the two became one. */
export function isIgnored(outcome: Outcome | null): outcome is 'skip' | 'name' {
  return outcome === 'skip' || outcome === 'name';
}

/** A key's chip on its button (story SP12); hidden where the pointer is a finger. */
export function Key({ children }: { children: string }): JSX.Element {
  return (
    <kbd class="key-chip" aria-hidden="true">
      {children}
    </kbd>
  );
}

/**
 * A pass answer's name after the pass, on the check screen and in the list beside the card: Know it is named by the
 * Known level's own name, as everywhere else (R18 Q8). One table: the two screens had a copy each, with "Known" typed
 * in, so a reader who renamed the level saw both names at once.
 */
export function checkAnswerName(answer: Answer): string {
  if (answer === 'know') return levelName(levels.value, KNOWN);
  if (answer === 'unsure') return 'Not sure';
  return 'Ignored';
}

/** An outcome's name: the level's own name, or "Ignored" (or "Not a word", for a word cut out). */
export function outcomeName(outcome: Outcome, skip: string = 'Ignored'): string {
  if (outcome === 'name') return 'Ignored';
  if (outcome === 'skip') return skip;
  return levelName(levels.value, outcome.level);
}
