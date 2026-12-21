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
 * - The visit after that is light: no language pack starts by itself and no built-in voice reads (the device's voice
 *   does), and a message says so, with a button to turn them back on.
 * - Closed unexpectedly twice in a row: the start page opens instead of the book, with a button to open it again.
 *
 * Where Web Locks are missing (Safari before 15.4), nothing is checked: a crash is never guessed.
 */
import { signal } from '@preact/signals';
import { onTurnChange, type BigWorkerKind } from '../big-workers';
import { readStored, writeStored } from '../storage';
import { voiceName } from '../voice/voice-table';
import { actionToast, languageName } from './state';

export const IN_USE_KEY = 'hilight-in-use';
const LOCK_PREFIX = 'hilight-tab-';

interface TabRecord {
  /** On screen (true) or put away, hidden or closed (false). */
  open: boolean;
  /** The big worker holding the turn, if any. */
  holder?: BigWorkerKind;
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
}

/** This visit's view of the last close: null when HiLight was closed as usual (or it cannot be told). */
export const unexpectedClose = signal<UnexpectedClose | null>(null);

/** True for a light visit: language packs do not start by themselves and built-in voices do not read. */
export const lightVisit = signal(false);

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
    const found = closed === null ? null : { inARow: inUse.closedInARow + 1, ...(closed.holder && { holder: closed.holder }) };
    write({ tabs: { ...tabs, [tabId]: { open: document.visibilityState === 'visible' } }, closedInARow: found?.inARow ?? inUse.closedInARow });
    unexpectedClose.value = found;
    lightVisit.value = found !== null;
  } catch {
    return null;
  }
  onTurnChange((holder) => updateThisTab(holder ? { holder } : { holder: undefined }));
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
    const thing = close.holder.kind === 'pack' ? 'The language pack' : 'The voice';
    return { message: `HiLight closed unexpectedly while ${nameOf(close.holder)} was in use. ${thing} is off for now, so that HiLight uses less memory.`, label: 'Turn it back on' };
  }
  return { message: 'HiLight closed unexpectedly. Language packs and voices are off for now, so that HiLight uses less memory.', label: 'Turn them back on' };
}

/**
 * Tell the reader once the page is ready. `reopen` opens the last book (after two closes in a row), still light: what
 * was running may be what closed it. `resume` starts what a light visit holds back.
 */
export function tellUnexpectedClose(lastTitle: string | null, actions: { reopen: () => void; resume: () => void }): void {
  const close = unexpectedClose.peek();
  if (!close) return;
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
