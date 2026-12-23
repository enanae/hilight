/**
 * What HiLight does after iOS closed the page while the reader was reading (Ane, 20 Dec 2026: "do better in terms of
 * covering safely against all kinds of crash causes systematically"). iOS closes a page that holds too much memory,
 * and Safari opens it again; until now HiLight then opened the same book with the same language pack or voice, and it
 * could close again, again and again (默读, 18 Dec). Whatever the cause, found or not:
 *
 * - Each tab keeps a record while it is on screen (`hilight-in-use`): that it is open, and which big worker holds the
 *   turn (big-workers.ts: a language pack, a voice or translation). Put away, hidden or closed, it is marked away.
 * - Each tab holds a Web Lock while it lives; a page that iOS closed lets go of it. At start, a tab marked open whose
 *   lock is free was closed while on screen: HiLight closed unexpectedly.
 * - The visit after that is light: no built-in voice reads (the device's voice does), and a language pack does not
 *   start its worker: the Korean and the larger Japanese pack still give the words they kept on the device for a book,
 *   so that saved levels show as before (a page split the simpler way showed 5 of 5 marked Korean words unmarked, 22 Dec
 *   2026). A message says so, with a button to turn them back on.
 * - Except where the pack got further: a visit that kept more of a book's split before it closed is not held back
 *   after, so that a long book's first split carries on from where it got to. Each such visit gets further; one that
 *   does not is held back as above, so a book is never left closing again and again.
 * - Closed unexpectedly twice in a row: the start page opens instead of the book, with a button to open it again.
 *
 * Where Web Locks are missing (Safari before 15.4), nothing is checked: a crash is never guessed.
 */
import { signal } from '@preact/signals';
import { holdBackPacks, onPackProgress, onTurnChange, type BigWorkerKind } from '../big-workers';
import { readStored, writeStored } from '../storage';
import { voiceName } from '../voice/voice-table';
import { actionToast, languageName, showNotice } from './state';

export const IN_USE_KEY = 'hilight-in-use';
const LOCK_PREFIX = 'hilight-tab-';

interface TabRecord {
  /** On screen (true) or put away, hidden or closed (false). */
  open: boolean;
  /** The big worker holding the turn, if any. */
  holder?: BigWorkerKind;
  /** A language pack kept more of its split of a book during this visit. */
  progress?: true;
}

interface InUse {
  tabs: Record<string, TabRecord>;
  /** Times in a row HiLight closed unexpectedly, with no calm close in between. */
  closedInARow: number;
}

/** What the last unexpected close is known by, for this visit. */
export interface UnexpectedClose {
  /** Times in a row, this one included. */
  inARow: number;
  /** The big worker that was running, if any. */
  holder?: BigWorkerKind;
  /** The language pack that was running had got further through the book: it carries on this visit. */
  carriedOn?: true;
}

/** This visit's view of the last close: null when HiLight was closed as usual (or it cannot be told). */
export const unexpectedClose = signal<UnexpectedClose | null>(null);

/** True for a light visit: language packs do not start by themselves and built-in voices do not read. */
export const lightVisit = signal(false);

// A light visit holds language packs back.
holdBackPacks(() => lightVisit.value);

const tabId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function read(): InUse {
  try {
    const parsed = JSON.parse(readStored(IN_USE_KEY) ?? 'null') as Partial<InUse> | null;
    const tabs = typeof parsed?.tabs === 'object' && parsed.tabs !== null ? parsed.tabs : {};
    const closedInARow = Number.isSafeInteger(parsed?.closedInARow) ? parsed!.closedInARow! : 0;
    return { tabs, closedInARow };
  } catch {
    return { tabs: {}, closedInARow: 0 };
  }
}

function write(inUse: InUse): void {
  writeStored(IN_USE_KEY, JSON.stringify(inUse));
}

function updateThisTab(change: Partial<TabRecord>, calm = false): void {
  const inUse = read();
  const now = { ...(inUse.tabs[tabId] ?? { open: false }), ...change };
  if (!now.holder) delete now.holder;
  if (!now.progress) delete now.progress;
  write({ tabs: { ...inUse.tabs, [tabId]: now }, closedInARow: calm ? 0 : inUse.closedInARow });
}

/**
 * At start, before the last book is opened: find a tab that was closed while on screen, decide this visit's lightness,
 * and keep this tab's own record from now on. Resolves quickly; never rejects.
 */
