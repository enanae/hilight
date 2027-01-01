/**
 * The message line (style guide part 9, shared parts SP1): one 44 px line just above the bar, panel or band it is
 * about, never inside it. From the far end: ×, a mark for the kind of message, the words, then Undo or another action
 * at the thumb end. With the left-handed setting it runs the other way. Every message line also goes with a swipe
 * sideways, as × puts it away (swipe-away.ts): the word panel's and the tips' did not, the page's toasts did.
 */
import { ACTION_KEYS } from '../action-keys';
import type { ComponentChildren, JSX } from 'preact';
import { useRef } from 'preact/hooks';
import { language, levels, verticalShown } from '../state';
import { levelSample } from '../../levels/sample';
import type { Level } from '../../types';
import type { LevelChange } from '../state';
import { isLongMessage, levelInMessage, wordAndState } from '../message-words';
import { useSwipeAway } from '../use-swipes';
import { readingHand } from '../word-sheet';
import { Icon } from './Icon';
import { LevelMark } from './LevelMark';
import { UndoButton } from './UndoButton';
import { withBookText } from './BookText';

export type MessageKind = 'word' | 'tip' | 'error' | 'notice';

export interface MessageAction {
  label: string;
  run(): void;
}

export interface MessageLineProps {
  text: string;
  detail?: string;
  kind: MessageKind;
  /** The level of the word the message is about, when its words do not name it. */
  level?: Level | undefined;
  /** Many words moved between two levels: drawn as their "Aa" samples, before → after, in place of the words (GR6). */
  change?: LevelChange | undefined;
  /** The tip's own drawing, for a tip. */
  tipMark?: ComponentChildren;
  undo?: (event: MouseEvent) => void;
  action?: MessageAction;
  /** × or a swipe sideways put the message away; `event` is ×'s click, none for a swipe. */
  onClose: (event?: MouseEvent) => void;
  /**
   * The phone's word panel (ergonomics round 3, 9 Dec): the line is one wide Undo in its middle that names what it takes
   * back ("Undo casa: Learning"), × at the thumb's end. At the thumb's end of the line Undo sat where the thumb bends
   * into the palm; in the middle either thumb reaches it easily. Only for "word: level" messages.
   */
  undoHolds?: boolean;
  /** The ×'s name: "Dismiss", or "Close tip" for a tip. */
  closeLabel?: string;
  class?: string;
}

/** The small mark before the words: the level's "Aa" for a word, the tip's drawing, or an ink "!" for an error. */
function KindMark({ kind, text, level: given, tipMark }: Pick<MessageLineProps, 'kind' | 'text' | 'level' | 'tipMark'>): JSX.Element | null {
  if (kind === 'error') return <Icon name="alert" size={20} class="message-line-mark message-line-alert" />;
  if (kind === 'tip') return <span class="message-line-mark message-line-tip">{tipMark}</span>;
  const level = given ?? levelInMessage(text, levels.value);
  if (level === null) return null;
  return (
    <LevelMark level={level} class="message-line-mark message-line-sample book-lang" lang={language.value}>
      {levelSample(language.value)}
    </LevelMark>
  );
}

/**
 * "hermana: Learning" with the word set apart, as on the page, on one line: only the word is cut short when the line is
 * narrow, never what happened to it. Other messages as they are, wrapping if they must.
 */
function Words({ text, detail, mark }: { text: string; detail?: string; mark: JSX.Element | null }): JSX.Element {
  const parts = wordAndState(text);
  return (
    // The app's sentence, left to right wherever it stands (a right-to-left book's Vocabulary list), with the book's
    // words in it in their own direction (R23 youssef-13).
    <p class={parts ? 'message-line-text message-line-text-word' : 'message-line-text'} title={text} dir="ltr">
      {parts ? (
        <>
          {mark}
          <WordNamed word={parts.word} />
          <span class="message-line-state">{parts.joiner}{parts.state}</span>
        </>
      ) : (
        withBookText(text)
      )}
      {detail && <small class="message-line-detail">{withBookText(detail)}</small>}
    </p>
  );
}

/** The word a message is about, set apart; of "homme and 3 more" (R21 design A) only the first word. */
function WordNamed({ word }: { word: string }): JSX.Element {
  const more = /^(.+?)( and \d[\d,.  ]* more)$/u.exec(word);
  if (!more) return <b class="message-line-word" dir="auto">{word}</b>;
  return (
    <>
      <b class="message-line-word" dir="auto">
        {more[1]}
      </b>
      <span class="message-line-more">{more[2]}</span>
    </>
  );
}

