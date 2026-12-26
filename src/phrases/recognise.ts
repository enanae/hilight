/**
 * What the reader needs to draw saved phrases as chunks (chunks.ts): each
 * language's patterns, made from the saved phrases and the dictionary forms
 * known now, and a word when they change. They change when a phrase is
 * saved, changed or removed, and when a dictionary form arrives that could
 * make a new occurrence (a word of a saved phrase, or a word whose form is one
 * a saved phrase has). Several such arrivals close together are announced
 * once.
 */
import { signal } from '@preact/signals';
import { chunkPatterns, type ChunkPatterns } from './chunks';
import { loadPatterns } from './grammar-patterns';
import type { FormStore } from './forms';
import type { PhraseStore } from './store';
import type { SavedPhrase } from './db';

export interface ChunkSource {
  /** The language's patterns, or null when it has no saved phrases (or they are still being read: listeners hear when they are). */
  patterns(language: string): ChunkPatterns | null;
  /**
   * Hear when a language's patterns changed: the shown section is matched again. `words`, when given: only blocks
   * holding one of these words can match differently (their dictionary forms arrived). Returns a function that stops
   * listening.
   */
  subscribe(listener: (language: string, words?: readonly string[]) => void): () => void;
}

/**
 * Changes after a chunk source announced a change, once its listeners have run
 * (the reader draws the shown section's chunks and partial matches again in
 * the same turn): read it to re-render what depends on what is drawn.
 */
export const chunksDrawn = signal(0);

/** How long arriving dictionary forms are gathered before the page is matched again. */
export const FORMS_SETTLE_MS = 150;

export function createChunkSource(store: PhraseStore, forms: FormStore, settleMs = FORMS_SETTLE_MS): ChunkSource {
  /** Per language: its patterns (null: none), once its phrases and forms are read. */
  const cache = new Map<string, ChunkPatterns | null>();
  const ready = new Set<string>();
  const loading = new Set<string>();
  const listeners = new Set<(language: string, words?: readonly string[]) => void>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  /** Per language, the words whose forms arrived since the last announcement; 'all' when every phrase may match differently. */
  const arrived = new Map<string, Set<string> | 'all'>();
  /** Per language, what the patterns are made of when last announced: a phrase given its definition changes none of it. */
  const madeOf = new Map<string, string>();

  const announce = (language: string, words?: readonly string[]) => {
    cache.delete(language);
    for (const listener of [...listeners]) listener(language, words);
    queueMicrotask(() => chunksDrawn.value++);
  };

  store.subscribe(({ language }) => {
    if (!ready.has(language)) return;
    // A phrase filled in with its definition or translation (fill-in.ts) matches as before: the whole section was
    // matched again for each one, under the reader's presses of Next word (22 Dec 2026).
    const now = patternsKey(store.list(language));
    if (madeOf.get(language) === now) return;
    madeOf.set(language, now);
    announce(language);
  });

  forms.subscribe((language, words, all) => {
    const patterns = cache.get(language);
    if (!ready.has(language) || !patterns) return;
    // A table of forms came or went: every saved phrase may match differently.
    const matters = all === true || words.some((word) => patterns.words.has(word) || patterns.formsForPatterns(word, word).some((form) => patterns.forms.has(form)));
    if (!matters) return;
    // Only the blocks holding a word whose form arrived can match differently: the reader matches those again, not
    // the whole section (each word looked up ahead of Next word did that in a chapter of thousands of blocks).
    const gathered = arrived.get(language);
    if (all === true || gathered === 'all') arrived.set(language, 'all');
    else if (gathered) words.forEach((word) => gathered.add(word));
    else arrived.set(language, new Set(words));
    if (timers.has(language)) return;
    timers.set(
      language,
      setTimeout(() => {
        timers.delete(language);
        const these = arrived.get(language);
        arrived.delete(language);
        announce(language, these === 'all' || !these ? undefined : [...these]);
      }, settleMs),
    );
  });

  function load(language: string): void {
    if (loading.has(language)) return;
    loading.add(language);
    // The language's grammar patterns too, so that a saved one is drawn (chunks.ts).
    void Promise.all([store.load(language), forms.load(language), loadPatterns(language)]).then(() => {
      ready.add(language);
      madeOf.set(language, patternsKey(store.list(language)));
      if (store.list(language).length > 0) announce(language);
    });
  }

  return {
    patterns(language) {
      if (!ready.has(language)) {
        load(language);
        return null;
      }
      if (!cache.has(language)) cache.set(language, chunkPatterns(store.list(language), (word) => forms.formOf(language, word), language, (printed) => forms.candidates(language, printed)));
      return cache.get(language) ?? null;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/**
 * What a language's patterns are made of (chunkPatterns): each phrase but for what filling it in changes (fill-in.ts:
 * its definition and translation, and whether the translation was read off its sentence).
 */
function patternsKey(phrases: readonly SavedPhrase[]): string {
  return JSON.stringify(phrases.map(({ definition: _definition, translation: _translation, inSentence: _inSentence, ...rest }) => rest));
}