export async function startCrashGuard(): Promise<UnexpectedClose | null> {
  const locks = (navigator as Navigator & { locks?: LockManager }).locks;
  if (!locks?.request || !locks.query) return null;
  try {
    // Held for the life of the page: its release tells another start that this page is gone.
    void locks.request(`${LOCK_PREFIX}${tabId}`, () => new Promise<never>(() => {})).catch(() => undefined);
    const held = new Set(((await locks.query()).held ?? []).map((lock) => lock.name));
    const inUse = read();
    let closed: TabRecord | null = null;
    const tabs: Record<string, TabRecord> = {};
    for (const [id, tab] of Object.entries(inUse.tabs)) {
      if (held.has(`${LOCK_PREFIX}${id}`)) tabs[id] = tab;
      else if (tab.open) closed = tab;
    }
    const carriedOn = closed?.holder?.kind === 'pack' && closed.progress === true;
    // A close after the pack got further does not count towards closes in a row: the book opens, and the pack goes on
    // from there. A close in this visit is then the first in a row, so the visit after it is held back.
    const found =
      closed === null ? null : { inARow: carriedOn ? 1 : inUse.closedInARow + 1, ...(closed.holder && { holder: closed.holder }), ...(carriedOn && { carriedOn: true as const }) };
    write({ tabs: { ...tabs, [tabId]: { open: document.visibilityState === 'visible' } }, closedInARow: carriedOn ? 0 : (found?.inARow ?? inUse.closedInARow) });
    unexpectedClose.value = found;
    // Nothing is held back when the pack carries on: what closed HiLight was the pack, and it is getting further.
    lightVisit.value = found !== null && !carriedOn;
  } catch {
    return null;
  }
  onTurnChange((holder) => updateThisTab(holder ? { holder } : { holder: undefined }));
  onPackProgress(() => updateThisTab({ progress: true }));
  document.addEventListener('visibilitychange', () => updateThisTab({ open: document.visibilityState === 'visible' }, document.visibilityState === 'hidden'));
  addEventListener('pagehide', () => updateThisTab({ open: false }, true));
  addEventListener('pageshow', () => updateThisTab({ open: document.visibilityState === 'visible' }));
  return unexpectedClose.peek();
}

/** Whether to open the start page instead of the last book: HiLight closed unexpectedly twice in a row or more. */
export function skipLastBook(): boolean {
  return (unexpectedClose.peek()?.inARow ?? 0) >= 2;
}

/** The big worker as the reader knows it: "the Korean language pack", "the Piper Spanish voice". */
export function nameOf(holder: BigWorkerKind): string {
  const name = languageName(holder.language);
  if (holder.kind === 'pack') return `the ${name} language pack`;
  if (holder.kind === 'voice') return voiceName(holder.language, name) ?? `the ${name} voice`;
  return `translation from ${name} on this device`;
}

/** The message after an unexpected close, with its button: what was running and is off now, or the book not opened. */
export function closeMessage(close: UnexpectedClose, lastTitle: string | null): { message: string; label: string } {
  if (close.inARow >= 2 && lastTitle !== null) {
    return { message: `HiLight closed unexpectedly twice while you were reading ${lastTitle}. Your words are saved.`, label: 'Open the book again' };
  }
  if (close.holder && close.holder.kind !== 'translation') {
    const thing = close.holder.kind === 'pack' ? 'the language pack' : 'the voice';
    return { message: `HiLight closed unexpectedly while ${nameOf(close.holder)} was in use. To use less memory, HiLight has turned ${thing} off.`, label: 'Turn it back on' };
  }
  return { message: 'HiLight closed unexpectedly. To use less memory, HiLight has turned off language packs and voices.', label: 'Turn them back on' };
}

/** The message after a close while the language pack split a book and had got further: it goes on from there. */
export function carriedOnMessage(holder: BigWorkerKind): string {
  return `HiLight closed unexpectedly while getting this book ready with ${nameOf(holder)}. HiLight carries on from where it stopped, and your words are saved.`;
}

/**
 * Tell the reader once the page is ready. `reopen` opens the last book (after two closes in a row), still light: what
 * was running may be what closed it. `resume` starts what a light visit holds back.
 */
export function tellUnexpectedClose(lastTitle: string | null, actions: { reopen: () => void; resume: () => void }): void {
  const close = unexpectedClose.peek();
  if (!close) return;
  if (close.carriedOn && close.holder) {
    // Nothing is held back, so there is nothing to turn back on: the reader is told what happened and what goes on.
    showNotice(carriedOnMessage(close.holder));
    return;
  }
  const { message, label } = closeMessage(close, lastTitle);
  actionToast.value = {
    message,
    label,
    run: () => {
      if (close.inARow >= 2 && lastTitle !== null) {
        actions.reopen();
        return;
      }
      lightVisit.value = false;
      actions.resume();
    },
  };
}
