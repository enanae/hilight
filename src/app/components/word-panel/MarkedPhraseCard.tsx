/**
 * In a word's panel, the phrase the reader has marked and the word is in (Ane, 26 Dec 2026): the phrase with the word
 * picked out, what it means and its level, on a button that goes back to it. It is not offered as something new.
 */
import { ACTION_KEYS } from '../../action-keys';
import { shortDefinitionOf, type SavedPhraseHere } from '../../marked-phrase';
import { levels } from '../../state';
import { Icon } from '../Icon';
import { LevelMark, levelName } from '../LevelMark';
import { OwnWords } from './PatternCard';

export interface PhraseAround extends SavedPhraseHere {
  onOpen(): void;
}

export function MarkedPhraseCard({ around: { row, phrase, onOpen }, word, lang, covered }: { around: PhraseAround; /** The word the panel is on, as printed. */ word: string; lang: string; /** The word's definition waits to be shown, so the phrase's does too. */ covered: boolean }) {
  const definition = covered ? '' : shortDefinitionOf(row);
  const tapped = phrase.line.findIndex(({ text, own }) => own && text.includes(word));
  return (
    <button
      type="button"
      class="panel-button marked-phrase-card"
      title={`Show the whole phrase (${ACTION_KEYS.wholePhrase})`}
      aria-keyshortcuts={ACTION_KEYS.wholePhrase}
      onClick={(event) => {
        event.stopPropagation();
        onOpen();
      }}
    >
      <Icon name="chevron-left" size={18} />
      <span class="marked-phrase-card-body">
        <span class="marked-phrase-card-words book-lang" lang={lang} dir="auto">
          {phrase.line.map(({ text, own }, i) => {
            const read = <OwnWords text={text} tapped={i === tapped ? word : undefined} lang={lang} />;
            return own ? <LevelMark key={i} level={row.level}>{read}</LevelMark> : <span key={i}>{read}</span>;
          })}
        </span>
        {definition && (
          <span class="marked-phrase-card-definition" dir="auto">
            {definition}
          </span>
        )}
      </span>
      <span class="marked-phrase-card-level">
        <LevelMark level={row.level}>{levelName(levels.value, row.level)}</LevelMark>
      </span>
    </button>
  );
}
