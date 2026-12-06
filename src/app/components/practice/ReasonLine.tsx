/**
 * Why the main button under it is greyed out (round B, S4): one short line just above the bar, empty while the
 * button can be pressed. It is always there, so the bar keeps its place when the reason comes or goes.
 */
import type { JSX } from 'preact';

export function ReasonLine({ reason }: { reason: string | null }): JSX.Element {
  return (
    <p class="practice-reason" role="status">
      {reason ?? ''}
    </p>
  );
}
