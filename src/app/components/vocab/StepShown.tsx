/** The next step of a sheet, in place of the one whose button was pressed: seen from its top, and where the keyboard goes on from. */
import type { ComponentChildren, JSX } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

/** A screen reader reads the step out as it takes the focus the button had. */
export function StepShown({ class: extra, children }: { class?: string; children: ComponentChildren }): JSX.Element {
  const step = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    step.current?.focus({ preventScroll: true });
    step.current?.closest('.frame-body')?.scrollTo?.({ top: 0 });
  }, []);
  return (
    <div ref={step} class={`step-shown${extra ? ` ${extra}` : ''}`} tabIndex={-1}>
      {children}
    </div>
  );
}
