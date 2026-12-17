/**
 * Workers that hold hundreds of MB while they run: the Korean and Japanese language packs (Kiwi near 670 MB at its
 * peak) and a built-in voice (Supertonic about 500 MB). iOS closed the page at about 1,060 MB (14 Dec 2026), and a
 * Korean book crashed on an iPhone with both running (17 Dec 2026). So they take turns: only the worker holding the
 * turn runs. One that wants to start asks the holder to sleep, and if the holder is busy answering, waits until it
 * has finished and ended. A sleeping worker starts again when it is next asked, from what it keeps on the device.
 */
export interface BigWorker {
  /** End the worker now unless it is answering; it starts again when next asked. */
  sleepNow(): void;
}

let holder: BigWorker | null = null;
let waiting: (() => void)[] = [];

/** Whether another worker waits for the turn: the holder ends as soon as it has answered. */
export const someoneWaits = (): boolean => waiting.length > 0;

/** Who holds the turn, for tests. */
export const turnHolder = (): BigWorker | null => holder;

/**
 * Take the turn for `worker` before it starts: ask the holder to sleep, and wait while it is still answering. The
 * holder ends once its answer is given (it checks someoneWaits), and gives the turn back with endTurn.
 */
export async function takeTurn(worker: BigWorker): Promise<void> {
  while (holder !== null && holder !== worker) {
    const busy = holder;
    busy.sleepNow();
    if (holder === busy) await new Promise<void>((resolve) => waiting.push(resolve));
  }
  holder = worker;
}

/** Give the turn back: the worker has ended. */
export function endTurn(worker: BigWorker): void {
  if (holder !== worker) return;
  holder = null;
  const woken = waiting;
  waiting = [];
  for (const wake of woken) wake();
}
