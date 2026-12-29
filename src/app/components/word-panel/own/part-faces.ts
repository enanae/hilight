/** What the buttons of the reader's own word panel are called, their icons and their keys. */
import type { PartId } from '../../../../word-panel/parts';
import { targetLanguage } from '../../../../translate/translator';
import { ACTION_KEYS, bothShortcuts } from '../../../action-keys';
import { languageName } from '../../../languages';
import type { WordPanelIconName } from '../WordPanelIcon';

/** The levels, the arrows and Close have a drawing of their own, and so has Listen, which shows how far its voice is. The word is no button. */
export type FacedPart = Exclude<PartId, 'word' | 'levels' | 'previous' | 'next' | 'close' | 'listen'>;

export interface PartFace {
  name: string;
  icon: WordPanelIconName;
  /** What the button says while what it opened is open; else "Hide". */
  hides?: string;
  /** As aria-keyshortcuts has it: two keys with a space between them. */
  key?: string;
}

export const PART_FACES: Readonly<Record<FacedPart, PartFace>> = {
  more: { name: 'More about this word', icon: 'more', hides: 'Show less' },
  sentence: { name: 'Translate the sentence', icon: 'translate-sentence', key: ACTION_KEYS.translate },
  definitions: { name: 'All definitions', icon: 'tab-definitions' },
  forms: { name: 'Word forms', icon: 'tab-forms' },
  family: { name: 'Word family', icon: 'tab-family' },
  history: { name: 'Word history', icon: 'tab-origin' },
  note: { name: 'My note', icon: 'note' },
  inPhrase: { name: 'The phrase it is in', icon: 'tab-phrase' },
  examples: { name: 'More examples', icon: 'tab-context' },
  wordByWord: { name: 'Word by word', icon: 'word-by-word' },
  lists: { name: 'Add to a list', icon: 'lists', key: bothShortcuts('lists') },
  vocabulary: { name: 'Vocabulary page', icon: 'vocabulary', key: ACTION_KEYS.vocabulary },
  fix: { name: 'Fix this word', icon: 'tab-fix', key: ACTION_KEYS.fix },
  ignore: { name: 'Ignore word', icon: 'ignore', key: ACTION_KEYS.ignore },
  edit: { name: 'Edit panel', icon: 'change-panel' },
  definition: { name: 'Show definition', icon: 'show-definition' },
  article: { name: 'Article', icon: 'article' },
  dictionaryForm: { name: 'Dictionary form', icon: 'basic-form' },
  wordParts: { name: 'Parts of the word', icon: 'word-parts' },
  times: { name: 'Times in this book', icon: 'repeat' },
  phraseTimes: { name: 'Times in this book', icon: 'repeat' },
  pattern: { name: 'Grammar pattern', icon: 'grammar-pattern' },
};

/** "Sentence in English"; a device in a language HiLight has no name for is not told a code. */
function sentenceIn(language: string): string {
  const code = targetLanguage(language);
  const name = languageName(code);
  return name === code ? PART_FACES.sentence.name : `Sentence in ${name}`;
}

/** What each part is called wherever it is talked about, also one that has a drawing of its own. */
const OWN_NAMES: Partial<Record<PartId, string>> = { levels: 'Levels', previous: 'Previous', next: 'Next', close: 'Close', listen: 'Listen', definition: 'Definition' };

export const nameOf = (id: PartId, { name, face }: { name: string; face(id: FacedPart): PartFace }): string => (id === 'word' ? name : (OWN_NAMES[id] ?? face(id as FacedPart).name));

export const iconOf = (id: PartId, { face }: { face(id: FacedPart): PartFace }): WordPanelIconName => (id === 'close' || id === 'listen' ? id : face(id as FacedPart).icon);

export const faceOf = (id: FacedPart, language: string): PartFace => (id === 'sentence' ? { ...PART_FACES.sentence, name: sentenceIn(language) } : PART_FACES[id]);
