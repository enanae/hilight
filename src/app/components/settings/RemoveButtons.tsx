import type { ComponentChildren, JSX } from 'preact';
import { useDeliberatePress } from '../DeleteButton';
import { SmallAction } from './parts';

/**
 * Remove, on a line of its own under what it removes. Pressed once it asks: it turns red in its place, under the
 * finger, and Keep comes beside it, so that nothing moves (style guide 2.1). A second press that comes too soon to be
 * meant does nothing, and until then the button looks as if it takes no press. `beside`: another button for the same
 * thing, in whose place Keep comes.
 */
export function RemoveButtons(props: { children: string; beside?: ComponentChildren; label: string; asking: boolean; class?: string; onAsk(): void; onKeep(): void; onRemove(): void }): JSX.Element {
  const { asking, label } = props;
  const { press, waiting } = useDeliberatePress(asking, props.onRemove);
  return (
    <span class={props.class ? `space-part-actions ${props.class}` : 'space-part-actions'}>
      <SmallAction danger={asking} waiting={waiting} label={label} onClick={asking ? press : props.onAsk}>
        {props.children}
      </SmallAction>
      {asking ? <SmallAction onClick={props.onKeep}>Keep</SmallAction> : props.beside}
    </span>
  );
}
