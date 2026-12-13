/**
 * Practice sessions the reader made and kept (targeted Practice, stories TP4 to TP6): which words (one practised
 * level, or one of the reader's lists), which of them come first (the most frequent, the longest waiting, the newest),
 * and how many. Each shows as a row on Practice's start screen until the reader removes it. "Most frequent Learning
 * words" is built in (TP5): it is there from the first day and cannot be removed.
 *
 * Also kept here: the start screen's last choice, per language, so that Practice opens on it again (TP4).
 *
 *   hilight-practice-sessions: { "<language>": [{ "id": "s...", "words": { "level": 1 } | { "list": "<list id>" }, "first": "frequent", "size": 20 }] }
 *   hilight-practice-last:     { "<language>": "any" | "ahead" | "missed" | "session:<id>" | "list:<id>" }
 */
import type { Level } from '../types';
import { signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';
import { readPracticeSize, type PracticeSize } from './settings';

export const PRACTICE_SESSIONS_KEY = 'hilight-practice-sessions';
export const PRACTICE_LAST_KEY = 'hilight-practice-last';
/** At most this many kept sessions per language. */
const MAX_SESSIONS = 30;

/** Which words come first. */
export const FIRST_ORDERS = ['frequent', 'waiting', 'newest'] as const;
export type FirstOrder = (typeof FIRST_ORDERS)[number];

/** Which words a session takes: those at one practised level, or those on one of the reader's lists. */
export type SessionWords = { level: Level; list?: undefined } | { list: string; level?: undefined };

export interface KeptSession {
  id: string;
  words: SessionWords;
  first: FirstOrder;
  size: PracticeSize;
}

/** The id of the built-in session (TP5), whose words are the reader's lowest practised level. */
export const BUILT_IN_ID = 'frequent';

type Stored = Record<string, KeptSession[]>;

/** Bumped on each change, for the start screen. */
export const sessionsVersion = signal(0);

function cleanWords(value: unknown): SessionWords | undefined {
  const words = value as { level?: unknown; list?: unknown } | null;
  if (typeof words !== 'object' || words === null) return undefined;
  if (typeof words.level === 'number' && Number.isInteger(words.level)) return { level: words.level as Level };
  if (typeof words.list === 'string' && words.list !== '') return { list: words.list };
  return undefined;
}

function cleanSession(value: unknown): KeptSession | undefined {
  const session = value as Partial<Record<keyof KeptSession, unknown>> | null;
  if (typeof session !== 'object' || session === null || typeof session.id !== 'string' || session.id === '' || session.id === BUILT_IN_ID) return undefined;
  const words = cleanWords(session.words);
  if (!words || !FIRST_ORDERS.includes(session.first as FirstOrder)) return undefined;
  return { id: session.id, words, first: session.first as FirstOrder, size: readPracticeSize(session.size) };
}

/** Every language's kept sessions as stored or as a backup holds them, dropping anything malformed and languages left with none. */
export function cleanSessions(value: unknown): Stored | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const result: Stored = Object.create(null) as Stored;
  for (const [language, sessions] of Object.entries(value)) {
    if (!Array.isArray(sessions)) continue;
    const kept = dropRepeats(sessions.map(cleanSession).filter((s): s is KeptSession => s !== undefined)).slice(-MAX_SESSIONS);
    if (kept.length > 0) result[language] = kept;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

/** Two sessions that take the same words in the same order are one: the first is kept. */
function dropRepeats(sessions: readonly KeptSession[]): KeptSession[] {
  const seen = new Set<string>();
  return sessions.filter((session) => {
    const key = sameKey(session);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function sameKey(session: Pick<KeptSession, 'words' | 'first'>): string {
  return `${session.words.list === undefined ? `level:${session.words.level}` : `list:${session.words.list}`}|${session.first}`;
}

function stored(): Stored {
  try {
    return cleanSessions(JSON.parse(readStored(PRACTICE_SESSIONS_KEY) ?? '{}')) ?? {};
  } catch {
    return {};
  }
}

function save(all: Stored): void {
  writeStored(PRACTICE_SESSIONS_KEY, JSON.stringify(all));
  sessionsVersion.value++;
}

/** A language's kept sessions, oldest first. */
export function keptSessions(language: string): KeptSession[] {
  return stored()[language] ?? [];
}

/** The built-in session: the most frequent words at the reader's lowest practised level (TP5). */
export function builtInSession(lowestLevel: Level): KeptSession {
  return { id: BUILT_IN_ID, words: { level: lowestLevel }, first: 'frequent', size: 20 };
}

/**
 * Keep a session (Start and keep this session, TP6) and return the one that stands for it on the start screen: the
 * session kept already, or the built-in one, when either takes the same words in the same order.
 */
export function keepSession(language: string, made: Omit<KeptSession, 'id'>, builtIn: KeptSession | null, now = Date.now()): KeptSession {
  if (builtIn && sameKey(builtIn) === sameKey(made)) return builtIn;
  const all = stored();
  const sessions = all[language] ?? [];
  const same = sessions.find((session) => sameKey(session) === sameKey(made));
  if (same) {
    const updated = { ...same, size: made.size };
    all[language] = sessions.map((session) => (session.id === same.id ? updated : session));
    save(all);
    return updated;
  }
  const taken = new Set(sessions.map((session) => session.id));
  let id = `s${now.toString(36)}`;
  for (let n = 1; taken.has(id); n++) id = `s${now.toString(36)}-${n}`;
  const session: KeptSession = { id, ...made };
  all[language] = [...sessions, session].slice(-MAX_SESSIONS);
  save(all);
  return session;
}

/** Take a kept session off the start screen. */
export function removeSession(language: string, id: string): void {
  const all = stored();
  const sessions = (all[language] ?? []).filter((session) => session.id !== id);
  if (sessions.length > 0) all[language] = sessions;
  else delete all[language];
  save(all);
}

/** Merge a backup's kept sessions into this device's: those the device lacks are added after its own. */
export function mergeSessions(value: Stored): void {
  const all = stored();
  for (const [language, sessions] of Object.entries(value)) {
    const here = all[language] ?? [];
    const ids = new Set(here.map((session) => session.id));
    all[language] = dropRepeats([...here, ...sessions.filter((session) => !ids.has(session.id))]).slice(-MAX_SESSIONS);
  }
  save(all);
}

function storedLast(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(readStored(PRACTICE_LAST_KEY) ?? '{}');
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
  } catch {
    return {};
  }
}

/** The start screen's last choice in a language, or null when the reader never picked one there. */
export function lastChoice(language: string): string | null {
  return storedLast()[language] ?? null;
}

/** Remember the start screen's choice in a language. */
export function rememberChoice(language: string, choice: string): void {
  const all = storedLast();
  if (all[language] === choice) return;
  writeStored(PRACTICE_LAST_KEY, JSON.stringify({ ...all, [language]: choice }));
}
