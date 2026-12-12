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

export interface ChunkSource {
  /** The language's patterns, or null when it has no saved phrases (or they are still being read: listeners hear when they are). */
  patterns(language: string): ChunkPatterns | null;
  /** Hear when a language's patterns changed: the shown section is matched again. Returns a function that stops listening. */
  subscribe(listener: (language: string) => void): () => void;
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
  const listeners = new Set<(language: string) => void>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  const announce = (language: string) => {
    cache.delete(language);
    for (const listener of [...listeners]) listener(language);
    queueMicrotask(() => chunksDrawn.value++);
  };

  store.subscribe(({ language }) => {
    if (ready.has(language)) announce(language);
  });

  forms.subscribe((language, words, all) => {
    const patterns = cache.get(language);
    if (!ready.has(language) || !patterns) return;
    // A table of forms came or went: every saved phrase may match differently.
    const matters = all === true || words.some((word) => patterns.words.has(word) || patterns.forms.has(forms.formOf(language, word)));
    if (!matters || timers.has(language)) return;
    timers.set(
      language,
      setTimeout(() => {
        timers.delete(language);
        announce(language);
      }, settleMs),
    );
  });

  function load(language: string): void {
    if (loading.has(language)) return;
    loading.add(language);
    // The language's grammar patterns too, so that a saved one is drawn (chunks.ts).
    void Promise.all([store.load(language), forms.load(language), loadPatterns(language)]).then(() => {
      ready.add(language);
      if (store.list(language).length > 0) announce(language);
    });
  }

  return {
    patterns(language) {
      if (!ready.has(language)) {
        load(language);
        return null;
      }
      if (!cache.has(language)) cache.set(language, chunkPatterns(store.list(language), (word) => forms.formOf(language, word), language));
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
