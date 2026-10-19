/**
 * The words on the page: wrapping every word in a span coloured by its
 * level, painting level changes, the word-level commands (cycle, grade,
 * mark the page), and the definition popup. The gestures that call these
 * live in epub-reader.js.
 */
import { tokenize, normalizeWord } from './tokenizer.js';
import { getLevels } from './vocab-store.js';
import { lookupWord, hasDictionary } from './dictionary.js';
import { vocabulary, LEVEL_KNOWN } from './vocabulary.js';
import { state } from './app-state.js';
import { escapeHtml, showUndoToast } from './ui-utils.js';

const LEVEL_CLASSES = ['hl-unknown', 'hl-learning', 'hl-known'];

/** Repaint the page returned by getDocument whenever a level changes. */
export function followLevelChanges(getDocument) {
  vocabulary.addEventListener('change', ({ detail }) => {
    const doc = getDocument();
    if (doc) paintWords(doc, detail.language, detail.entries);
  });
}

function paintWords(doc, language, entries) {
  const levels = new Map(entries.map(e => [e.word, e.level]));
  for (const el of doc.querySelectorAll(`.hl-word[data-language="${CSS.escape(language)}"]`)) {
    const level = levels.get(el.dataset.word);
    if (level === undefined) continue;
    el.dataset.level = level;
    el.classList.remove(...LEVEL_CLASSES);
    el.classList.add(LEVEL_CLASSES[level]);
  }
}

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
 * Mark every word in the document that is not known as known.
 * Returns the previous levels for undo: [{language, word, level}, ...]
 */
export async function markAllKnown(doc) {
  const previous = new Map();
  for (const span of doc.querySelectorAll('.hl-word:not(.hl-known)')) {
    const key = `${span.dataset.language}:${span.dataset.word}`;
    if (!previous.has(key)) {
      previous.set(key, { language: span.dataset.language, word: span.dataset.word, level: parseInt(span.dataset.level, 10) });
    }
  }
  const previousState = [...previous.values()];
  for (const [language, rows] of groupByLanguage(previousState)) {
    await vocabulary.setMany(language, rows.map(r => ({ word: r.word, level: LEVEL_KNOWN })));
  }
  return previousState;
}

/** Put back the levels that markAllKnown returned. */
export async function restoreWordLevels(previousState) {
  for (const [language, rows] of groupByLanguage(previousState)) {
    await vocabulary.setMany(language, rows.map(r => ({ word: r.word, level: r.level })));
  }
}

function groupByLanguage(rows) {
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row.language)) groups.set(row.language, []);
    groups.get(row.language).push(row);
  }
  return groups;
}

/** Mark every word of the chapter in the document as known, with an undo toast. */
export async function markPageKnown(doc) {
  const previous = await markAllKnown(doc);
  if (previous.length === 0) return;
  showUndoToast(`Marked ${previous.length} words as known`, () => restoreWordLevels(previous));
}

/** Cycle a word's level: unknown, learning, known, unknown. */
export async function handleWordTap(span) {
  await setWordLevel(span, (parseInt(span.dataset.level, 10) + 1) % 3);
}

/** Set a word's level; the change event repaints every view of it. */
export async function setWordLevel(span, level) {
  await vocabulary.set(span.dataset.language, span.dataset.word, level);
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
const DISMISS_EVENTS = ['mousedown', 'mouseup', 'touchstart', 'touchend', 'click'];

async function showDefinition(anchor, language, word) {
  const doc = anchor.ownerDocument;
  doc.querySelectorAll('.hl-popup').forEach(el => el.remove());

  const popup = doc.createElement('div');
  popup.className = 'hl-popup';
  popup.innerHTML = `${CLOSE_BUTTON}<div class="hl-popup-loading">Looking up...</div>`;
  state.popupActive = true;
  doc.body.appendChild(popup);
  positionPopup(popup, anchor, doc);

  // The press that opened the popup may end after the popup appears; the
  // click it makes then arrives within the guard window and must not close
  // it. The popup stays active until the end of the event that closes it,
  // so a word tap in that event is ignored.
  let guardFrom = Date.now();
  let pressedSinceShown = false;
  const closePopup = () => {
    popup.remove();
    for (const type of DISMISS_EVENTS) doc.removeEventListener(type, onEvent, true);
    setTimeout(() => { state.popupActive = false; }, 0);
  };
  const onEvent = (e) => {
    if (e.type === 'mouseup' || e.type === 'touchend') {
      if (!pressedSinceShown) guardFrom = Date.now();
      return;
    }
    pressedSinceShown ||= e.type === 'mousedown' || e.type === 'touchstart';
    if (e.type === 'mousedown') return;
    if (e.target.closest?.('.hl-popup-close')) { closePopup(); return; }
    if (Date.now() - guardFrom < DISMISS_GUARD_MS) return;
    if (popup.contains(e.target)) return;
    closePopup();
  };
  for (const type of DISMISS_EVENTS) doc.addEventListener(type, onEvent, true);

  const result = await lookupWord(language, word);
  if (!popup.isConnected) return;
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
  if (result.lemma && result.lemmaDefinitions?.length > 0) {
    html += `<div class="hl-popup-related">${entryHtml(result.lemma, '', result.lemmaDefinitions)}</div>`;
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

