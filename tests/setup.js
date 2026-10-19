/**
 * Global test setup.
 * Provides fake IndexedDB, and the CSS.escape and matchMedia that jsdom lacks.
 */
import 'fake-indexeddb/auto';

// jsdom doesn't implement CSS.escape — polyfill it for tests
if (typeof globalThis.CSS === 'undefined') {
  globalThis.CSS = {};
}
if (typeof globalThis.CSS.escape !== 'function') {
  globalThis.CSS.escape = (str) =>
    String(str).replace(/([^\w-])/g, '\\$1');
}

// jsdom doesn't implement matchMedia; the app asks it whether the screen is narrow
if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
  window.matchMedia = (query) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} });
}
