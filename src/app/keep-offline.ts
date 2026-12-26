/**
 * Asks the service worker to keep what this reader needs offline and the app does not store for everyone: the lists
 * of the languages of the books on the shelf, and the files this page loaded before the worker controlled it
 * (src/service-worker.js, 'keep').
 */
import { computed, effect } from '@preact/signals';
import { prepareAhead } from './prepare-ahead';
import { shelf } from './shelf';
import { primaryLanguage } from '../text/word-key';

/** The languages of the books on the shelf, as their codes in order, so that a book merely moved up asks for nothing. */
const shelfLanguages = computed(() => [...new Set(shelf.value.map((book) => primaryLanguage(book.language)))].sort().join(' '));

/** The app's files this page has loaded, by address. */
function loadedFiles(): string[] {
  const base = new URL(import.meta.env.BASE_URL, location.href).href;
  return performance
    .getEntriesByType('resource')
    .map((entry) => entry.name)
    .filter((url) => url.startsWith(base));
}

/** Ask now, if a worker controls the page and a book is on the shelf. */
function ask(container: Pick<ServiceWorkerContainer, 'controller'>): void {
  const languages = shelfLanguages.peek().split(' ').filter(Boolean);
  if (languages.length > 0) container.controller?.postMessage({ type: 'keep', languages, urls: loadedFiles() });
}

/** Ask once a book is on the shelf, and again for a book in another language or when a worker takes over the page. */
export function keepShelfOffline(container: Pick<ServiceWorkerContainer, 'controller' | 'addEventListener'> | undefined = navigator.serviceWorker): void {
  if (!container) return;
  const askLater = () => void prepareAhead('word lists for offline', () => ask(container));
  container.addEventListener('controllerchange', askLater);
  effect(() => {
    if (shelfLanguages.value) askLater();
  });
}
