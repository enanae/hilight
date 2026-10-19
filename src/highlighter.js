/**
 * Highlighter: processes text content inside a container element,
 * wrapping each word in a clickable span with vocab-level styling.
 *
 * This module is PURELY about DOM manipulation — no event handlers.
 * Event handling is done in epub-reader.js via epubjs's rendition events.
 */
import { tokenize, normalizeWord } from './tokenizer.js';
import { setLevel, getLevels, cacheDefinition } from './vocab-store.js';
import { lookupWord, hasDictionary } from './dictionary.js';
import { state } from './app-state.js';
import { escapeHtml } from './ui-utils.js';

export const LEVEL_PARTIAL = 1;
export const LEVEL_KNOWN = 2;

const LEVEL_CLASSES = ['hl-unknown', 'hl-partial', 'hl-known'];

/** Getter for popup state — called by epub-reader and main to suppress interactions. */
export function isPopupActive() {
  return state.popupActive;
}

/** Reset popup state. Call when iframe content is replaced (chapter nav). */
export function resetPopupState() {
  state.popupActive = false;
}

/** Dismiss any visible definition popup. Returns true if a popup was closed. */
export function dismissPopup(iframeDoc) {
  if (!state.popupActive) return false;
  const doc = iframeDoc || document;
  const popup = doc.querySelector('.hl-popup');
  if (popup) popup.remove();
  state.popupActive = false;
  return true;
}

/**
 * Highlight all words in a container element.
 * Walks the DOM, finds text nodes, replaces them with word spans.
 */
export async function highlightContainer(container, language, { onStatsUpdate } = {}) {
  const locale = language;
  const doc = container.ownerDocument;

  // Collect all text nodes
  const textNodes = [];
  const walker = doc.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    if (walker.currentNode.textContent.trim()) {
      textNodes.push(walker.currentNode);
    }
  }

  // Gather all unique words for a bulk lookup
  const allWords = new Set();
  const nodeSegments = [];
  for (const node of textNodes) {
    const segs = tokenize(node.textContent, locale);
    nodeSegments.push(segs);
    for (const seg of segs) {
      if (seg.isWord) allWords.add(normalizeWord(seg.text, locale));
    }
  }

  // Bulk fetch levels
  const levels = await getLevels(language, [...allWords]);

  // Replace each text node with spans
  for (let i = 0; i < textNodes.length; i++) {
    const node = textNodes[i];
    const segs = nodeSegments[i];
    const frag = doc.createDocumentFragment();

    for (const seg of segs) {
      if (!seg.isWord) {
        frag.appendChild(doc.createTextNode(seg.text));
        continue;
      }

      const norm = normalizeWord(seg.text, locale);
      const level = levels.get(norm) || 0;
      const span = doc.createElement('span');
      span.textContent = seg.text;
      span.className = `hl-word ${LEVEL_CLASSES[level]}`;
      span.dataset.word = norm;
      span.dataset.level = level;
      span.dataset.language = language;

      frag.appendChild(span);
    }

    // Guard: if a concurrent setLanguage() already replaced this text node,
    // it will have been removed from the DOM (parentNode === null). Skip it.
    if (!node.parentNode) continue;
    node.parentNode.replaceChild(frag, node);
  }

  if (onStatsUpdate) onStatsUpdate();
}

/**
 * Mark all unknown/partial words on the page as known (level 2).
 * Used by the "Mark page as known" toolbar button.
 * Returns previous state for undo: [{language, word, level}, ...]
 */
export async function markAllKnown(doc) {
  const spans = doc.querySelectorAll('.hl-word:not(.hl-known)');
  const updates = [];
  const seen = new Set();
  const previousState = [];
  for (const span of spans) {
    const word = span.dataset.word;
    const language = span.dataset.language;
    const prevLevel = parseInt(span.dataset.level, 10);
    const key = `${language}:${word}`;
    if (!seen.has(key)) {
      seen.add(key);
      previousState.push({ language, word, level: prevLevel });
      updates.push(setLevel(language, word, LEVEL_KNOWN));
    }
    span.dataset.level = LEVEL_KNOWN;
    span.className = `hl-word ${LEVEL_CLASSES[LEVEL_KNOWN]}`;
  }
  await Promise.all(updates);
  return previousState;
}

/**
 * Restore word levels from a previous state snapshot.
 * Used by undo after markAllKnown.
 */
export async function restoreWordLevels(doc, previousState) {
  const updates = [];
  for (const { language, word, level } of previousState) {
    updates.push(setLevel(language, word, level));
    doc.querySelectorAll(`.hl-word[data-word="${CSS.escape(word)}"][data-language="${CSS.escape(language)}"]`)
      .forEach(el => {
        el.dataset.level = level;
        el.className = `hl-word ${LEVEL_CLASSES[level]}`;
      });
  }
  await Promise.all(updates);
}

/**
 * Handle a short tap on a word span — just cycle the knowledge state.
 * Called from epub-reader.js via rendition events.
 */
