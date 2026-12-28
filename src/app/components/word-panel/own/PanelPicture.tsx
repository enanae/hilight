/** A small drawing of a word panel, made from its parts: how much there is to read, and how many buttons in how many rows. */
import type { JSX } from 'preact';
import type { PanelArrangement } from '../../../../word-panel/arrangement';

/** HiLight's own panel, for the drawing: four buttons, the levels, the moves with Ignore, and Close. */
const HILIGHTS_ROWS = [4, 1, 3, 1];

export function PanelPicture({ panel }: { panel: PanelArrangement | null }): JSX.Element {
  const rows = panel ? panel.rows.map((row) => row.length) : HILIGHTS_ROWS;
  return (
    <span class={panel ? `panel-picture panel-picture-word-${panel.wordSize}` : 'panel-picture'} aria-hidden="true">
      <span class="panel-picture-word" />
      {panel?.always.map((id) => <span key={id} class="panel-picture-text" />)}
      {rows.map((buttons, index) => (
        <span key={index} class="panel-picture-row">
          {Array.from({ length: buttons }, (_, place) => (
            <span key={place} />
          ))}
        </span>
      ))}
    </span>
  );
}
