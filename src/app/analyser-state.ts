/** What each language's word analyser is doing (see analysers.ts), and when the book is split again. */
import { computed, effect, signal, untracked } from '@preact/signals';
import { readStored } from '../storage';
import type { DownloadState } from './download-state';
import { language } from './language-settings';

export type AnalyserState = { kind: 'off' } | { kind: 'loading'; progress: number } | { kind: 'on' } | Extract<DownloadState, { kind: 'failed' }>;
/** What each language's analyser is doing; a language not listed is off. */
export const analyserStates = signal<Readonly<Record<string, AnalyserState>>>({});
/**
 * The language pack of the language shown is getting ready (downloading, starting, splitting the book): until it is,
 * the book's words are not split as they will be, so the page shows its progress in the book's place and nothing
 * that marks or sorts words opens (Ane, 6 Dec).
 */
export const languagePackLoading = computed(() => analyserStates.value[language.value]?.kind === 'loading');
/** The language whose pack, in use already, is splitting a book opened after the first; null while none is. */
export const shownBookSplitting = signal<{ readonly language: string } | null>(null);
/** Whether each language's analyser files are stored on this device; a language not listed is not, or not known yet. */
export const analyserDownloaded = signal<Readonly<Record<string, boolean>>>({});
/** Bytes of each language's analyser files on this device when they are not all there: what a download that was cut off left. */
export const analyserLeftovers = signal<Readonly<Record<string, number>>>({});
/** How long an analyser's last start took: reading or downloading the file, then starting it, in ms. */
export interface AnalyserTiming {
  downloadMs: number;
  startMs: number;
  /** the file was already on the device */
  cached: boolean;
}
export const ANALYSER_TIMINGS_KEY = 'hilight-analyser-timings';

/** What is stored now, which another tab may have changed since this page read it. */
export function storedTimings(): Record<string, AnalyserTiming> {
  try {
    const parsed: unknown = JSON.parse(readStored(ANALYSER_TIMINGS_KEY) ?? '{}');
    if (typeof parsed !== 'object' || parsed === null) return {};
    const result: Record<string, AnalyserTiming> = {};
    for (const [code, value] of Object.entries(parsed)) {
      const t = value as Partial<AnalyserTiming> | null;
      if (t && Number.isFinite(t.downloadMs) && Number.isFinite(t.startMs) && typeof t.cached === 'boolean') {
        result[code] = { downloadMs: t.downloadMs as number, startMs: t.startMs as number, cached: t.cached };
      }
    }
    return result;
  } catch {
    return {};
  }
}
/** The last start of each language's analyser, kept across reloads. */
export const analyserTimes = signal<Readonly<Record<string, AnalyserTiming>>>(storedTimings());
/**
 * Languages whose analyser is switched off but whose memory the page still
 * holds, since only a reload frees it.
 */
export const analyserHeld = signal<Readonly<Record<string, boolean>>>({});
/** The language the analyser question is about, while modal.value is 'analyser'. */
export const analyserQuestion = signal<string | null>(null);
/**
 * Bumped when a language's words are split differently: an analyser loaded, or the reader's corrections changed.
 * `texts`: when only these printed texts are split differently (a correction), only the blocks that hold them are
 * split again; without it, the whole section. `outsideBook`: none of `texts` is a block of the open book (the
 * language pack's later answer for a word or sentence the word panel looked up), so the book's words stay as read.
 */
export const wordSplitting = signal<{ count: number; language: string | null; texts?: readonly string[]; outsideBook?: true }>({ count: 0, language: null });

/**
 * Bumped with wordSplitting, unless the change is outside the open book. Whatever reads the whole book (its word
 * counts, Vocabulary, Sort) reads it again when this changes. Ane, 18 Dec 2026: 默读, about a million characters, closed
 * on her iPhone after a few Next words, because each word the Chinese pack answered for started a new read of the book.
 */
export const bookSplitting = signal(0);
effect(() => {
  const { count, outsideBook } = wordSplitting.value;
  if (count > 0 && !outsideBook) bookSplitting.value = untracked(() => bookSplitting.value) + 1;
});
