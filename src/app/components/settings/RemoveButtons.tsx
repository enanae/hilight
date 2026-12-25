import type { JSX } from 'preact';
import { SmallAction, useDeliberatePress } from './parts';

/**
 * Remove, on a line of its own under what it removes. Pressed once it asks: it turns red in its place, under the
 * finger, and Keep comes beside it, so that nothing moves (style guide 2.1). A second press that comes too soon to be
 * meant does nothing.
 */
export function RemoveButtons(props: { children: string; label: string; asking: boolean; class?: string; onAsk(): void; onKeep(): void; onRemove(): void }): JSX.Element {
  const { asking, label } = props;
  const remove = useDeliberatePress(asking, props.onRemove);
  return (
    <span class={props.class ? `space-part-actions ${props.class}` : 'space-part-actions'}>
      <SmallAction danger={asking} label={label} onClick={asking ? remove : props.onAsk}>
        {props.children}
      </SmallAction>
      {asking && <SmallAction onClick={props.onKeep}>Keep</SmallAction>}
    </span>
  );
}
