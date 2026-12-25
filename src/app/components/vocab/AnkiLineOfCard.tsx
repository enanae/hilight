/** The line of a card that an import from Anki takes the word from, and the card's other lines to choose from. */
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { boldWord, firstExpression, plainText } from '../../../anki/field-text';
import { ownCard } from '../../../anki/own-card';
import type { AnkiNote } from '../../../anki/read-package';
import { bookText } from '../../../text/script';
import type { CardGroup } from '../../anki-import/file';
import type { ImportPlan } from '../../anki-import/plan';
import { languageName } from '../../state';
import { PickOne } from '../PickOne';
import type { AnkiPlan } from './AnkiImportChoices';

/** Under this share of words that the language has, the line is probably the wrong one. */
const FEW_IN_LANGUAGE = 0.5;

/** The kind of card whose line can be chosen. HiLight's own cards name their word themselves. */
const groupToChoose = ({ chosen }: AnkiPlan) => chosen.find(({ notes }) => !notes.every(({ guid }) => ownCard(guid)));

/** Whether the words look like another language's: the reader is asked for the right line first. */
export const seemsWrongLine = (choices: AnkiPlan, { inLanguage }: ImportPlan): boolean => groupToChoose(choices) !== undefined && inLanguage < FEW_IN_LANGUAGE;

/** The line in use; all the lines once the reader wants another, or when the words look wrong. */
export function AnkiLineOfCard({ choices, plan, language }: { choices: AnkiPlan; plan: ImportPlan; language: string }): JSX.Element | null {
  const [choosing, setChoosing] = useState(false);
  const group = groupToChoose(choices);
  if (!group || group.field === null) return null;
  const doubtful = seemsWrongLine(choices, plan);
  const field = group.field;
  const card = group.notes.find(({ fields }) => fields[field]) ?? group.notes[0]!;
  return (
    <>
      {doubtful && <p role="alert" class="anki-trouble">{`Few of these are ${languageName(language)} words. Choose the line of the card that has the ${languageName(language)} word.`}</p>}
      {choosing || doubtful ? (
        <LinesOfCard group={group} chosen={field} onChoose={(line) => choices.setField(group, line)} language={language} />
      ) : (
        <div class="anki-choice-head anki-line">
          <p>
            <small>{`Words are taken from “${group.fields[field] ?? ''}”`}</small>
            <Line html={card.fields[field] ?? ''} language={language} chosen />
          </p>
          <button type="button" class="btn btn-secondary btn-sm" onClick={() => setChoosing(true)}>
            Change
          </button>
        </div>
      )}
    </>
  );
}

/** The most lines of a card shown: some cards have thirty. */
const MOST_LINES = 5;
/** How far on the next card is taken, as cards beside each other are often alike. */
const NEXT_CARD = 7;

/** One of the reader's cards, a row for each line, the word marked in the row it is taken from. */
function LinesOfCard({ group, chosen, onChoose, language }: { group: CardGroup; chosen: number; onChoose(field: number): void; language: string }): JSX.Element {
  const [at, setAt] = useState(0);
  const card = group.notes[(at * NEXT_CARD) % group.notes.length]!;
  return (
    <div class="anki-choice">
      <div class="anki-choice-head">
        <h4 id="anki-word-field">{`Which line is the ${languageName(language)} word?`}</h4>
        <button type="button" class="btn btn-secondary btn-sm" onClick={() => setAt(at + 1)}>
          Another card
        </button>
      </div>
      <PickOne<number>
        column
        labelledBy="anki-word-field"
        value={chosen}
        onChange={onChoose}
        class="anki-fields"
        options={linesToShow(card, chosen).map((field) => ({
          value: field,
          label: <Line html={card.fields[field] ?? ''} language={language} chosen={field === chosen} />,
          detail: <small>{group.fields[field]}</small>,
        }))}
      />
    </div>
  );
}

/** The first lines that say something, and the chosen one. */
function linesToShow({ fields }: AnkiNote, chosen: number): number[] {
  const withText = fields.map((html, field) => ({ field, text: plainText(html) })).filter(({ text }) => text !== '').map(({ field }) => field);
  const first = withText.slice(0, MOST_LINES);
  return first.includes(chosen) ? first : [...first, chosen];
}

/** The longest text shown on a line. */
const LONGEST = 90;

function Line({ html, language, chosen }: { html: string; language: string; chosen: boolean }): JSX.Element {
  const text = plainText(html);
  const short = text.length > LONGEST ? `${text.slice(0, LONGEST)}…` : text;
  const word = chosen ? firstExpression(boldWord(html) ?? text, language) : '';
  const from = word ? short.indexOf(word) : -1;
  if (from < 0) return <span dir="auto">{short}</span>;
  return (
    <span {...bookText(language)}>
      {short.slice(0, from)}
      <mark>{word}</mark>
      {short.slice(from + word.length)}
    </span>
  );
}
