/**
 * Registers the service worker that keeps the app's files for offline use
 * (src/service-worker.js). Production builds only: the dev server and the
 * tests have no worker.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const register = () => {
    const base = import.meta.env.BASE_URL;
    navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch((error: unknown) => {
      // The app works without it, only not offline.
      console.warn('[hilight] the service worker was not registered:', error);
    });
  };
  // After the page has loaded, so that storing the files does not compete with start-up.
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
