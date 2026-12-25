/** The button that stands in a covered definition's place, and a picture of it for Settings. */
import type { JSX } from 'preact';

const LOOK = 'panel-button word-panel-low-show';
const SAYS = 'Show definition';

export function ShowDefinitionButton({ onShow }: { onShow(): void }): JSX.Element {
  return (
    <button
      type="button"
      class={LOOK}
      onClick={(event) => {
        event.stopPropagation();
        onShow();
      }}
    >
      {SAYS}
    </button>
  );
}

export function ShowDefinitionPicture(): JSX.Element {
  return <span class={LOOK}>{SAYS}</span>;
}
