/**
 * One sentence on a word's or a phrase's Context tab, the same on both (Ane, 10 Dec: on a phrase's page, a tap on a
 * sentence showed nothing): a tap opens or closes it. Open, it shows the sentence's translation, made as the word
 * panel's Translate the sentence makes it (asking first where it needs a download, a link where this browser cannot),
 * and Open in book where the place can be opened.
 */
import type { ComponentChildren, JSX } from 'preact';
import { bookText } from '../../../text/script';
import { Icon } from '../Icon';
import { PhraseTranslation } from '../PhraseTranslation';

export function ContextSentence(props: {
  index: number;
  sentence: string;
  open: boolean;
  language: string;
  /** The sentence as shown, the word or phrase marked in it. */
  children: ComponentChildren;
  onToggle(): void;
  /** Opens the book at the sentence; none where the place cannot be found again. */
  onReadThere?: () => void;
  class?: string;
}): JSX.Element {
  const { open, language } = props;
  return (
    <li class={'vt-sentence-row' + (open ? ' open' : '') + (props.class ? ` ${props.class}` : '')} data-index={props.index}>
      <button type="button" class="vt-sentence-toggle" aria-expanded={open} onClick={props.onToggle}>
        <span class="vt-sentence book-lang" {...bookText(language)}>
          {props.children}
        </span>
      </button>
      {open && (
        <div class="vt-sentence-more">
          <div class="vt-sentence-translation" dir="auto">
            <PhraseTranslation text={props.sentence} noun="sentence" language={language} compact onResize={() => {}} />
          </div>
          {props.onReadThere && (
            <button type="button" class="btn btn-secondary btn-small vt-read-there" onClick={props.onReadThere}>
              Open in book
              <Icon name="chevron-right" class="btn-arrow" />
            </button>
          )}
        </div>
      )}
    </li>
  );
}
