/**
 * State of the open book and its reader, and the settings every module
 * reads (book language, font size). The review session, the vocabulary
 * panel and the reference pane keep their own state.
 */
export const state = {
  currentLanguage: localStorage.getItem('hilight-lang') || 'en',

  // Reading preferences
  fontSize: parseInt(typeof localStorage !== 'undefined' ? localStorage.getItem('hilight-font-size') || '16' : '16', 10),

  // Book lifecycle
  currentBook: null,
  currentRendition: null,
  currentOnStatsUpdate: null,

  // Language switch guard — epub-reader.js
  languageVersion: 0,

  // Navigation — epub-reader.js skips empty sections in the last direction
  lastNavDirection: 'forward',
  emptySkipCount: 0,

  // Book scan cache — epub-reader.js
  cachedBookWords: null,
  cachedBookId: null,
  cachedBookLang: null,

  // Managed lifecycle — epub-adapter.js
  eventScope: null,      // managed event listener scope for rendition
  scrollCleanup: null,   // disposer for scroll listener

  // Popup — highlighter.js
  popupActive: false,
};

/** Reset all state to initial values (for tests). */
export function resetState() {
  state.currentLanguage = 'en';
  state.currentBook = null;
  state.currentRendition = null;
  state.currentOnStatsUpdate = null;
  state.languageVersion = 0;
  state.lastNavDirection = 'forward';
  state.emptySkipCount = 0;
  state.eventScope = null;
  state.scrollCleanup = null;
  state.cachedBookWords = null;
  state.cachedBookId = null;
  state.cachedBookLang = null;
  state.popupActive = false;
  state.fontSize = 16;
}

// Expose for dev tools debugging
if (typeof window !== 'undefined' && import.meta.env?.DEV) {
  window.__hilightState = state;
}
