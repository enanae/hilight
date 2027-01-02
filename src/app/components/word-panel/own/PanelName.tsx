/** The name of the word panel in use, to save it with or to change (Ane, 29 Dec 2026: "it should be possible to name and save a layout"). */
import type { JSX } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { deleteSavedPanel, panelChoices, savePanel } from '../../../own-word-panel';
import { OWN_WORDS } from '../../../typing-help';
import { Icon } from '../../Icon';
import { openInEditor } from './open-in-editor';

const LONGEST_NAME = 40;

/** The name of the saved panel in use; undefined where the panel in use is not saved. */
export const savedName = (language: string): string | undefined => panelChoices(language).find(({ isNow }) => isNow)?.name;

export function PanelName({ language }: { language: string }): JSX.Element {
  const now = savedName(language);
  const [text, setText] = useState(now ?? '');
  const name = text.trim();
  const field = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => field.current?.select(), []);
  const isTaken = name !== now && panelChoices(language).some((one) => one.name === name);
  const back = (said: string) => (openInEditor.value = { list: 'choices', said });
  const save = () => {
    if (!name) return;
    if (name !== now) savePanel(language, name, now);
    back(`${name} is saved.`);
  };
  return (
    <form
      class="panel-name"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <input ref={field} type="text" {...OWN_WORDS} enterKeyHint="done" placeholder="Name" aria-label="Name of the panel" maxLength={LONGEST_NAME} value={text} onInput={(event) => setText(event.currentTarget.value)} />
      {/* Said before it is pressed: the panel that has the name now is lost. */}
      <button type="submit" class="btn btn-primary" disabled={!name}>
        {isTaken ? `Replace ${name}` : 'Save'}
      </button>
      {now && (
        <button
          type="button"
          class="panel-name-delete"
          onClick={() => {
            deleteSavedPanel(now);
            back(`${now} is deleted. The panel you see is still the same.`);
          }}
        >
          <Icon name="trash" />
          Delete {now}
        </button>
      )}
    </form>
  );
}
