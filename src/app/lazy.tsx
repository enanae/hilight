import { signal } from '@preact/signals';
import { h, type ComponentChildren, type ComponentType } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Modal } from './components/Modal';
import { PartGuard } from './components/PartGuard';
import { afterOpening } from './opening';
import { showError } from './state';

/**
 * Bumped when the parts whose code could not be fetched are tried again: when the device comes back online, or a
 * while later. Before, a part that failed once (a first visit, before the service worker keeps the app's files, with
 * the connection gone for a moment) stayed missing until a reload: the word panel never opened again, whatever the
 * reader tapped (first-session break test, 17 Dec).
 */
const tryAgain = signal(0);
const TRY_AGAIN_MS = 10_000;
let againPending: (() => void) | null = null;

function scheduleTryAgain(): void {
  if (againPending || typeof window === 'undefined') return;
  const again = () => {
    window.removeEventListener('online', again);
    clearTimeout(timer);
    againPending = null;
    tryAgain.value++;
  };
  const timer = setTimeout(again, TRY_AGAIN_MS);
  window.addEventListener('online', again);
  againPending = again;
}

/** Starts every registered loader, so that the first use of a lazy part finds its code already fetched. */
const loaders: (() => Promise<unknown>)[] = [];

/** A dialog's frame, shown while its code is fetched: its title and how it closes. */
export interface DialogFrame {
  title: string;
  onClose(): void;
  /**
   * The place's own frame, where it is not a plain dialog: Sort's low sheet on a phone and Practice and Sort's column
   * beside the book on a computer (PracticeFrame). Drawn in a dialog instead, Sort moved from a whole page to its low
   * sheet when its code arrived (launch checklist F6, 20 Dec 2026).
   */
  shell?: ComponentType<{ title: string; onClose(): void; children: ComponentChildren }>;
}


/**
 * A component whose code is fetched the first time it is rendered, and kept
 * after that. Until the code has arrived it renders nothing, or, for a dialog
 * given a `frame`, the dialog's frame (title bar and close button) with grey
 * bars in its body, so that the tap that opened it is answered at once. The
 * wrapper takes two extra props. `when` (default true): the component is not
 * rendered, nor its code fetched, until `when` has been true once, and it
 * stays mounted from then on. `onFail`: called when the code could not be
 * fetched, so that the caller can reset what asked for the part; the next
 * render with `when` newly true, or the next mount, tries again. Written by
 * hand instead of `lazy` and `Suspense` from `preact/compat`, which would add
 * their own module to the main chunk.
 */
export function lazyComponent<P extends object>(
  load: () => Promise<ComponentType<P>>,
  options: { frame?: DialogFrame; waiting?: ComponentType; name?: string } = {},
): ComponentType<P & { when?: boolean; onFail?: () => void }> {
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
  preloadWhenIdle();

  return function Lazy({ when = true, onFail, ...props }) {
    const wanted = useRef(false);
    // Said once, not again at each try on its own that fails too; said again for each open the reader asks for.
    const told = useRef(false);
    const [, setArrived] = useState(false);
    if (when) wanted.current = true;
    const again = tryAgain.value;
    const latestOnFail = useRef(onFail);
    latestOnFail.current = onFail;
    // A part that stopped working (PartGuard) is drawn afresh at the reader's next open. One that works is kept as it
    // was left: Vocabulary keeps its list's place, the word page open in it and its filters (full run of 21 Dec 2026).
    const tries = useRef(0);
    const failed = useRef(false);
    const wasWanted = useRef(when);
    if (when && !wasWanted.current && failed.current) {
      tries.current++;
      failed.current = false;
    }
    wasWanted.current = when;
    const fail = () => {
      failed.current = true;
      latestOnFail.current?.();
    };

    // Drawn without the part: its code may arrive before this effect runs (the idle preload landing in between), and
    // then nothing else would draw it again, leaving the frame's grey bars for good.
    const drewFrame = !component;
    useEffect(() => {
      // Closed (a failure closes the panel through onFail): the reader's next open is answered, if it fails too.
      if (!when) {
        told.current = false;
        return;
      }
      if (component) {
        if (drewFrame) setArrived(true);
        return;
      }
      start().then(
        () => {
          told.current = false;
          setArrived(true);
        },
        () => {
          wanted.current = false;
          latestOnFail.current?.();
          scheduleTryAgain();
          if (told.current) return;
          told.current = true;
          showError('Could not load that panel. Check your internet connection and try again.');
        },
      );
    }, [when, again]);

    if (!wanted.current) return null;
    if (component) return h(PartGuard, { key: tries.current, name: options.name ?? 'A part of the screen', onFail: fail }, h(component, props as unknown as P));
    if (options.frame) return h(FramePlaceholder, options.frame);
    // A panel's own frame while its code is on its way (Contents, Vocabulary: frame/PanelWaiting.tsx), while it is open.
    return options.waiting && when ? h(options.waiting, {}) : null;
  };
}

/** A dialog's title bar and close button over a body of grey bars (definition-popup.css, .hl-ph-line), for a screen reader "Loading". */
function FramePlaceholder({ title, onClose, shell: Shell }: DialogFrame) {
  const body = (
    <div class="modal-frame-body">
      <span class="visually-hidden">Loading…</span>
      {['70%', '90%', '60%', '80%'].map((width) => (
        <span key={width} class="hl-ph-line" aria-hidden="true" style={{ width }} />
      ))}
    </div>
  );
  if (Shell) {
    return (
      <Shell title={title} onClose={onClose}>
        {body}
      </Shell>
    );
  }
  return (
    <Modal title={title} class="modal-frame" onClose={onClose} moves={false}>
      {body}
    </Modal>
  );
}

/**
 * Starts every loader; each fetches its code once, and a failed one is tried again on the next call. While a book is
 * opening they wait until it is open: its file and the reader's code go first on a slow connection (felt speed, 9 Dec).
 */
function startAll(): void {
  afterOpening(() => {
    for (const start of loaders) start().catch(() => {});
  });
}

/** Fetches the code of every lazy part once the browser is idle, ignoring failures: a later use tries again. */
export function preloadLazyParts(): void {
  if ('requestIdleCallback' in window) window.requestIdleCallback(startAll);
  else setTimeout(startAll, 1000);
}

let idleScheduled = false;

/** How long after the page has loaded the idle preload may begin. */
const PRELOAD_AFTER_LOAD_MS = 5000;

/**
 * The first idle moment after the page has loaded starts the loaders, also
 * on the start screen and before a stored book is restored (main.tsx calls
 * preloadLazyParts only after that). Only where the browser has
 * requestIdleCallback; elsewhere preloadLazyParts does it.
 */
function preloadWhenIdle(): void {
  if (idleScheduled || typeof window === 'undefined' || !('requestIdleCallback' in window)) return;
  idleScheduled = true;
  // A few seconds after loading: a first visit's start page is still fetching the reader, and a book tapped at once
  // goes before these (felt speed, 9 Dec).
  const schedule = () => setTimeout(() => window.requestIdleCallback(startAll, { timeout: 3000 }), PRELOAD_AFTER_LOAD_MS);
  if (document.readyState === 'complete') schedule();
  else window.addEventListener('load', schedule, { once: true });
}
