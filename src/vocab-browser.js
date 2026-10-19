/**
 * Vocabulary Browser: a slide-in panel that shows all saved vocab
 * for the current language, with grouping by stem, filtering by
 * level and book presence, and group-level bulk marking.
 *
 * ── UX State Machine ───────────────────────────────────────────
 *
 * The panel has four main states, determined by two booleans:
 *
 *   isBookLoaded()  ×  panel.inBookOnly
 *   ───────────────────────────────────────────────────────────
 *   false × false   NO_BOOK       Book toggle disabled, "No book open".
 *                                 Shows saved words (level 1+2) from DB.
 *                                 Empty state: "No vocabulary saved yet."
 *
 *   true  × false   BOOK_DB_ONLY  Book toggle enabled but unchecked.
 *                                 Shows saved words (level 1+2) from DB.
 *                                 Same display as NO_BOOK but toggle is
 *                                 available for the user to activate.
 *
 *   true  × true    BOOK_ACTIVE   Book toggle checked. Scans the epub
 *     (panel.bookWordSet                spine and shows ALL book words with
 *      is non-null)               their DB levels (default 0 = unknown).
 *                                 All filters including "?" work.
 *
 *   true  × true    BOOK_SCANNING Transient: scan in progress.
 *     (panel.bookWordSet                Shows "Scanning…" / percentage.
 *      is null)                   Falls back to DB-only display until
 *                                 scan completes.
 *
 * ── State Lifecycle ────────────────────────────────────────────
 *
 * openPanel():
 *   ALWAYS resets:  panel.searchQuery
 *   RESETS on book change (bookId !== panel.lastBookId):
 *     panel.bookWordSet, panel.bookScanInProgress, panel.inBookOnly
 *   AUTO-ENABLES when book loaded:
 *     panel.inBookOnly = true, triggers scan if panel.bookWordSet is null.
 *     User sees book words immediately without manual checkbox toggle.
 *   PRESERVES across re-opens of same book:
 *     panel.bookWordSet (scan cache), panel.activeFilter
 *   RECEIVES from caller (main.js):
 *     bookId — passed explicitly, not queried from epub-reader.
 *     getIframeDocument — callback for accessing reader iframe DOM.
 *     checkbox disabled/enabled, status text derived from bookId.
 *
 * closePanel():    Only hides the panel. All state preserved.
 * resetBookState(): Full wipe — call on book close.
 *
 * ── Visual Symbols ─────────────────────────────────────────────
 *
 *   Symbol  Level  CSS class    Meaning (user-facing)
 *   ───────────────────────────────────────────────────
 *   ?       0      vb-unknown   Unknown — haven't learned yet
 *   ~       1      vb-partial   Learning — recognized but not solid
 *   ✓       2      vb-known     Known — confident in this word
 *
 * These symbols appear in: filter buttons, word row badges, and
 * group mark buttons. The "?" filter only produces results in
 * BOOK_ACTIVE mode (DB doesn't store level-0 words).
 *
 * ── Event Delegation (vocab-list click handler) ────────────────
 *
 * Priority order (first match wins, then returns):
 *   1. .vb-group-mark  → markGroup() — bulk level change
 *   2. .vb-group-header → toggle collapsed — expand/collapse group
 *   3. .vb-word-row     → cycleWord() — cycle single word level
 *
 * Mark buttons are nested inside headers, so they MUST be checked
 * first to prevent a click on "~" from toggling the group closed.
 *
 * ── Data Model ─────────────────────────────────────────────────
 *
 * DB-only mode: panel.displayWords = panel.dbWords (level 1+2 only from IndexedDB).
 *   Level 0 words are not stored in the DB.
 * "In this book" mode: scans the full epub spine and builds a word list
 *   from the BOOK, then looks up each word's level from the DB (default 0).
 */
import { getAllWords, exportVocab, getLemmaCache, putLemmas, getCachedDefinition, cacheDefinition } from './vocab-store.js';
import { getAllBookWords, findWordContexts, isBookLoaded } from './epub-reader.js';
import { lookupWord } from './dictionary.js';
import { stem } from './stemmer.js';
import { fetchLemmas } from './lemma-fetcher.js';
import { markPageKnown } from './highlighter.js';
import { vocabulary, LEVEL_PARTIAL, LEVEL_KNOWN } from './vocabulary.js';
import { state } from './app-state.js';
import { escapeHtml, showUndoToast, showError } from './ui-utils.js';
import { tokenize, normalizeWord } from './tokenizer.js';

