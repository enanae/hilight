/**
 * Registers the service worker that keeps the app's files for offline use
 * (src/service-worker.js). Production builds only: the dev server and the
 * tests have no worker.
 */
import { updateOffer } from './offers';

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
  // After the page has loaded, so that storing the files does not compete with start-up.
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

export const UPDATE_MESSAGE = 'A new version of HiLight is ready.';
export const UPDATE_LABEL = 'Reload to update';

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
  container.addEventListener('controllerchange', () => {
    if (!updating) return;
    updating = false;
    reload();
  });
}
