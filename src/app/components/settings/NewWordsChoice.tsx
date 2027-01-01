/** How many new words Practice brings a day, and when it stops bringing them (src/practice/new-words.ts, as in Anki). */
import type { JSX } from 'preact';
import type { Signal } from '@preact/signals';
import { useId } from 'preact/hooks';
import { NEW_A_DAY, newADay, PAUSE_ABOVE, pauseAbove } from '../../../practice/new-words';
import { PickOne, type PickOneOption } from '../PickOne';

export function NewWordsChoice(): JSX.Element {
  return (
    <>
      <NumberRow name="New words a day" setting={newADay} options={NEW_A_DAY.map((value) => ({ value, label: value === 0 ? 'None' : value }))} />
      <NumberRow
        name="Pause new words when more than this many are due"
        setting={pauseAbove}
        options={PAUSE_ABOVE.map((value) => ({ value, label: value === 'never' ? 'Never' : value }))}
      />
    </>
  );
}

/** A setting's name, and its choices in a joined row under it. */
function NumberRow<T>({ name, setting, options }: { name: string; setting: Signal<T>; options: readonly PickOneOption<T>[] }): JSX.Element {
  const id = useId();
  return (
    <div class="book-choice new-words-choice">
      <p class="book-switch-label" id={id}>
        {name}
      </p>
      <PickOne<T> labelledBy={id} value={setting.value} onChange={(value) => (setting.value = value)} options={options} />
    </div>
  );
}
