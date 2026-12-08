/**
 * The message line (style guide part 9, shared parts SP1): one 44 px line just above the bar, panel or band it is
 * about, never inside it. From the far end: ×, a mark for the kind of message, the words, then Undo or another action
 * at the thumb end. With the left-handed setting it runs the other way.
 */
import type { ComponentChildren, JSX } from 'preact';
import { language, levels } from '../state';
import { reader } from '../actions';
import { levelSample } from '../../levels/sample';
import type { Level } from '../../types';
import { levelInMessage, wordAndState } from '../message-words';
import { readingHand } from '../word-sheet';
import { Icon } from './Icon';
import { LevelMark } from './LevelMark';
import { UndoButton } from './UndoButton';
import type { swipeAway } from './swipe-away';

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
  /** The tip's own drawing, for a tip. */
  tipMark?: ComponentChildren;
  undo?: (event: MouseEvent) => void;
  action?: MessageAction;
  onClose: (event: MouseEvent) => void;
  /** The ×'s name: "Dismiss", or "Close tip" for a tip. */
  closeLabel?: string;
  class?: string;
  /** Moved out of the way by a swipe (swipe-away.ts), and the like. */
  rest?: ReturnType<typeof swipeAway>;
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
    <p class={parts ? 'message-line-text message-line-text-word' : 'message-line-text'} title={text}>
      {parts ? (
        <>
          {mark}
          <b class="message-line-word">{parts.word}</b>
          <span class="message-line-state">{parts.joiner}{parts.state}</span>
        </>
      ) : (
        text
      )}
      {detail && <small class="message-line-detail">{detail}</small>}
    </p>
  );
}

export function MessageLine(props: MessageLineProps): JSX.Element {
  const { text, kind, undo, action, onClose } = props;
  const mark = <KindMark kind={kind} text={text} level={props.level} tipMark={props.tipMark} />;
  const classes = ['message-line', `message-line-kind-${kind}`, readingHand.value === 'left' && 'message-line-left-hand', reader.vertical?.value === true && 'message-line-vertical', props.class].filter(Boolean).join(' ');
  return (
    <div class={classes} role={kind === 'error' ? 'alert' : undefined} {...props.rest}>
      <button type="button" class="message-line-close" aria-label={props.closeLabel ?? 'Dismiss'} title={props.closeLabel ?? 'Dismiss'} onClick={onClose}>
        <Icon name="close" size={16} />
      </button>
      {/* Beside "hermana: Learning" the sample sits on the words' own baseline, inside their line. */}
      {!wordAndState(text) && mark}
      <Words text={text} detail={props.detail} mark={wordAndState(text) ? mark : null} />
      {undo && <UndoButton message={text} onUndo={undo} />}
      {action && (
        <button type="button" class="btn btn-secondary btn-small message-line-act" onClick={() => action.run()}>
          <span class="btn-label">{action.label}</span>
        </button>
      )}
    </div>
  );
}
