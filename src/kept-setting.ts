/**
 * A setting kept on this device: one place that reads what is stored, stores what the reader changes, and follows the
 * other tabs HiLight is open in. A tab that did not follow them went on with the setting it had started with, and its
 * next change wrote that back over the other tab's: chapters read there lost their ticks, a level added there was gone
 * (25 Dec 2026, docs/app-state.md).
 */
import { effect, signal, type Signal } from '@preact/signals';
import { readStored, writeStored } from './storage';

/** How a setting is written down. */
export interface KeptAs<T> {
  /** The value of what is stored; of null, what the setting is until the reader changes it. */
  read(stored: string | null): T;
  /** What to store for a value; null leaves what is stored as it is. */
  write(value: T): string | null;
  /** False for a setting that each tab keeps for itself until it is opened again; a question when that is so only at times. */
  followsTabs?: boolean | (() => boolean);
  /** What it is at first, as it would be stored: not stored until it has been something else (see onceChosen). */
  first?: string | null;
}

/** Each followed setting's way to take over what is stored now, by its key. */
const followers = new Map<string, () => void>();

export function keptSetting<T>(key: string, { read, write, followsTabs = true, first }: KeptAs<T>): Signal<T> {
  let known = readStored(key);
  let following = false;
  const setting = signal(read(known));
  effect(() => {
    const text = write(setting.value);
    // What came from another tab is not written back: two versions of HiLight that write it differently would go on forever.
    if (text === null || following) return;
    if (text === first && readStored(key) === null) return;
    known = text;
    writeStored(key, text);
  });
  if (followsTabs) {
    followers.set(key, () => {
      if (typeof followsTabs === 'function' && !followsTabs()) return;
      const stored = readStored(key);
      if (stored === null || stored === known) return;
      known = stored;
      following = true;
      setting.value = read(stored);
      following = false;
    });
  }
  return setting;
}

/** Switched on or off, stored as "on" and "off". */
export function onOrOff(first: 'on' | 'off'): KeptAs<boolean> {
  const other = first === 'on' ? 'off' : 'on';
  return { read: (stored) => (stored === other ? other : first) === 'on', write: (value) => (value ? 'on' : 'off') };
}

/** One of a few values, stored as it is. */
export function oneOf<T extends string>(choices: readonly T[], first: T): KeptAs<T> {
  return { read: (stored) => (choices.includes(stored as T) ? (stored as T) : first), write: (value) => value };
}

/** Not stored while it is what it is at first and nothing was stored: a reader who never chose gets a later version's first value. */
export const onceChosen = <T>(as: KeptAs<T>, first = as.write(as.read(null))): KeptAs<T> => ({ ...as, first });

/** Go by what is stored now under this key, when it was put there by something else than the setting: another tab, a restored backup. */
export function takeOverStored(key: string): void {
  followers.get(key)?.();
}

function followAll(): void {
  for (const follow of followers.values()) follow();
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== null) takeOverStored(event.key);
  });
  // A tab the browser had put to sleep may have missed what the others stored.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') followAll();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) followAll();
  });
}
