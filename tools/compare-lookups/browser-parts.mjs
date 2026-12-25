/**
 * The parts of a browser that looking a word up needs, for node: a DOM parser for Wiktionary's pages, and storage for
 * definitions looked up before. Loaded before the app's code (`node --import`), which reads them as it starts.
 */
import 'fake-indexeddb/auto';
import { JSDOM } from 'jsdom';

const { window } = new JSDOM('<!doctype html>', { url: 'http://localhost/' });

for (const name of ['document', 'DOMParser', 'Node', 'NodeFilter', 'Element', 'HTMLElement', 'Text', 'localStorage']) {
  Object.defineProperty(globalThis, name, { value: window[name], configurable: true, writable: true });
}
globalThis.window = window;
globalThis.location = window.location;
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true, language: 'en', languages: ['en'], userAgent: 'compare-lookups' }, configurable: true });

// Work done in slices gives the browser a turn once some milliseconds have passed (src/reader/slices.ts), so on a busy
// computer it took other turns than on a quiet one, and a few look-ups made another request. A clock that stands still
// makes every run take the same turns.
performance.now = () => 0;