const LEVEL_CLASSES = ['vb-unknown', 'vb-partial', 'vb-known'];

const panel = {
  panelEl: null,
  displayWords: [],      // the words the list shows: saved words, or every book word
  dbWords: [],           // saved words (levels 1 and 2) of the current language
  bookWordSet: null,     // every normalised word of the open book, once scanned
  bookScanInProgress: false,
  activeFilter: 'all',
  inBookOnly: false,
  lastBookId: null,
  searchQuery: '',
  iframeDocGetter: null,
  openInProgress: false,
  lemmaMap: null,              // Map<word, lemma|null> from the cache
  lemmaFetchController: null,  // AbortController for the background fetch
};

/**
 * Get the grouping key for a word: use Wiktionary lemma if cached,
 * otherwise fall back to the suffix-stripping stemmer.
 */
function getGroupKey(word) {
  const lemma = panel.lemmaMap?.get(word);
  return (lemma != null) ? lemma : stem(word, state.currentLanguage);
}
const LEVEL_SYMBOLS = ['?', '~', '\u2713'];

// ── Helpers ──────────────────────────────────────────────────────────

/**
 * Keep panel.dbWords array in sync after a word level change.
 * panel.dbWords only holds level 1+2 entries (level 0 = not stored).
 */
function adjustDbEntry(word, level) {
  const idx = panel.dbWords.findIndex(w => w.word === word);
  if (idx !== -1) {
    if (level === 0) {
      panel.dbWords.splice(idx, 1);
    } else {
      panel.dbWords[idx].level = level;
    }
  } else if (level !== 0) {
    panel.dbWords.push({ word, level });
  }
}

/**
 * Apply level changes from the Vocabulary to the panel's lists and badges.
 * A change to a word the list does not hold re-renders the saved-word list.
 */
async function onLevelsChanged({ detail: { language, entries } }) {
  if (language !== state.currentLanguage) return;
  let missing = false;
  for (const { word, level } of entries) {
    adjustDbEntry(word, level);
    const entry = panel.displayWords.find(w => w.word === word);
    if (entry) entry.level = level;
    else missing = true;
  }
  if (!isOpen()) return;
  if (missing && !panel.inBookOnly) {
    await rebuildDisplayWords();
    renderList();
    return;
  }
  for (const { word, level } of entries) updateRowBadge(word, level);
}

// ── Panel DOM ────────────────────────────────────────────────────────

/**
 * Create the panel DOM (once). Appended inside .main-area.
 */
