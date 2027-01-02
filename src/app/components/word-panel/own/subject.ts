/**
 * What the reader's own word panel is about: a word (word-subject.tsx) or a phrase (OwnPhrasePanel.tsx). The panel puts the
 * parts where the reader wants them; the subject knows what each of them says and does.
 */
import type { ComponentChildren, JSX } from 'preact';
import { isFullRow, panelOfOnly, type Panel } from '../../../../word-panel/panel';
import type { ButtonLook, Kind, PartId } from '../../../../word-panel/parts';
import type { FacedPart, PartFace } from './part-faces';

export interface Subject {
  kind: Kind;
  /** What tells this word or phrase from the next, so that nothing is carried over. */
  name: string;
  lang: string;
  /** The definition waits for a press, and so does whatever has the answer in it. */
  covered: boolean;
  /** Whether the part has anything to say here. One that has not leaves its place to the others in its row. */
  says(id: PartId): boolean;
  /** The part written out with the word. `on`: whether another part is written out there too. */
  onLine(id: PartId, on: (id: PartId) => boolean): JSX.Element | null;
  /** Under the line, for what is written out with the word and too wide to stand beside it. */
  underLine?(on: (id: PartId) => boolean): ComponentChildren;
  /** Everything there is to read of the part. `asked`: the reader has pressed its button. */
  inFull(id: PartId, asked: boolean): ComponentChildren;
  /** A line of what there is to read, for the list of what can be added. */
  sample(id: PartId): ComponentChildren;
  face(id: FacedPart): PartFace;
  /** What a button says in place of its name, for the look `short`. */
  inShort?(id: PartId, name: string): JSX.Element;
  /** A button drawn in a way of its own. */
  button(id: PartId, look: ButtonLook): JSX.Element | null;
  press: Partial<Record<FacedPart, () => void>>;
  isOff(id: PartId): boolean;
  levels(named: boolean): JSX.Element;
  /** What can come after the panel has opened, above every button: an offer such as a download, or what ignoring the word does. */
  offers: ComponentChildren;
  onResize(): void;
  /** Just before something opens, so that a laptop's card grows upwards and the button stays under the pointer. */
  onHold(hasNewFoot?: boolean): void;
}

/** The panel as it is for this word or phrase. */
export function saying(panel: Panel, { says, covered }: Subject): Panel {
  const here = panelOfOnly(panel, says);
  if (!covered) return here;
  return { ...here, shown: here.shown.filter((id) => !HAS_THE_ANSWER.includes(id)), rows: here.rows.filter((row) => !isFullRow(row) || !HAS_THE_ANSWER.includes(row[0]!.id)) };
}

/** What has the answer in it waits with a covered definition, until the reader opens it. */
const HAS_THE_ANSWER: readonly PartId[] = ['sentence', 'definitions', 'examples', 'wordByWord'];