/**
 * A change of many words drawn, not told (guidelines round GR6, style guide part 9): the "Aa" of the level they left, an
 * arrow, and the "Aa" of the level they took, as the level row draws them. The message's words are still read out.
 */
function ChangeDrawn({ text, change }: { text: string; change: LevelChange }): JSX.Element {
  const sample = levelSample(language.value);
  return (
    <>
      <span class="message-line-mark message-line-change-drawn" aria-hidden="true">
        <LevelMark level={change.from} class="message-line-sample book-lang" lang={language.value}>
          {sample}
        </LevelMark>
        <Icon name="arrow-right" size={18} class="message-line-arrow" />
        <LevelMark level={change.to} class="message-line-sample book-lang" lang={language.value}>
          {sample}
        </LevelMark>
      </span>
      <p class="message-line-text visually-hidden">{text}</p>
    </>
  );
}

/** The line itself, which a swipe sideways puts away as its × does. */
function MessageBox({ onClose, children, ...box }: { class: string; role?: 'alert' | undefined; onClose(): void; children: ComponentChildren }): JSX.Element {
  const line = useRef<HTMLDivElement>(null);
  useSwipeAway(line, onClose);
  return (
    <div ref={line} {...box}>
      {children}
    </div>
  );
}

export function MessageLine(props: MessageLineProps): JSX.Element {
  const { text, kind, undo, action, onClose, change } = props;
  const said = props.undoHolds && undo && !change ? wordAndState(text) : null;
  const parts = said?.joiner.startsWith(':') ? said : null;
  if (parts && undo) return <UndoLine {...props} parts={parts} undo={undo} />;
  const mark = change ? null : <KindMark kind={kind} text={text} level={props.level} tipMark={props.tipMark} />;
  const classes = ['message-line', `message-line-kind-${kind}`, readingHand.value === 'left' && 'message-line-left-hand', verticalShown.value && 'message-line-vertical', action && isLongMessage(text) && 'message-line-long', props.class].filter(Boolean).join(' ');
  return (
    <MessageBox class={classes} role={kind === 'error' ? 'alert' : undefined} onClose={onClose}>
      <button type="button" class="message-line-close" aria-label={props.closeLabel ?? 'Dismiss'} title={props.closeLabel ?? 'Dismiss'} onClick={onClose}>
        <Icon name="close" size={16} />
      </button>
      {/* Beside "hermana: Learning" the sample sits on the words' own baseline, inside their line. */}
      {!wordAndState(text) && mark}
      {change ? <ChangeDrawn text={text} change={change} /> : <Words text={text} detail={props.detail} mark={wordAndState(text) ? mark : null} />}
      {undo && <UndoButton message={text} onUndo={undo} />}
      {action && (
        <button type="button" class="btn btn-secondary btn-small message-line-act" onClick={() => action.run()}>
          <span class="btn-label">{action.label}</span>
        </button>
      )}
    </MessageBox>
  );
}

/** The line as one wide Undo naming what it takes back, × after it (MessageLineProps.undoHolds). */
function UndoLine(props: MessageLineProps & { parts: NonNullable<ReturnType<typeof wordAndState>>; undo: (event: MouseEvent) => void }): JSX.Element {
  const { text, parts, undo, onClose } = props;
  const classes = ['message-line', 'message-line-undo-wide', `message-line-kind-${props.kind}`, readingHand.value === 'left' && 'message-line-left-hand', props.class].filter(Boolean).join(' ');
  return (
    <MessageBox class={classes} onClose={onClose}>
      <button type="button" class="btn btn-secondary btn-small undo-button message-line-undo" aria-keyshortcuts={ACTION_KEYS.undo} title={`Undo ${text}`} onClick={undo}>
        <span class="btn-label message-line-undo-label">
          <span>Undo</span> <WordNamed word={parts.word} />
          <span class={parts.joiner.startsWith(':') ? 'message-line-state message-line-state-joined' : 'message-line-state'}>
            {parts.joiner.trimStart()}
            {parts.state}
          </span>
        </span>
      </button>
      <button type="button" class="message-line-close" aria-label={props.closeLabel ?? 'Dismiss'} title={props.closeLabel ?? 'Dismiss'} onClick={onClose}>
        <Icon name="close" size={16} />
      </button>
    </MessageBox>
  );
}
