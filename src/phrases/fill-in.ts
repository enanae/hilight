/**
 * Saved phrases fill themselves in (story PD5): a phrase saved with no definition (on a bus, before a download, with
 * no translator) is looked up again in the background while the app is open and online, a few at a time: its
 * dictionary entry, and its translation when this device can make one without asking. Nothing replaces a definition
 * it has. After the reader agrees to a download, every saved phrase in that language waiting for a translation gets
 * one. A phrase for which nothing at all was found is not tried again until the app starts again (or a download makes
 * a translation possible); one that could not reach the dictionary is tried when the device is back online.
 */
import { targetLanguage, translate } from '../translate/translator';
import { lacksDefinition, withFound } from './definition';
import { lookUpPhrase } from './dictionary';
import { phraseStore } from './store';
import { translationState } from './why-none';

/** Phrases at work at once. */
const AT_ONCE = 2;
/** Phrases tried in this app start with nothing found, by language and id. */
const triedInVain = new Set<string>();
/** The run under way per language: a second call waits for it. */
const running = new Map<string, Promise<number>>();

const online = () => typeof navigator === 'undefined' || navigator.onLine !== false;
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

async function fillInNow(language: string): Promise<number> {
  if (!online()) return 0;
  await phraseStore.load(language);
  const waiting = phraseStore.list(language).filter((row) => lacksDefinition(row) && !triedInVain.has(keyOf(language, row.id)));
  if (waiting.length === 0) return 0;
  const canTranslate = (await translationState(language)) === 'ready';
  let filled = 0;
  let next = 0;
  let stop = false;
  const work = async () => {
    while (!stop && next < waiting.length) {
      const row = waiting[next++]!;
      const entry = await lookUpPhrase(language, row.text, row.words);
      if (entry.kind === 'offline') {
        stop = true;
        return;
      }
      const translation = canTranslate ? await translate(row.text, language, targetLanguage(language)).catch(() => null) : null;
      const now = phraseStore.get(language, row.id);
      if (!now) continue;
      const after = withFound(now, { definition: entry.kind === 'found' ? entry.definition : null, translation });
      if (after !== now) {
        await phraseStore.put(after);
        filled++;
      } else if (lacksDefinition(now)) triedInVain.add(keyOf(language, row.id));
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, waiting.length) }, work));
  return filled;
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
