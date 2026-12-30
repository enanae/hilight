/**
 * Parts shared by the screens of a sort (stories SP4 to SP7): the top line with its dots and Undo, the word's
 * sentence, Ignore under the levels, and a word that has been sorted with its definition.
 */
import { ACTION_KEYS, dataKey, keyLabel } from '../../action-keys';
import { bookText } from '../../../text/script';
import type { JSX } from 'preact';
import { tokenize, wordKey } from '../../../text/tokenizer';
import { standsFor } from '../../../vocab/stands-for';
import { shownWord, skipName, type Outcome, type Sort, type SortItem } from '../../../pile/pile';
import { levelName } from '../LevelMark';
import { outcomeNow } from '../../sort';
import { levels, vocabularyVersion } from '../../state';
import { DefinitionText } from '../BookPieces';
import { PanelWord } from '../vocab/PanelWord';
import { useShortDefinition } from './card-definition';
import { FrameSlot } from '../frame/FrameSlot';
import { undoLabel } from '../../message-words';
import { SentenceText } from '../vocab/SentenceText';

/** Longer than this, a card's sentence is shown as a piece around the word. */
const LONG_SENTENCE_CHARS = 120;
/** The piece: this many words before the word, and the word with this many after it. */
const PIECE_BEFORE = 3;
const PIECE_WORDS = 7;

/**
 * The top line: a dot per word; Undo, named with the word it takes back ("Undo de"), at the end
 * of the frame's title row (GR3), near at hand and away from the thumb (D8). Greyed out until there is something to undo.
 */
export function TopLine({ count, done, last, onUndo }: { count: number; done: number; last: string | null; onUndo(): void }): JSX.Element {
  return (
    <div class="sort-top">
      <span class="sort-dots" aria-label={`${done} of ${count} sorted`} role="img">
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
          hidden={last === null}
          onClick={onUndo}
        >
          {last ? undoLabel(last) : 'Undo'}
          <Key>{keyLabel('undo')}</Key>
        </button>
      </FrameSlot>
    </div>
  );
}

const matcher = (item: SortItem, lang: string) => (key: string) => standsFor(key, item.word, lang);

/** The word's sentence wearing its level, whole when short, else the piece around it (D2). */
export function CardSentence({ item, sentence, lang }: { item: SortItem; sentence: string | null; lang: string }): JSX.Element | null {
  if (!sentence) return null;
  const text = sentence.length > LONG_SENTENCE_CHARS ? pieceOf(sentence, lang, matcher(item, lang)) : sentence;
  return (
    <p class="sort-sentence book-lang" {...bookText(lang)}>
      <SentenceText text={text} language={lang} matches={matcher(item, lang)} />
    </p>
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

/** An outcome's name: the level's own name, or "Ignored" (or "Not a word", for a word cut out). */
function outcomeName(outcome: Outcome, skip: string): string {
  if (outcome === 'name') return 'Ignored';
  if (outcome === 'skip') return skip;
  return levelName(levels.value, outcome.level);
}

/** What a sorted word is now, in words: its level may have been changed since it was answered. */
export function outcomeSaid(sort: Sort, word: string): string {
  void vocabularyVersion.value;
  return outcomeName(outcomeNow(sort.language, word), skipName(sort, word));
}

/** A word of the sort as it is now: wearing its level and answering as on the page, or dotted when ignored. */
export function SortedWord({ item, lang, class: className }: { item: SortItem; lang: string; class: string }): JSX.Element {
  void vocabularyVersion.value;
  const outcome = outcomeNow(lang, item.word);
  if (isIgnored(outcome)) return <span class={`${className} sort-ignored-word book-lang`}>{shownWord(item)}</span>;
  return (
    <PanelWord key={item.word} word={item.word} level={outcome.level} lang={lang} class={`${className} book-lang`}>
      {shownWord(item)}
    </PanelWord>
  );
}

/** A sorted word's definition in a few words, beside it. */
export function ShortDefinition({ item, lang, class: className }: { item: SortItem; lang: string; class: string }): JSX.Element {
  return (
    <span class={className}>
      <DefinitionText text={useShortDefinition(item, lang)} word={item.word} lang={lang} />
    </span>
  );
}
