/**
 * German, Dutch and Nordic verbs whose particle stands apart (RC4), learned ahead of reading: fetch-ahead hands over
 * each entry it finds, and a verb's clause on the page is looked at for a particle as when its panel opens.
 */
import type { DictionaryEntry } from '../types';
import { hasParticleVerbs } from '../text/particle-verbs';
import { joinParticleVerb } from './open-word';
import { verbForms } from './particle-verbs';
import { language } from './state';

/** The most spans of one word looked at ahead of reading: the verb is learned per printed form and particle. */
const AHEAD_SPANS = 3;
const aheadController = new AbortController();

/**
 * A verb whose entry fetch-ahead just found, on the page before the reader opens it: its clause is looked at for a
 * particle, as when its panel opens, so that "fängt … an" wears anfangen's highlight from the start, not fangen's.
 * The text is split again once for all verbs learned together (particle-verbs.ts).
 */
export function joinParticleVerbAhead(lang: string, word: string, entry: DictionaryEntry): void {
  if (lang !== language.value || !hasParticleVerbs(lang) || verbForms(entry).length === 0) return;
  const root = document.querySelector('.epub-scroller > div')?.shadowRoot;
  const spans = root ? [...root.querySelectorAll<HTMLElement>('.hl-word:not([data-cont])')].filter((span) => (span.dataset.lookup ?? span.dataset.word) === word) : [];
  for (const span of spans.slice(0, AHEAD_SPANS)) joinParticleVerb(span, entry, aheadController.signal, true);
}