function ensurePanel() {
  if (panel.panelEl) return panel.panelEl;

  panel.panelEl = document.createElement('div');
  panel.panelEl.id = 'vocab-panel';
  panel.panelEl.className = 'vocab-panel';
  panel.panelEl.innerHTML = `
    <div class="vocab-header">
      <strong>Vocabulary</strong>
      <button class="toolbar-btn vocab-close-btn" aria-label="Close">\u2715</button>
    </div>
    <div class="vocab-filters">
      <input type="search" class="vocab-search input-full" placeholder="Search words\u2026" />
      <div class="vocab-level-btns">
        <button class="vocab-lvl-btn active" data-filter="all" title="Show all saved words">All</button>
        <button class="vocab-lvl-btn vb-unknown" data-filter="0" title="Unknown words (book mode only)">?</button>
        <button class="vocab-lvl-btn vb-partial" data-filter="1" title="Words you are learning">~</button>
        <button class="vocab-lvl-btn vb-known" data-filter="2" title="Words you know">\u2713</button>
      </div>
      <label class="vocab-book-toggle">
        <input type="checkbox" class="vocab-book-cb" disabled />
        <span class="vocab-book-label">In this book</span>
        <span class="vocab-scan-status">No book open</span>
      </label>
    </div>
    <div class="vocab-list"></div>
    <div class="vocab-summary"></div>
    <div class="vocab-actions">
      <button class="vocab-mark-page-btn" title="Mark every word on the current page as known (K)">Mark all words on this page as known</button>
      <button class="vocab-forget-btn" data-scope="book" disabled title="Forget saved words that appear in the current book">Forget in book</button>
      <button class="vocab-forget-btn" data-scope="all" title="Forget all saved words for this language">Forget all</button>
    </div>
    <div class="vocab-io">
      <button class="vocab-export-btn" title="Export vocabulary as JSON">&#128190; Export</button>
      <button class="vocab-import-btn" title="Import vocabulary from JSON">&#128194; Import</button>
      <input type="file" class="vocab-import-input" accept=".json" hidden />
    </div>
  `;

  panel.panelEl.querySelector('.vocab-close-btn').addEventListener('click', closePanel);

  const searchInput = panel.panelEl.querySelector('.vocab-search');
  searchInput.addEventListener('input', () => {
    panel.searchQuery = normalizeWord(searchInput.value, state.currentLanguage);
    renderList();
  });

  panel.panelEl.querySelector('.vocab-level-btns').addEventListener('click', (e) => {
    const btn = e.target.closest('.vocab-lvl-btn');
    if (!btn) return;
    const f = btn.dataset.filter;
    panel.activeFilter = f === 'all' ? 'all' : parseInt(f, 10);
    panel.panelEl.querySelectorAll('.vocab-lvl-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderList();
  });

  const bookCb = panel.panelEl.querySelector('.vocab-book-cb');
  bookCb.addEventListener('change', async () => {
    panel.inBookOnly = bookCb.checked;
    if (panel.inBookOnly && !panel.bookWordSet && !panel.bookScanInProgress) {
      await scanBook();
    }
    updateForgetBookBtn();
    await rebuildDisplayWords();
    renderList();
  });

  panel.panelEl.querySelector('.vocab-list').addEventListener('click', (e) => {
    // Check mark buttons BEFORE header — they're nested inside the header,
    // so checking header first would swallow the click with an early return.
    const markBtn = e.target.closest('.vb-group-mark');
    if (markBtn) {
      const level = parseInt(markBtn.dataset.level, 10);
      const stemKey = markBtn.closest('.vb-group').dataset.stem;
      markGroup(stemKey, level);
      return;
    }

    const header = e.target.closest('.vb-group-header');
    if (header) {
      header.closest('.vb-group').classList.toggle('collapsed');
      return;
    }

    // Expand button → show word detail
    const expandBtn = e.target.closest('.vb-expand-btn');
    if (expandBtn) {
      const row = expandBtn.closest('.vb-word-row');
      if (row) toggleWordDetail(row);
      return;
    }

    // Word text or badge → cycle level
    const row = e.target.closest('.vb-word-row');
    if (row) {
      cycleWord(row.dataset.word);
    }
  });

  panel.panelEl.querySelector('.vocab-mark-page-btn').addEventListener('click', async () => {
    const iframeDoc = panel.iframeDocGetter ? panel.iframeDocGetter() : null;
    if (iframeDoc) await markPageKnown(iframeDoc);
  });

  panel.panelEl.querySelector('.vocab-actions').addEventListener('click', (e) => {
    const btn = e.target.closest('.vocab-forget-btn');
    if (!btn || btn.disabled) return;
    const scope = btn.dataset.scope;
    if (scope === 'all') forgetAllWords();
    if (scope === 'book') forgetBookWords();
  });

  // Export/Import buttons
  panel.panelEl.querySelector('.vocab-export-btn').addEventListener('click', async () => {
    try {
      const data = await exportVocab(state.currentLanguage);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `hilight-vocab-${state.currentLanguage}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export failed:', err);
      showError('Export failed. Check the console for details.');
    }
  });

  const importBtn = panel.panelEl.querySelector('.vocab-import-btn');
  const importInput = panel.panelEl.querySelector('.vocab-import-input');
  importBtn.addEventListener('click', () => importInput.click());
  importInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      await vocabulary.import(JSON.parse(text));
    } catch (err) {
      console.error('Import failed:', err);
      showError('Import failed. Make sure the file is valid JSON.');
    }
    e.target.value = '';
  });

  document.querySelector('.main-area').appendChild(panel.panelEl);
  vocabulary.addEventListener('change', onLevelsChanged);
  return panel.panelEl;
}

/**
 * Open the vocab browser panel.
 *
 * UX state on open:
 * - Search is cleared.
 * - Book toggle is enabled/disabled based on whether a book is loaded.
 * - If the book changed since last open, cached panel.bookWordSet is invalidated
 *   and panel.inBookOnly resets to false so the user starts fresh.
 * - If the same book is still open, previous in-book state is preserved
 *   so re-opening the panel feels seamless.
 * - When a book IS loaded, auto-enables "In this book" mode and scans
 *   if needed, so the user sees book words immediately without having
 *   to discover and toggle a checkbox.
 *
 * Book state is passed explicitly by the caller (main.js) via the
 * options.bookId parameter. This avoids cross-module state queries
 * that are invisible to tests and hard to debug at runtime.
 */
export async function openPanel(language, { bookId = null, getIframeDocument: getIframeDocFn = null } = {}) {
  state.currentLanguage = language;
  panel.iframeDocGetter = getIframeDocFn || null;
  ensurePanel();

  document.getElementById('toc-panel')?.classList.remove('open');

  panel.searchQuery = '';
  const searchInput = panel.panelEl.querySelector('.vocab-search');
  if (searchInput) searchInput.value = '';

  // ── Book state from caller ──
  // bookId is passed explicitly by main.js, which KNOWS the book is loaded
  // because it called loadEpub(). No cross-module state query needed.
  const bookLoaded = bookId != null;
  const bookCb = panel.panelEl.querySelector('.vocab-book-cb');
  const statusEl = panel.panelEl.querySelector('.vocab-scan-status');

  // If the book changed (or was closed), invalidate the cached scan
  if (bookId !== panel.lastBookId) {
    panel.bookWordSet = null;
    panel.bookScanInProgress = false;
    panel.inBookOnly = false;
    panel.lastBookId = bookId;
  }

  // Enable/disable mark-page button based on whether we have an iframe
  const markPageBtn = panel.panelEl.querySelector('.vocab-mark-page-btn');
  if (markPageBtn) markPageBtn.disabled = !bookLoaded;

  // Sync the checkbox and status with current book state
  if (!bookLoaded) {
    panel.inBookOnly = false;
    bookCb.checked = false;
    bookCb.disabled = true;
    statusEl.textContent = 'No book open';
  } else {
    bookCb.disabled = false;
    // Auto-enable book mode when a book is loaded — the user opened the
    // vocab panel from within a book, so "words in this book" is the
    // natural expectation. They can uncheck to see DB-only if they want.
    panel.inBookOnly = true;
    bookCb.checked = true;
    if (panel.bookWordSet) {
      statusEl.textContent = `${panel.bookWordSet.size} unique`;
    } else {
      statusEl.textContent = '';
    }
  }

  // Load saved words from DB
  try {
    panel.dbWords = await getAllWords(state.currentLanguage);
  } catch (err) {
    console.error('[vocab] getAllWords failed:', err);
    panel.dbWords = [];
  }

  // If book mode is active but we haven't scanned yet, scan now
  if (panel.inBookOnly && !panel.bookWordSet && !panel.bookScanInProgress) {
    try {
      await scanBook();
    } catch (err) {
      console.error('[vocab] scanBook failed:', err);
    }
  }

  // Update forget button AFTER scan (panel.bookWordSet is now set)
  updateForgetBookBtn();

  await rebuildDisplayWords();

  // Load cached lemmas for grouping
  try {
    panel.lemmaMap = await getLemmaCache(state.currentLanguage);
  } catch (err) {
    console.warn('[vocab] getLemmaCache failed:', err);
    panel.lemmaMap = new Map();
  }

  panel.panelEl.classList.add('open');
  renderList();

  // Background-fetch lemmas for SAVED words (level 1+2) not yet cached.
  // We don't fetch for all 10k+ book words — only words the user has
  // actually interacted with. This keeps the fetch count manageable
  // (typically 10-200 words instead of thousands).
  cancelLemmaFetch();
  const savedWords = panel.dbWords.map(w => w.word);
  // Re-fetch words that are uncached OR previously failed (null value)
  const uncached = savedWords.filter(w => {
    const v = panel.lemmaMap.get(w);
    return v === undefined || v === null;
  });

  if (uncached.length > 0 && typeof navigator !== 'undefined' && navigator.onLine) {
    const controller = new AbortController();
    panel.lemmaFetchController = controller;

    fetchLemmas(state.currentLanguage, uncached, { signal: controller.signal })
      .then(async (newLemmas) => {
        if (controller.signal.aborted) return;
        // Persist to cache
        const entries = [];
        for (const [word, lemma] of newLemmas) {
          entries.push({ language: state.currentLanguage, word, lemma });
          panel.lemmaMap.set(word, lemma);
        }
        if (entries.length > 0) {
          await putLemmas(entries).catch(() => {}); // best-effort persist
          renderList(); // re-render with improved grouping
        }
      })
      .catch(() => {}); // silently ignore network failures
  }
}

/**
 * Build the panel.displayWords array based on current mode.
 *
 * DB-only mode (panel.inBookOnly=false): panel.displayWords = panel.dbWords (level 1 + 2 only).
 * In-book mode with successful scan: panel.displayWords = every word in the book, with DB levels.
 * In-book mode with failed/empty scan: panel.displayWords = [] (empty — NOT cross-book panel.dbWords).
 */
async function rebuildDisplayWords() {
  if (panel.inBookOnly && panel.bookWordSet && panel.bookWordSet.size > 0) {
    // Build a level map from DB words for fast lookup
    const levelMap = new Map();
    for (const w of panel.dbWords) levelMap.set(w.word, w.level);

    // Show every book word with its DB level (default 0 = unknown)
    panel.displayWords = [];
    for (const word of panel.bookWordSet) {
      panel.displayWords.push({ word, level: levelMap.get(word) || 0 });
    }
  } else if (panel.inBookOnly) {
    // Scan failed or returned empty — show NOTHING rather than cross-book words.
    // The empty state message in renderList() tells the user to uncheck "In this book".
    panel.displayWords = [];
  } else {
    // DB-only mode (checkbox unchecked) — show all saved words for this language
    panel.displayWords = [...panel.dbWords];
  }
}

export function closePanel() {
  cancelLemmaFetch();
  if (panel.panelEl) panel.panelEl.classList.remove('open');
}

function cancelLemmaFetch() {
  if (panel.lemmaFetchController) {
    panel.lemmaFetchController.abort();
    panel.lemmaFetchController = null;
  }
}

export function isOpen() {
  return panel.panelEl?.classList.contains('open') ?? false;
}

export async function togglePanel(language, options) {
  if (isOpen()) {
    closePanel();
  } else {
    if (panel.openInProgress) return;
    panel.openInProgress = true;
    try {
      await openPanel(language, options);
    } finally {
      panel.openInProgress = false;
    }
  }
}

/**
 * Scan the full book spine for all words. Shows progress in the panel.
 */
async function scanBook() {
  panel.bookScanInProgress = true;
  const statusEl = panel.panelEl.querySelector('.vocab-scan-status');
  statusEl.textContent = 'Scanning\u2026';

  const result = await getAllBookWords((frac) => {
    statusEl.textContent = `${Math.round(frac * 100)}%`;
  });

  panel.bookScanInProgress = false;

  if (result && result.size > 0) {
    panel.bookWordSet = result;
    statusEl.textContent = `${panel.bookWordSet.size} unique`;
  } else {
    // Scan failed or found no words — keep panel.bookWordSet null so
    // rebuildDisplayWords falls back to DB words instead of showing empty.
    panel.bookWordSet = null;
    statusEl.textContent = result === null ? '' : 'Scan found no words';
    console.warn('[vocab] scan returned', result === null ? 'null' : `empty (${result.size})`, '— falling back to saved words');
  }
}

/** The display words that pass the level filter and the search. */
function visibleWords() {
  return panel.displayWords.filter(w =>
    (panel.activeFilter === 'all' || w.level === panel.activeFilter) &&
    (!panel.searchQuery || w.word.includes(panel.searchQuery)));
}

/**
 * Build grouped data and render the list.
 */
function renderList() {
  const listEl = panel.panelEl.querySelector('.vocab-list');
  const summaryEl = panel.panelEl.querySelector('.vocab-summary');

  const filtered = visibleWords();

  // 3. Empty state
  if (filtered.length === 0) {
    let msg;
    if (panel.inBookOnly && (!panel.bookWordSet || panel.bookWordSet.size === 0)) {
      msg = 'Book scan could not complete.<br>Uncheck \u201CIn this book\u201D to see all saved words.';
    } else if (panel.displayWords.length === 0) {
      msg = 'No vocabulary saved yet.<br>Tap words while reading to build your list.';
    } else if (panel.activeFilter === 0 && !(panel.bookWordSet && panel.bookWordSet.size > 0)) {
      msg = 'Unknown words are only visible when the<br>book scan completes successfully.';
    } else if (panel.searchQuery) {
      msg = `No words matching \u201C${escapeHtml(panel.searchQuery)}\u201D in the current filter.`;
    } else {
      msg = 'No words match the current filters.';
    }
    listEl.innerHTML = `<div class="vb-empty">${msg}</div>`;
    summaryEl.textContent = '';
    return;
  }

  // 4. Group by stem
  const groups = new Map();
  for (const w of filtered) {
    const s = getGroupKey(w.word);
    if (!groups.has(s)) groups.set(s, []);
    groups.get(s).push(w);
  }

  // 5. Sort: multi-word groups first (by size desc), then alphabetical
  const sorted = [...groups.entries()].sort((a, b) => {
    if (b[1].length !== a[1].length) return b[1].length - a[1].length;
    return a[0].localeCompare(b[0]);
  });

  // 6. Render
  const totalWords = sorted.reduce((sum, [, ws]) => sum + ws.length, 0);
  const multiGroups = sorted.filter(([, ws]) => ws.length > 1).length;

  let html = '';
  for (const [stemKey, words] of sorted) {
    words.sort((a, b) => a.word.localeCompare(b.word));
    const isSingle = words.length === 1;

    // Check if this group is lemma-verified or stemmer-fallback
    // Verified = at least one word has a non-null lemma in the cache
    const isLemmaVerified = words.some(w => {
      const l = panel.lemmaMap?.get(w.word);
      return l != null; // string = verified, null/undefined = not
    });

    if (isSingle) {
      const w = words[0];
      const verifiedClass = isLemmaVerified ? '' : ' vb-unverified';
      html += `<div class="vb-word-row vb-flat-row${verifiedClass}" data-word="${escapeHtml(w.word)}">
        <button class="vb-expand-btn" title="Show details">&#9656;</button>
        <span class="vb-word-text">${escapeHtml(w.word)}</span>
        <span class="vb-badge ${LEVEL_CLASSES[w.level]}">${LEVEL_SYMBOLS[w.level]}</span>
      </div>`;
    } else {
      const verifiedClass = isLemmaVerified ? '' : ' vb-unverified';
      html += `<div class="vb-group${verifiedClass}" data-stem="${escapeHtml(stemKey)}">
        <div class="vb-group-header">
          <span class="vb-group-chevron"></span>
          <span class="vb-group-stem">${escapeHtml(stemKey)}</span>
          <span class="vb-group-count">${words.length}</span>
          <span class="vb-group-actions">
            <button class="vb-group-mark vb-partial" data-level="${LEVEL_PARTIAL}" title="Mark group as learning">~</button>
            <button class="vb-group-mark vb-known" data-level="${LEVEL_KNOWN}" title="Mark group as known">\u2713</button>
          </span>
        </div>
        <div class="vb-group-body">`;
      for (const w of words) {
        html += `<div class="vb-word-row" data-word="${escapeHtml(w.word)}">
          <button class="vb-expand-btn" title="Show details">&#9656;</button>
          <span class="vb-word-text">${escapeHtml(w.word)}</span>
          <span class="vb-badge ${LEVEL_CLASSES[w.level]}">${LEVEL_SYMBOLS[w.level]}</span>
        </div>`;
      }
      html += `</div></div>`;
    }
  }

  listEl.innerHTML = html;
  summaryEl.textContent = `${totalWords} word${totalWords !== 1 ? 's' : ''}${multiGroups > 0 ? ` \u00b7 ${multiGroups} group${multiGroups !== 1 ? 's' : ''}` : ''}`;
}

/**
 * Cycle a single word's level (same as tapping in-reader).
 */
async function cycleWord(word) {
  const entry = panel.displayWords.find(w => w.word === word);
  if (!entry) return;
  await vocabulary.set(state.currentLanguage, word, (entry.level + 1) % 3);
}

// ── Expandable Word Detail ────────────────────────────────────────────

let activeDetailController = null; // AbortController for sentence fetch

async function toggleWordDetail(row) {
  const word = row.dataset.word;
  const existingDetail = row.nextElementSibling;

  // Collapse if already expanded
  if (existingDetail?.classList.contains('vb-word-detail')) {
    if (activeDetailController) { activeDetailController.abort(); activeDetailController = null; }
    existingDetail.remove();
    row.querySelector('.vb-expand-btn').textContent = '\u25B8'; // ▸
    return;
  }

  // Cancel any previous detail fetch
  if (activeDetailController) { activeDetailController.abort(); activeDetailController = null; }

  // Collapse any other open detail
  panel.panelEl.querySelectorAll('.vb-word-detail').forEach(el => {
    el.previousElementSibling?.querySelector('.vb-expand-btn')?.replaceChildren(document.createTextNode('\u25B8'));
    el.remove();
  });

  // Create detail element
  row.querySelector('.vb-expand-btn').textContent = '\u25BE'; // ▾
  const detail = document.createElement('div');
  detail.className = 'vb-word-detail';
  detail.innerHTML = '<div class="vb-detail-loading">Loading...</div>';
  row.after(detail);

  let html = '';

  // Fetch the definition again on expand, so the detail view is current
  let defResult = null;
  try {
    defResult = await lookupWord(state.currentLanguage, word);
    if (defResult && !defResult.error) {
      await cacheDefinition(state.currentLanguage, word, defResult).catch(() => {});
    }
  } catch { defResult = await getCachedDefinition(state.currentLanguage, word); }

  // 2b. Always resolve lemma on expand — user clicked explicitly, so
  // re-fetch even if cached (the cache may have stale wrong-language data).
  let needsRegroup = false;
  if (!panel.lemmaMap) panel.lemmaMap = new Map();
  try {
    const lemmaResult = await fetchLemmas(state.currentLanguage, [word]);
    const resolvedLemma = lemmaResult.get(word);
    if (resolvedLemma != null) {
      const previousLemma = panel.lemmaMap.get(word);
      panel.lemmaMap.set(word, resolvedLemma);
      await putLemmas([{ language: state.currentLanguage, word, lemma: resolvedLemma }]).catch(() => {});
      if (resolvedLemma !== previousLemma) needsRegroup = true;
    }
  } catch { /* network error — leave as is */ }

  if (defResult && !defResult.error) {
    // Show lemma relation
    const resolvedLemma = panel.lemmaMap?.get(word);
    if (resolvedLemma && resolvedLemma !== word) {
      const formOf = defResult.definitions?.[0]?.definition || '';
      html += `<div class="vb-detail-lemma">${escapeHtml(formOf)}</div>`;
    }
    // Show stem definitions (more useful than inflected form's definition)
    const defs = defResult.lemmaDefinitions || defResult.definitions || [];
    if (defs.length > 0) {
      const defWord = defResult.lemma || defResult.word || word;
      html += `<div class="vb-detail-defs">`;
      html += `<span class="vb-detail-headword">${escapeHtml(defWord)}</span>`;
      for (const d of defs.slice(0, 3)) {
        html += `<div class="vb-detail-def">`;
        if (d.partOfSpeech) html += `<em>${escapeHtml(d.partOfSpeech)}</em> `;
        html += escapeHtml(d.definition);
        html += `</div>`;
      }
      html += `</div>`;
    }
  } else {
    html += `<div class="vb-detail-empty">No definition available</div>`;
  }

  // 3. Fetch sentence contexts from book (if open)
  if (isBookLoaded()) {
    html += `<div class="vb-detail-sentences"><span class="vb-detail-loading">Searching book...</span></div>`;
    detail.innerHTML = html;

    activeDetailController = new AbortController();
    const controller = activeDetailController;
    try {
      const contexts = await findWordContexts(word, 5, { signal: controller.signal });
      if (controller.signal.aborted) return;
      const sentEl = detail.querySelector('.vb-detail-sentences');
      if (sentEl) {
        if (contexts.length > 0) {
          sentEl.innerHTML = contexts.map(c =>
            `<div class="vb-sentence">\u201C${sentenceHtml(c.text, word)}\u201D</div>`
          ).join('');
        } else {
          sentEl.innerHTML = '<div class="vb-detail-empty">No examples found in this book</div>';
        }
      }
    } catch { /* aborted or failed — leave as is */ }
    activeDetailController = null;
  } else {
    detail.innerHTML = html || '<div class="vb-detail-empty">No definition available</div>';
  }

  if (!detail.querySelector('.vb-detail-sentences')) {
    detail.innerHTML = html || '<div class="vb-detail-empty">No definition available</div>';
  }

  // Add re-fetch button for manual cache reset
  const refetchBtn = document.createElement('button');
  refetchBtn.className = 'vb-refetch-btn';
  refetchBtn.textContent = '\u21BB Re-fetch';
  refetchBtn.title = 'Clear cached data and re-fetch from Wiktionary';
  refetchBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    // Clear caches for this word
    panel.lemmaMap?.delete(word);
    await putLemmas([{ language: state.currentLanguage, word, lemma: null }]).catch(() => {});
    // Re-expand (will re-fetch)
    detail.remove();
    row.querySelector('.vb-expand-btn').textContent = '\u25B8';
    await toggleWordDetail(row);
  });
  detail.appendChild(refetchBtn);

  // If the lemma resolved to a different group, re-render the list
  // so the word moves to its correct location.
  if (needsRegroup) {
    setTimeout(() => renderList(), 100);
  }
}

/** The sentence as HTML, with each occurrence of the word in bold. */
function sentenceHtml(sentence, word) {
  const locale = state.currentLanguage;
  return tokenize(sentence, locale)
    .map(seg => (seg.isWord && normalizeWord(seg.text, locale) === word
      ? `<strong>${escapeHtml(seg.text)}</strong>`
      : escapeHtml(seg.text)))
    .join('');
}

/**
 * Set every word shown in a group to a level, with undo. Words of the group
 * that the current filter or search hides are left alone.
 */
async function markGroup(stemKey, targetLevel) {
  const changed = visibleWords().filter(w => getGroupKey(w.word) === stemKey && w.level !== targetLevel);
  if (changed.length === 0) return;
  const previous = changed.map(w => ({ word: w.word, level: w.level }));
  await vocabulary.setMany(state.currentLanguage, changed.map(w => ({ word: w.word, level: targetLevel })));
  const language = state.currentLanguage;
  showUndoToast(`Marked ${previous.length} words`, () => vocabulary.setMany(language, previous));
}

function updateRowBadge(word, level) {
  const row = panel.panelEl.querySelector(`.vb-word-row[data-word="${CSS.escape(word)}"]`);
  if (!row) return;
  const badge = row.querySelector('.vb-badge');
  badge.className = `vb-badge ${LEVEL_CLASSES[level]}`;
  badge.textContent = LEVEL_SYMBOLS[level];
}

function updateForgetBookBtn() {
  const btn = panel.panelEl?.querySelector('.vocab-forget-btn[data-scope="book"]');
  if (btn) btn.disabled = !(panel.inBookOnly && panel.bookWordSet && panel.bookWordSet.size > 0);
}

// ── Forget operations ────────────────────────────────────────────────

/** Forget every saved word of the current language, with undo. */
async function forgetAllWords() {
  const deleted = await vocabulary.forgetAll(state.currentLanguage);
  if (deleted.length === 0) return;
  await rebuildDisplayWords();
  renderList();
  showUndoToast(`Forgot ${deleted.length} words`, () => vocabulary.import(deleted));
}

/** Forget the saved words that appear in the current book, with undo. */
async function forgetBookWords() {
  if (!panel.bookWordSet) return;
  const deleted = await vocabulary.forget(state.currentLanguage, [...panel.bookWordSet]);
  if (deleted.length === 0) return;
  await rebuildDisplayWords();
  renderList();
  showUndoToast(`Forgot ${deleted.length} words in book`, () => vocabulary.import(deleted));
}

/**
 * Reset book-related state. Call when the current book is closed
 * so the next openPanel starts with a clean slate.
 */
export function resetBookState() {
  panel.bookWordSet = null;
  panel.bookScanInProgress = false;
  panel.lastBookId = null;
  panel.inBookOnly = false;
}

// ── Utilities ────────────────────────────────────────────────────────
