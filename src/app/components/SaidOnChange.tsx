import { useRef } from 'preact/hooks';
import { LiveRegion } from './LiveRegion';

/** Says `text` through a live region when it changes, not when first drawn. */
export function SaidOnChange({ text }: { text: string }) {
  const first = useRef(text);
  const changed = useRef(false);
  if (text !== first.current) changed.current = true;
  return <LiveRegion text={changed.current ? text : null} />;
}
