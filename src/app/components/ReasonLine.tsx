/**
 * Why the main button under it is greyed out (round B, S4): one short line just above the button, empty while the
 * button can be pressed. It is always there, so the button keeps its place when the reason comes or goes. Every
 * greyed-out main button has one (first-hour walk, 9 Dec): "Open the book" on "Before you start" was greyed out with
 * no reason, and new readers read it as a label, not a button waiting for an answer. Look: reason-line in shared-parts.css.
 */
import type { ComponentChildren, JSX } from 'preact';

export function ReasonLine({ reason, id }: { reason: ComponentChildren; id?: string }): JSX.Element {
  return (
    <p class="reason-line" id={id} role="status">
      {reason}
    </p>
  );
}
