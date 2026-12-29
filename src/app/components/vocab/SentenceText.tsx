/** A sentence from the book with the word met in it wearing its level's mark, and answering as in the book (PanelWord). */
import type { JSX } from 'preact';
import { tokenize, wordKey } from '../../../text/tokenizer';
import { vocabulary } from '../../../vocab/vocabulary';
import { vocabularyVersion } from '../../state';
import { PanelWord } from './PanelWord';

interface Props {
  text: string;
  language: string;
  /** Whether a word of the sentence (by its key) is the one looked at. */
  matches: (key: string) => boolean;
}

export function SentenceText({ text, language, matches }: Props): JSX.Element {
  // The level is shown as it is now: Undo in Sort takes it off just after the card is back.
  void vocabularyVersion.value;
  return (
    <>
      {tokenize(text, language).map((token, i) => {
        // A word the reader ignored as a name (Rosa) is not the word looked at (rosa), though its key is the same.
        if (!token.isWord || token.isName) return token.text;
        const key = wordKey(token, language);
        if (!matches(key)) return token.text;
        return (
          <PanelWord key={i} word={key} level={vocabulary.level(language, key)} class="vb-met">
            {token.text}
          </PanelWord>
        );
      })}
    </>
  );
}
