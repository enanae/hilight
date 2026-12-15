import { useEffect, useRef } from 'preact/hooks';

/** Calls `onChange` while `active` whenever the window or the visible part of the page (an on-screen keyboard) changes. */
export function useViewportChange(active: boolean, onChange: () => void): void {
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => {
    if (!active) return;
    const changed = () => latest.current();
    const view = window.visualViewport;
    window.addEventListener('resize', changed);
    view?.addEventListener('resize', changed);
    view?.addEventListener('scroll', changed);
    return () => {
      window.removeEventListener('resize', changed);
      view?.removeEventListener('resize', changed);
      view?.removeEventListener('scroll', changed);
    };
  }, [active]);
}
