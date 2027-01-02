/**
 * Saved phrases fill themselves in (story PD5): a phrase saved with no definition (on a bus, before a download, with
 * no translator) is looked up again in the background while the app is open and online, a few at a time: its
 * dictionary entry, and its translation when this device can make one without asking. Nothing replaces a definition
 * it has. After the reader agrees to a download, every saved phrase in that language waiting for a translation gets
 * one. A phrase for which nothing at all was found is not tried again until the app starts again (or a download makes
 * a translation possible); one that could not reach the dictionary is tried when the device is back online.
 */
import { hasLettersLeftFrom } from '../text/script';
import { targetLanguage } from '../translate/translator';
import { cutShort, partOf, phraseInSentence, translateAlone, translatePhrase } from './translate-phrase';
import { lacksDefinition, withFound } from './definition';
import { lookUpPhrase } from './dictionary';
import { phraseStore } from './store';
import { translationState } from './why-none';
import type { SavedPhrase } from './db';
import { deviceSaysOffline } from '../dictionary/network';

/** Phrases at work at once. */
const AT_ONCE = 2;
/** Phrases tried in this app start with nothing found, by language and id. */
const triedInVain = new Set<string>();
/** The run under way per language: a second call waits for it. */
const running = new Map<string, Promise<number>>();

const keyOf = (language: string, id: string) => `${language}\n${id}`;

/** Fill in the saved phrases of a language that have no definition. Returns how many got one. */
export function fillIn(language: string): Promise<number> {
  let run = running.get(language);
  if (!run) {
    run = fillInNow(language).finally(() => running.delete(language));
    running.set(language, run);
  }
  return run;
}

/**
 * A phrase saved with a level whose card was left at once, before all of its definition had arrived: what it still
 * lacks is looked up again. Offline it waits with the others.
 */
export async function fillInJustSaved(language: string, id: string): Promise<void> {
  const row = phraseStore.get(language, id);
  if (!row || (row.definition && row.translation) || deviceSaysOffline()) return;
  await fillInOne(row, (await translationState(language)) === 'ready');
}

/** Look one saved phrase up and keep what it lacked: 'offline' when the dictionary could not be reached, else whether it got anything. */
async function fillInOne(row: SavedPhrase, canTranslate: boolean): Promise<'offline' | 'filled' | 'nothing'> {
  const { language } = row;
  const entry = await lookUpPhrase(language, row.text, row.words);
  if (entry.kind === 'offline') return 'offline';
  const translation = canTranslate ? await translatePhrase(row.text, row.sentence, language, targetLanguage(language)).catch(() => null) : null;
  const now = phraseStore.get(language, row.id);
  const after = now && withFound(now, { definition: entry.kind === 'found' ? entry.definition : null, translation });
  if (!after || after === now) return 'nothing';
  await phraseStore.put(after);
  return 'filled';
}

/** Forget the kept translations that are none: 澾 for 沾了, saved before 30 Dec 2026, was shown as its definition. */
async function dropUntranslated(language: string): Promise<void> {
  const to = targetLanguage(language);
  const isUntranslated = (text: string | null | undefined) => !!text && hasLettersLeftFrom(language, text, to);
  const kept = phraseStore.list(language).flatMap((row): [string, SavedPhrase][] => {
    const { formTranslation, ...rest } = row;
    const [phrase, form] = [isUntranslated(row.translation), isUntranslated(formTranslation?.text)];
    if (!phrase && !form) return [];
    return [[row.id, { ...rest, ...(formTranslation && !form && { formTranslation }), translation: phrase ? null : row.translation }]];
  });
  await phraseStore.restore(language, kept);
}

