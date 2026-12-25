/**
 * Removing a row of stored data (Settings, Data and its Privacy page): the first press asks, the second removes. The
 * row shows as removed from that press on, while the deleting goes on behind it, and shows again only if the deleting
 * fails (Ane, 25 Dec 2026: a row stayed until everything HiLight keeps had been measured again).
 */
import { useState } from 'preact/hooks';

export interface Removal {
  /** The key of the row whose Remove was pressed once and asks. */
  asking: string | null;
  ask(key: string): void;
  keep(): void;
  /** Whether the row is being removed now: show it as already gone. */
  isGoing(key: string): boolean;
  /** Remove the row with `work`. `work` brings what is shown up to date before it ends. */
  remove(key: string, work: () => Promise<void> | void): Promise<void>;
}

export function useRemoval(): Removal {
  const [asking, setAsking] = useState<string | null>(null);
  const [going, setGoing] = useState<readonly string[]>([]);
  return {
    asking,
    ask: setAsking,
    keep: () => setAsking(null),
    isGoing: (key) => going.includes(key),
    remove: async (key, work) => {
      setAsking(null);
      setGoing((now) => [...now, key]);
      try {
        await work();
      } catch (error) {
        console.error(`[hilight] could not remove ${key}:`, error);
      } finally {
        setGoing((now) => now.filter((other) => other !== key));
      }
    },
  };
}
