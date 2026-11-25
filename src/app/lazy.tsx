import { h, type ComponentType } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { showError } from './state';

/** Starts every registered loader, so that the first use of a lazy part finds its code already fetched. */
const loaders: (() => Promise<unknown>)[] = [];

/**
 * A component whose code is fetched the first time it is rendered, and kept
 * after that. Until the code has arrived it renders nothing. The wrapper
 * takes one extra prop, `when` (default true): the component is not rendered,
 * nor its code fetched, until `when` has been true once, and it stays
 * mounted from then on. Written by hand instead of `lazy` and `Suspense`
 * from `preact/compat`, which would add their own module to the main chunk.
 */
export function lazyComponent<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P & { when?: boolean }> {
  let component: ComponentType<P> | null = null;
  let pending: Promise<unknown> | null = null;
  const start = () =>
    (pending ??= load().then(
      (loaded) => {
        component = loaded;
      },
      (error: unknown) => {
        // The next use tries again.
        pending = null;
        throw error;
      },
    ));
  loaders.push(start);

  return function Lazy({ when = true, ...props }) {
    const wanted = useRef(false);
    const [, setArrived] = useState(false);
    if (when) wanted.current = true;

    useEffect(() => {
      if (!wanted.current || component) return;
      start().then(
        () => setArrived(true),
        () => {
          wanted.current = false;
          showError('Part of the app could not be loaded. Check the connection and try again.');
        },
      );
    }, [wanted.current]);

    return wanted.current && component ? h(component, props as unknown as P) : null;
  };
}

/** Fetches the code of every lazy part once the browser is idle, ignoring failures: a later use tries again. */
export function preloadLazyParts(): void {
  const run = () => {
    for (const start of loaders) start().catch(() => {});
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(run);
  else setTimeout(run, 1000);
}