async function fillInNow(language: string): Promise<number> {
  if (deviceSaysOffline()) return 0;
  await phraseStore.load(language);
  await dropUntranslated(language);
  const waiting = phraseStore.list(language).filter((row) => lacksDefinition(row) && !triedInVain.has(keyOf(language, row.id)));
  const canTranslate = (await translationState(language)) === 'ready';
  if (waiting.length === 0) {
    if (canTranslate) await translateAgainInSentence(language);
    return 0;
  }
  let filled = 0;
  let next = 0;
  let stop = false;
  const work = async () => {
    while (!stop && next < waiting.length) {
      const row = waiting[next++]!;
      const outcome = await fillInOne(row, canTranslate);
      if (outcome === 'offline') {
        stop = true;
        return;
      }
      if (outcome === 'filled') filled++;
      else if (lacksDefinition(phraseStore.get(language, row.id) ?? row)) triedInVain.add(keyOf(language, row.id));
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, waiting.length) }, work));
  if (canTranslate) await translateAgainInSentence(language);
  return filled;
}

/**
 * Phrases translated alone before 10 Dec get the translation read off their sentence, once (Ane: "Quita de en medio"
 * was "Remove from the middle"; its sentence says "Get out of the way"). Only a machine translation is replaced, never
 * a dictionary entry or the reader's own.
 */
async function translateAgainInSentence(language: string): Promise<void> {
  const to = targetLanguage(language);
  // A translation read off its sentence but cut short ("Snagged his" for "negó con la cabeza", Ane 10 Dec 2026) is
  // translated alone again, as it was before.
  // So is one that says only part of what the phrase alone says ("out" for "kommer ut", Ane 11 Dec 2026).
  // Only a translation of fewer words than the phrase can be such a part, so only those are translated again.
  const fewer = (row: { text: string; translation?: string | null }) => (row.translation ?? '').split(/\s+/u).length < row.text.split(/\s+/u).length;
  for (const row of phraseStore.list(language).filter((r) => r.inSentence && r.translation && (cutShort(r.translation, to) || fewer(r)))) {
    const alone = await translateAlone(row.text, language, to).catch(() => null);
    const now = phraseStore.get(language, row.id);
    if (!alone || !now || now.translation !== row.translation || cutShort(alone, to)) continue;
    if (!cutShort(row.translation!, to) && !partOf(row.translation!, alone)) continue;
    await phraseStore.put({ ...now, translation: alone });
  }
  const waiting = phraseStore.list(language).filter((row) => row.translation && !row.inSentence && row.sentence);
  for (const row of waiting) {
    const read = await phraseInSentence(row.text, row.sentence, language, to).catch(() => null);
    const now = phraseStore.get(language, row.id);
    if (!now || now.inSentence) continue;
    const translation = read === null ? now.translation : /^\p{Lu}/u.test(now.translation ?? '') ? read.charAt(0).toUpperCase() + read.slice(1) : read;
    await phraseStore.put({ ...now, translation, inSentence: true });
  }
}

/**
 * After the reader agreed to a download (PD5): the saved phrases of the language waiting for a translation get one,
 * the phrases tried in vain too. Returns how many got one, for the panel to say so where the download was.
 */
export function fillInAfterDownload(language: string): Promise<number> {
  for (const key of [...triedInVain]) if (key.startsWith(`${language}\n`)) triedInVain.delete(key);
  return fillIn(language).catch(() => 0);
}

/** Wait before the first run, so that opening a book is not slowed down. */
const START_DELAY_MS = 4000;

/**
 * Keep the language's saved phrases filled in while the app is open: a while after `language()` changes (a book
 * opens), and whenever the device comes back online. Returns a function that stops it.
 */
export function keepFillingIn(language: () => string | null): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const soon = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const lang = language();
      if (lang) void fillIn(lang).catch(() => {});
    }, ms);
  };
  const back = () => soon(500);
  window.addEventListener('online', back);
  soon(START_DELAY_MS);
  return () => {
    clearTimeout(timer);
    window.removeEventListener('online', back);
  };
}

/** Forget the phrases tried in vain, for tests. */
export function forgetTriedInVain(): void {
  triedInVain.clear();
}
