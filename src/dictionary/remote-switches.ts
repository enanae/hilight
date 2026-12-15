/**
 * Switches the app reads from its own site as it starts (public/switches.json),
 * so that a behaviour that sends requests to someone else's service can be
 * turned off for every reader without a new release. Today there is one:
 * fetch-ahead, in case Wikimedia ever asks HiLight to send fewer requests
 * (safety epic, story S16).
 *
 * Only `false` turns a switch off. The last answer is kept on this device, so
 * the switch holds while offline; an unreachable or unreadable file leaves
 * the last answer as it was, and with no answer yet everything is on.
 */
import { readStored, writeStored } from '../storage';

export interface RemoteSwitches {
  fetchAhead: boolean;
}

export const REMOTE_SWITCHES_KEY = 'hilight-switches';
const ALL_ON: RemoteSwitches = { fetchAhead: true };

/** The switches in a file's text, or null when the text is not a JSON object. */
export function parseSwitches(text: string | null): RemoteSwitches | null {
  if (text === null) return null;
  try {
    const value = JSON.parse(text) as unknown;
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
    return { fetchAhead: (value as Record<string, unknown>).fetchAhead !== false };
  } catch {
    return null;
  }
}

let current: RemoteSwitches = parseSwitches(readStored(REMOTE_SWITCHES_KEY)) ?? ALL_ON;

/** The switches as last read from the site. */
export function remoteSwitches(): RemoteSwitches {
  return current;
}

/** The text of the switch file, fetched past every cache so that a change reaches readers at their next start. */
async function fetchSwitchFile(): Promise<string> {
  const response = await fetch(`${import.meta.env.BASE_URL}switches.json`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`switches.json: HTTP ${response.status}`);
  return response.text();
}

/** Read the switches from the site and keep them; called once, as the app starts. */
export async function readRemoteSwitches(fetchText: () => Promise<string> = fetchSwitchFile): Promise<void> {
  let text: string;
  try {
    text = await fetchText();
  } catch {
    return; // Offline or not reachable: the last answer stands.
  }
  const read = parseSwitches(text);
  if (!read) return;
  current = read;
  writeStored(REMOTE_SWITCHES_KEY, JSON.stringify(read));
}
