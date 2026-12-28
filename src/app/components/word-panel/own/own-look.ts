/** What the parts of the reader's own word panel are called, their icons, and the classes for its letter sizes. */
import type { ButtonId, PanelArrangement } from '../../../../word-panel/arrangement';
import { targetLanguage } from '../../../../translate/translator';
import { ACTION_KEYS, bothShortcuts } from '../../../action-keys';
import { languageName } from '../../../languages';
import type { LowFacts } from '../LowLine';
import type { WordPanelIconName } from '../WordPanelIcon';

/** The buttons that are drawn alike. Listen, the levels, the moves and Close have a drawing of their own. */
export type PlainButtonId = Exclude<ButtonId, 'listen' | 'levels' | 'moves' | 'close'>;

interface PlainButtonLook {
  name(language: string): string;
  /** What the button says while what it opened is open. */
  hides?: string;
  /** None for Ignore: its icon was not understood without its name, so it says its name in every look. */
  icon?: WordPanelIconName;
  /** As aria-keyshortcuts has it: two keys with a space between them. */
  key?: string;
}

export const PLAIN_BUTTONS: Record<PlainButtonId, PlainButtonLook> = {
  sentence: { name: sentenceIn, hides: 'Hide the sentence', icon: 'translate-sentence', key: ACTION_KEYS.translate },
  definitions: { name: () => 'All definitions', hides: 'Hide the definitions', icon: 'tab-definitions' },
  times: { name: () => 'How often in this book', hides: 'Hide the count', icon: 'repeat' },
  more: { name: () => 'More about this word', hides: 'Show less', icon: 'more' },
  fix: { name: () => 'Fix', icon: 'tab-fix', key: ACTION_KEYS.fix },
  list: { name: () => 'Add to a list', icon: 'lists', key: bothShortcuts('lists') },
  page: { name: () => 'Vocabulary page', icon: 'vocabulary', key: ACTION_KEYS.vocabulary },
  ignore: { name: () => 'Ignore', key: ACTION_KEYS.ignore },
};

/** "Sentence in English"; a device in a language HiLight has no name for is not told a code. */
function sentenceIn(language: string): string {
  const code = targetLanguage(language);
  const name = languageName(code);
  return name === code ? 'Translate the sentence' : `Sentence in ${name}`;
}

export const ownSizes = ({ wordSize, textSize }: PanelArrangement): string => `own-panel own-word-${wordSize} own-text-${textSize}`;

/** The facts on the word's line, without those the reader has taken away. */
export function ownFacts(facts: LowFacts, { article, form, reading }: PanelArrangement): LowFacts {
  const { reading: read, baseReading, ...rest } = facts;
  return {
    ...rest,
    ...(reading && read !== undefined && { reading: read }),
    ...(reading && baseReading !== undefined && { baseReading }),
    article: article ? (facts.article ?? null) : null,
    plural: form ? (facts.plural ?? null) : null,
    after: form ? (facts.after ?? null) : null,
  };
}
