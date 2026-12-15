/**
 * Registers the service worker that keeps the app's files for offline use
 * (src/service-worker.js). Production builds only: the dev server and the
 * tests have no worker.
 */
import { afterOpening } from './opening';
import { updateOffer } from './offers';

/** How long after the page has loaded, or a book has opened, the worker is registered. */
const REGISTER_AFTER_MS = 3000;

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const register = () => {
    const base = import.meta.env.BASE_URL;
    navigator.serviceWorker
      .register(`${base}sw.js`, { scope: base })
      .then((registration) => watchForUpdate(registration, navigator.serviceWorker))
      .catch((error: unknown) => {
        // The app works without it, only not offline.
        console.warn('[hilight] the service worker was not registered:', error);
      });
  };
  // After the page has loaded and a book being opened is open and kept, so that storing the files competes with none
  // of them: a few seconds on, when the browser is idle.
  const whenIdle = () => ('requestIdleCallback' in window ? window.requestIdleCallback(register, { timeout: 3000 }) : register());
  const later = () => afterOpening(() => setTimeout(whenIdle, REGISTER_AFTER_MS));
  if (document.readyState === 'complete') later();
  else window.addEventListener('load', later, { once: true });
}

export const UPDATE_MESSAGE = 'A new version of HiLight is ready.';
export const UPDATE_LABEL = 'Reload to update';
/** Said in every other open tab once one tab moved to a new version. */
export const UPDATED_ELSEWHERE = 'HiLight was updated in another tab. Reload this tab to keep using it.';

/**
 * Offer the reader a new version once its worker is installed and waiting
 * (it waits until no page uses the old one, which may be never for an app
 * kept open on a phone). Their click asks the waiting worker to take over,
 * and the page reloads once it has; nothing reloads without the click.
 * The first install has no controller to replace, so it offers nothing.
 */
export function watchForUpdate(
  registration: Pick<ServiceWorkerRegistration, 'waiting' | 'installing' | 'addEventListener'>,
  container: Pick<ServiceWorkerContainer, 'controller' | 'addEventListener'>,
  reload: () => void = () => location.reload(),
): void {
  let updating = false;
  const offer = (worker: ServiceWorker) => {
    // Its own place in the line: it waits behind a warning about the reader's words, never takes its place (R22 ruth-3).
    updateOffer.value = {
      message: UPDATE_MESSAGE,
      label: UPDATE_LABEL,
      run: () => {
        updating = true;
        worker.postMessage({ type: 'skip-waiting' });
      },
    };
  };
  if (registration.waiting) offer(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' && container.controller) offer(worker);
    });
  });
  // A page that already had a worker when it opened: a new worker taking over it without its own click means another
  // tab of HiLight pressed Reload to update. This page still runs the old version's code on the new version's data,
  // so it asks to be reloaded too (docs/keeping-words-safe.md, threat 7).
  const hadController = container.controller !== null;
  let reloading = false;
  container.addEventListener('controllerchange', () => {
    if (reloading) return;
    if (updating) {
      updating = false;
      reloading = true;
      reload();
      return;
    }
    if (!hadController) return;
    updateOffer.value = { message: UPDATED_ELSEWHERE, label: 'Reload', run: () => reload() };
  });
}

/**
 * Tell the worker this version started well (the book from last time is open, or the start page is drawn): it keeps
 * this version from now on as the one to go back to, if a later version cannot start (docs/keeping-words-safe.md).
 */
export function reportStarted(): void {
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: 'started' });
  } catch {
    // No worker: nothing to keep.
  }
}
