/**
 * Make a session (story TP6, mockup M4): a sentence at the top that says the session as it is chosen ("Practise 20
 * most frequent Learning words"), then three pick-one choices: Which words (each practised level, its "Aa" sample and
 * name, then a thin line and each of the reader's lists), Which words first? (Most frequent, Longest waiting, Newest) and How
 * many words? (5, 12, 20, All). "Start and keep this session" starts the round and keeps the session on the start
 * screen. With nothing to practise there is no Start: the line above it says why (as on the start screen).
 */
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import type { LevelConfig } from '../../../levels/config';
import { FIRST_NAMES, sessionSentence } from '../../../practice/session-words';
import { FIRST_ORDERS, type FirstOrder, type KeptSession, type SessionWords } from '../../../practice/sessions';
import { sessionSize, sizeCells, type PracticeSize } from '../../../practice/settings';
import type { Level } from '../../../types';
import type { WordList } from '../../../vocab/word-lists';
import { LevelMark, levelName } from '../LevelMark';
import { PickOne } from '../PickOne';
import { ReasonLine } from '../ReasonLine';
import { SessionName } from './SessionName';
import { fewerThan } from './StartChoice';

export type MadeSession = Omit<KeptSession, 'id'>;

interface Props {
  config: LevelConfig;
  /** The practised levels, in the reader's order. */
  levels: readonly Level[];
  lists: readonly WordList[];
  lang: string;
  /** How many words a session would give now. */
  available(made: Pick<MadeSession, 'words' | 'first'>): number;
  onStart(made: MadeSession): void;
}

/** "level:1" or "list:<id>": one value per row of Which words. */
type WhichValue = `level:${Level}` | `list:${string}`;

const wordsOf = (value: WhichValue): SessionWords => (value.startsWith('level:') ? { level: Number(value.slice('level:'.length)) as Level } : { list: value.slice('list:'.length) });

export function MakeSession({ config, levels, lists, lang, available, onStart }: Props): JSX.Element {
  const [which, setWhich] = useState<WhichValue>(`level:${levels[0] ?? 1}`);
  const [first, setFirst] = useState<FirstOrder>('frequent');
  const [size, setSize] = useState<PracticeSize>(sessionSize.peek());
  const words = wordsOf(which);
  const count = available({ words, first });
  const { cells, chosen } = sizeCells(count, size);
  return (
    <>
      {/* The session as chosen, said in one sentence that changes with each choice below (A, the sentence builder). */}
      <p class="practice-make-sentence" aria-live="polite">
        <SessionName pieces={sessionSentence(words, first, chosen)} config={config} lang={lang} />
      </p>
      <div class="practice-make-part">
        <p class="practice-size-label" id="practice-make-which">
          Which words
        </p>
        <PickOne<WhichValue>
          labelledBy="practice-make-which"
          column
          class="practice-sources practice-make-which"
          value={which}
          onChange={setWhich}
          options={[
            ...levels.map((level) => ({
              value: `level:${level}` as WhichValue,
              class: 'practice-source practice-make-level',
              labelClass: 'practice-make-level-name',
              label: (
                <>
                  <LevelMark level={level} class="practice-make-sample">
                    Aa
                  </LevelMark>
                  {levelName(config, level)}
                </>
              ),
            })),
            ...lists.map((list, i) => ({
              value: `list:${list.id}` as WhichValue,
              class: i === 0 ? 'practice-source practice-make-list practice-source-own-first' : 'practice-source practice-make-list',
              labelClass: 'practice-source-name',
              label: (
                <>
                  {list.name} <span class="practice-source-detail">Your list</span>
                </>
              ),
            })),
          ]}
        />
      </div>
      <div class="practice-make-part">
        <p class="practice-size-label" id="practice-make-first">
          Which words first?
        </p>
        <PickOne<FirstOrder> labelledBy="practice-make-first" class="practice-make-first" value={first} onChange={setFirst} options={FIRST_ORDERS.map((order) => ({ value: order, label: FIRST_NAMES[order] }))} />
      </div>
      {count > 0 && (
        <div class="practice-size">
          <p class="practice-size-label" id="practice-make-size">
            How many words?
          </p>
          <PickOne<PracticeSize>
            labelledBy="practice-make-size"
            value={chosen}
            onChange={setSize}
            options={cells.map((cell) => ({ value: cell.size, label: cell.size === 'all' ? 'All' : cell.size, disabled: cell.dimmed }))}
          />
          {cells.some((cell) => cell.size !== 'all' && cell.dimmed) && <p class="practice-size-note">{fewerThan(count, 'words')}</p>}
        </div>
      )}
      <ReasonLine reason={count === 0 ? (words.list !== undefined ? 'No words on this list to practise right now.' : `No ${levelName(config, words.level)} words to practise right now.`) : null} />
      {count > 0 && (
        <div class="practice-actions">
          <button type="button" class="btn-primary practice-start practice-keep" onClick={() => onStart({ words, first, size: chosen })}>
            Start and keep this session
          </button>
        </div>
      )}
    </>
  );
}
