/** A small drawing of a word panel, made from its parts: how much there is to read, and how many buttons in how many rows. */
import type { JSX } from 'preact';
import type { Panel } from '../../../../word-panel/panel';

export function PanelPicture({ panel: { shown, rows } }: { panel: Panel }): JSX.Element {
  return (
    <span class="panel-picture" aria-hidden="true">
      <span class="panel-picture-word" />
      {shown.map((id) => (
        <span key={id} class="panel-picture-text" />
      ))}
      {rows.map((row, index) => (
        <span key={index} class="panel-picture-row">
          {row.map(({ id }) => (
            <span key={id} />
          ))}
        </span>
      ))}
    </span>
  );
}