export async function handleWordTap(span, onStatsUpdate) {
  const level = (parseInt(span.dataset.level, 10) + 1) % 3;
  await setWordLevel(span, level, onStatsUpdate);
}

/**
 * Set a specific knowledge level on a word span.
 * Updates the DB and ALL matching spans in the document.
 * Used by review mode (direct grading) and handleWordTap (cycling).
 */
export async function setWordLevel(span, level, onStatsUpdate) {
  const doc = span.ownerDocument;
  const word = span.dataset.word;
  const language = span.dataset.language;

  await setLevel(language, word, level);

  // Update ALL spans for this word in the document
  doc.querySelectorAll(`.hl-word[data-word="${CSS.escape(word)}"][data-language="${CSS.escape(language)}"]`)
    .forEach(el => {
      el.dataset.level = level;
      el.className = `hl-word ${LEVEL_CLASSES[level]}`;
    });

  if (onStatsUpdate) onStatsUpdate();
}

/**
 * Handle a long press on a word span — show the dictionary definition.
 * Called from epub-reader.js via rendition events.
 */
export function showWordDefinition(span) {
  const word = span.dataset.word;
  const language = span.dataset.language;
  if (hasDictionary(language)) {
    showDefinition(span, language, word);
  }
}

const CLOSE_BUTTON = '<button class="hl-popup-close" aria-label="Close">\u2715</button>';
const DISMISS_GUARD_MS = 400;

async function showDefinition(anchor, language, word) {
  const doc = anchor.ownerDocument;
  doc.querySelectorAll('.hl-popup').forEach(el => el.remove());

  const popup = doc.createElement('div');
  popup.className = 'hl-popup';
  popup.innerHTML = `${CLOSE_BUTTON}<div class="hl-popup-loading">Looking up...</div>`;
  state.popupActive = true;
  doc.body.appendChild(popup);
  positionPopup(popup, anchor, doc);

  // The synthetic click of the gesture that opened the popup arrives within
  // the guard window and must not close it. The popup stays active until the
  // end of the event that closes it, so a word tap in that event is ignored.
  const shownAt = Date.now();
  const closePopup = () => {
    popup.remove();
    doc.removeEventListener('click', dismiss, true);
    doc.removeEventListener('touchstart', dismiss, true);
    setTimeout(() => { state.popupActive = false; }, 0);
  };
  const dismiss = (e) => {
    if (e.target.closest?.('.hl-popup-close')) { closePopup(); return; }
    if (Date.now() - shownAt < DISMISS_GUARD_MS) return;
    if (popup.contains(e.target)) return;
    closePopup();
  };
  doc.addEventListener('click', dismiss, true);
  doc.addEventListener('touchstart', dismiss, true);

  const result = await lookupWord(language, word);
  if (!popup.isConnected) return;

  if (result && !result.error && result.definitions?.length > 0) {
    cacheDefinition(language, word, result).catch(() => {});
  }
  popup.innerHTML = CLOSE_BUTTON + definitionHtml(result, word);
  positionPopup(popup, anchor, doc);
}

function definitionHtml(result, word) {
  if (!result || result.error || !result.definitions?.length) {
    return result?.error === 'offline'
      ? '<div class="hl-popup-empty">Could not connect. Check your internet connection.</div>'
      : `<div class="hl-popup-empty">No definition found for "<strong>${escapeHtml(word)}</strong>"</div>`;
  }
  let html = entryHtml(result.word, result.phonetic, result.definitions);
  if (result.stemWord && result.stemDefinitions?.length > 0) {
    html += `<div class="hl-popup-related">${entryHtml(result.stemWord, '', result.stemDefinitions)}</div>`;
  }
  return html;
}

function entryHtml(headword, phonetic, definitions) {
  let html = `<div class="hl-popup-word">${escapeHtml(headword)}`;
  if (phonetic) html += ` <span class="hl-popup-phonetic">${escapeHtml(phonetic)}</span>`;
  html += '</div><ul class="hl-popup-defs">';
  for (const d of definitions) {
    html += '<li>';
    if (d.partOfSpeech) html += `<em>${escapeHtml(d.partOfSpeech)}</em> `;
    html += `${escapeHtml(d.definition)}</li>`;
  }
  return `${html}</ul>`;
}

function positionPopup(popup, anchor, doc) {
  const win = doc.defaultView;
  const rect = anchor.getBoundingClientRect();
  popup.style.position = 'fixed';
  popup.style.left = `${rect.left}px`;
  popup.style.top = `${rect.bottom + 4}px`;

  requestAnimationFrame(() => {
    const pr = popup.getBoundingClientRect();
    if (pr.right > win.innerWidth - 10) {
      popup.style.left = `${Math.max(10, win.innerWidth - pr.width - 10)}px`;
    }
    if (pr.left < 10) {
      popup.style.left = '10px';
    }
    if (pr.bottom > win.innerHeight - 10) {
      const aboveTop = rect.top - pr.height - 4;
      // Clamp so popup doesn't go above the iframe viewport (hidden under header)
      popup.style.top = aboveTop < 4 ? '4px' : `${aboveTop}px`;
    }
  });
}

